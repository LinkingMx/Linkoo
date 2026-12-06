import { createHash, randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import type { Pool } from 'pg';
import { z } from 'zod';
import type { FeedbackDelivery } from '../ports/feedback.ts';
import { t } from '../shared/i18n.ts';
import { logFailure } from './failure-log.ts';

const excerptLimit = 500;

const reportSchema = z
  .object({
    messageId: z.string().uuid(),
    reason: z.enum(['offensive', 'incorrect', 'other']),
    comment: z.string().trim().max(2000).optional(),
  })
  .strict();

export async function registerContentReports(
  app: FastifyInstance,
  dependencies: { pool: Pool; ownerId: string; delivery?: FeedbackDelivery },
) {
  const { pool, ownerId, delivery } = dependencies;
  await pool.query(
    `CREATE TABLE IF NOT EXISTS content_reports(
       owner_id text NOT NULL,id uuid NOT NULL,message_id uuid NOT NULL,reason text NOT NULL,
       comment text,excerpt text NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),
       PRIMARY KEY(owner_id,id))`,
  );

  app.post('/api/reports', async (request, reply) => {
    const input = reportSchema.parse(request.body);
    const message = await pool.query<{ excerpt: string }>(
      `SELECT left(text,${excerptLimit}) AS excerpt FROM messages
       WHERE owner_id=$1 AND id=$2 AND role='assistant'`,
      [ownerId, input.messageId],
    );
    if (!message.rows[0]) return reply.code(404).send({ error: t('Message not found.') });
    const id = randomUUID();
    const excerpt = message.rows[0].excerpt;
    await pool.query(
      `INSERT INTO content_reports(owner_id,id,message_id,reason,comment,excerpt)
       VALUES($1,$2,$3,$4,$5,$6)`,
      [ownerId, id, input.messageId, input.reason, input.comment || null, excerpt],
    );
    if (delivery?.configured) {
      const canonical = {
        schemaVersion: 1 as const,
        submissionId: id,
        kind: 'report' as const,
        category: 'other' as const,
        feedback: JSON.stringify({
          reason: input.reason,
          comment: input.comment || null,
          messageId: input.messageId,
          excerpt,
        }),
        appVersion: null,
        appRelease: null,
        platform: null,
        development: false,
        source: 'local-web' as const,
        appModified: null,
        computerName: null,
        attachments: [],
      };
      try {
        await delivery.submit({
          ...canonical,
          payloadHash: createHash('sha256').update(JSON.stringify(canonical)).digest('hex'),
        });
      } catch (error) {
        logFailure('content_report_delivery_failed', error);
      }
    }
    return { ok: true };
  });
}
