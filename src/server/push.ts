import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import type { Pool } from 'pg';
import { z } from 'zod';
import type { PushKind, PushProvider } from '../ports/push.ts';
import { t } from '../shared/i18n.ts';
import { events, type ServerEvent } from './events.ts';
import { logFailure } from './failure-log.ts';
import { createPreferencesStore, isQuietTime } from './preferences.ts';

const previewLimit = 180;
const dedupeLimit = 500;

const deviceSchema = z
  .object({
    token: z
      .string()
      .regex(/^[0-9a-fA-F]{64,200}$/)
      .transform((token) => token.toLowerCase()),
    environment: z.enum(['sandbox', 'production']),
    platform: z.literal('ios'),
    preview: z.boolean().optional(),
  })
  .strict();

type DeviceRow = {
  id: string;
  token: string;
  platform: 'ios';
  environment: 'sandbox' | 'production';
  preview: boolean;
  createdAt: Date;
};

export type PushEvent = {
  kind: PushKind;
  threadId?: string;
  messageId?: string | null;
  text?: string;
};

type Classified = PushEvent & { kind: Exclude<PushKind, 'test'> };

function genericBody(kind: PushKind) {
  switch (kind) {
    case 'approval':
      return t('Linkoo needs your approval.');
    case 'question':
      return t('Linkoo has a question for you.');
    case 'reply':
      return t('Linkoo replied to you.');
    case 'failed':
      return t('A task could not be completed.');
    case 'schedule':
      return t('Linkoo finished a scheduled task.');
    case 'nudge':
      return t('Linkoo has something for you.');
    case 'test':
      return t('Linkoo notifications are working.');
  }
}

function previewBody(text: string) {
  const flat = text.replace(/\s+/g, ' ').trim();
  return flat.length > previewLimit ? `${flat.slice(0, previewLimit - 1)}…` : flat;
}

async function exists(pool: Pick<Pool, 'query'>, table: string) {
  return Boolean((await pool.query('SELECT to_regclass($1) AS name', [table])).rows[0]?.name);
}

export async function registerPush(
  app: FastifyInstance,
  dependencies: {
    pool: Pool;
    ownerId: string;
    provider?: PushProvider;
    now?: () => Date;
  },
) {
  const { pool, ownerId, provider } = dependencies;
  const now = dependencies.now ?? (() => new Date());
  const preferences = createPreferencesStore(pool, ownerId);
  await pool.query(
    `CREATE TABLE IF NOT EXISTS push_devices(
       id uuid PRIMARY KEY,owner_id text NOT NULL,token text NOT NULL,platform text NOT NULL,
       environment text NOT NULL,preview boolean NOT NULL DEFAULT false,
       created_at timestamptz NOT NULL DEFAULT now(),last_seen timestamptz NOT NULL DEFAULT now(),
       UNIQUE(owner_id,token))`,
  );
  const available = () => provider?.available() === true;

  async function devices() {
    return (
      await pool.query<DeviceRow>(
        `SELECT id,token,platform,environment,preview,created_at AS "createdAt"
         FROM push_devices WHERE owner_id=$1 ORDER BY created_at,id`,
        [ownerId],
      )
    ).rows;
  }

  async function deliver(event: PushEvent) {
    if (!provider?.available()) return { sent: 0, failed: 0 };
    const targets = await devices();
    const results = await Promise.all(
      targets.map(async (device) => {
        const result = await provider.send(
          { token: device.token, platform: device.platform, environment: device.environment },
          {
            kind: event.kind,
            body: device.preview && event.text ? previewBody(event.text) : genericBody(event.kind),
            ...(event.threadId ? { threadId: event.threadId } : {}),
            messageId: event.messageId ?? null,
          },
        );
        if (!result.ok)
          logFailure('push_send_failed', null, {
            kind: event.kind,
            reason: result.reason,
            unregistered: result.unregistered,
          });
        return { device, result };
      }),
    );
    const gone = results
      .filter(({ result }) => !result.ok && result.unregistered)
      .map(({ device }) => device.id);
    if (gone.length)
      await pool.query('DELETE FROM push_devices WHERE owner_id=$1 AND id=ANY($2::uuid[])', [
        ownerId,
        gone,
      ]);
    const sent = results.filter(({ result }) => result.ok).length;
    return { sent, failed: results.length - sent };
  }

  async function notify(event: PushEvent) {
    if (!available()) return false;
    if (isQuietTime(await preferences.get(), now())) return false;
    return (await deliver(event)).sent > 0;
  }

  async function classify(turnId: string, status: string): Promise<Classified | undefined> {
    const turn = (
      await pool.query<{
        threadId: string;
        channel: string;
        sourceId: string | null;
        waitingReason: string | null;
        rootSource: string;
        proactive: boolean;
        messageId: string | null;
        text: string | null;
      }>(
        `WITH RECURSIVE lineage AS (
           SELECT id,parent_turn_id,source,proactive,0 AS depth FROM turns WHERE id=$2 AND owner_id=$1
           UNION ALL
           SELECT p.id,p.parent_turn_id,p.source,p.proactive,c.depth+1 FROM turns p
           JOIN lineage c ON c.parent_turn_id=p.id WHERE p.owner_id=$1 AND c.depth<100
         )
         SELECT u.thread_id AS "threadId",u.channel,u.source_id AS "sourceId",u.waiting_reason AS "waitingReason",
           (SELECT source FROM lineage ORDER BY depth DESC LIMIT 1) AS "rootSource",
           (SELECT bool_or(proactive) FROM lineage) AS proactive,
           m.id AS "messageId",m.text
         FROM turns u
         LEFT JOIN LATERAL (SELECT id,text FROM messages WHERE owner_id=u.owner_id AND turn_id=u.id
           AND role='assistant' AND hidden_at IS NULL AND text<>'' ORDER BY created_at DESC,id DESC LIMIT 1) m ON true
         WHERE u.id=$2 AND u.owner_id=$1`,
        [ownerId, turnId],
      )
    ).rows[0];
    if (!turn || turn.channel !== 'web') return undefined;
    if (/^(reaction-reply|voice-live):/.test(turn.sourceId ?? '')) return undefined;
    const base = { threadId: turn.threadId, messageId: turn.messageId, text: turn.text ?? '' };
    if (status === 'waiting') {
      const kind =
        turn.waitingReason === 'approval'
          ? 'approval'
          : turn.waitingReason === 'question'
            ? 'question'
            : undefined;
      if (!kind) return undefined;
      const approval =
        kind === 'approval' && (await exists(pool, 'approvals'))
          ? (
              await pool.query<{ messageId: string | null; title: string | null }>(
                `SELECT confirmation_message_id AS "messageId",title FROM approvals
                 WHERE owner_id=$1 AND status='pending' AND (turn_id=$2 OR execution_turn_id=$2)
                 ORDER BY created_at DESC LIMIT 1`,
                [ownerId, turnId],
              )
            ).rows[0]
          : undefined;
      const lastUser = (
        await pool.query<{ channel: string }>(
          `SELECT u.channel FROM messages m JOIN turns u ON u.id=m.turn_id AND u.owner_id=m.owner_id
           WHERE m.owner_id=$1 AND m.thread_id=$2 AND m.role='user' ORDER BY m.created_at DESC,m.id DESC LIMIT 1`,
          [ownerId, turn.threadId],
        )
      ).rows[0];
      if (lastUser && lastUser.channel !== 'web') return undefined;
      return {
        kind,
        ...base,
        messageId: approval?.messageId ?? base.messageId,
        text: kind === 'approval' ? (approval?.title ?? '') : base.text,
      };
    }
    if (status === 'failed')
      return turn.proactive || turn.rootSource === 'event'
        ? undefined
        : { kind: 'failed', threadId: turn.threadId, messageId: turn.messageId };
    if (status !== 'succeeded' || !turn.messageId) return undefined;
    if (
      (await exists(pool, 'channel_outbox')) &&
      (await pool.query('SELECT 1 FROM channel_outbox WHERE message_id=$1', [turn.messageId]))
        .rowCount
    )
      return undefined;
    if (turn.proactive) return { kind: 'nudge', ...base };
    if (turn.rootSource === 'schedule') return { kind: 'schedule', ...base };
    if (['user', 'task', 'resume'].includes(turn.rootSource)) return { kind: 'reply', ...base };
    return undefined;
  }

  const handled: string[] = [];
  const listener = (event: ServerEvent) => {
    if (event.type !== 'turnSettled' || event.ownerId !== ownerId || !available()) return;
    if (!['succeeded', 'failed', 'waiting'].includes(event.status)) return;
    const key = `${event.turnId}:${event.status}`;
    if (handled.includes(key)) return;
    handled.push(key);
    if (handled.length > dedupeLimit) handled.shift();
    void classify(event.turnId, event.status)
      .then((classified) => classified && notify(classified))
      .catch((error: unknown) => logFailure('push_notify_failed', error));
  };
  events.on('event', listener);
  app.addHook('onClose', async () => {
    events.off('event', listener);
  });

  app.get('/api/push/status', async () => ({ available: available(), devices: await devices() }));
  app.post('/api/push/devices', async (request) => {
    const device = deviceSchema.parse(request.body);
    const { rows } = await pool.query<{ id: string }>(
      `INSERT INTO push_devices(id,owner_id,token,platform,environment,preview) VALUES($1,$2,$3,$4,$5,COALESCE($6,false))
       ON CONFLICT(owner_id,token) DO UPDATE SET platform=EXCLUDED.platform,environment=EXCLUDED.environment,
         preview=COALESCE($6,push_devices.preview),last_seen=now()
       RETURNING id`,
      [
        randomUUID(),
        ownerId,
        device.token,
        device.platform,
        device.environment,
        device.preview ?? null,
      ],
    );
    return { id: rows[0]!.id };
  });
  app.patch('/api/push/devices/:id', async (request) => {
    const { id } = z.object({ id: z.uuid() }).parse(request.params);
    const { preview } = z.object({ preview: z.boolean() }).strict().parse(request.body);
    const updated = await pool.query(
      'UPDATE push_devices SET preview=$3 WHERE owner_id=$1 AND id=$2',
      [ownerId, id, preview],
    );
    if (!updated.rowCount)
      throw Object.assign(new Error(t('That device is not registered.')), { statusCode: 404 });
    return { ok: true };
  });
  app.delete('/api/push/devices/:id', async (request) => {
    const { id } = z.object({ id: z.uuid() }).parse(request.params);
    await pool.query('DELETE FROM push_devices WHERE owner_id=$1 AND id=$2', [ownerId, id]);
    return { ok: true };
  });
  app.delete('/api/push/devices', async (request) => {
    const { token } = z
      .object({ token: z.string().regex(/^[0-9a-fA-F]{64,200}$/) })
      .parse(request.query);
    await pool.query('DELETE FROM push_devices WHERE owner_id=$1 AND token=$2', [
      ownerId,
      token.toLowerCase(),
    ]);
    return { ok: true };
  });
  app.post('/api/push/test', async () => {
    if (!available())
      throw Object.assign(new Error(t('Notifications are not set up on this server.')), {
        statusCode: 409,
      });
    return deliver({ kind: 'test' });
  });

  return { notify };
}
