import assert from 'node:assert/strict';
import { createPublicKey, generateKeyPairSync, randomUUID, verify } from 'node:crypto';
import { createServer, type Http2Server } from 'node:http2';
import type { AddressInfo } from 'node:net';
import test from 'node:test';
import Fastify from 'fastify';
import pg from 'pg';
import type { PushDevice, PushNotification, PushProvider } from '../src/ports/push.ts';
import { createApnsPush } from '../src/providers/apns/push.ts';
import { signProviderToken } from '../src/providers/apns/token.ts';

const token = 'ab'.repeat(32);
const keys = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
const pem = keys.privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();

test('provider tokens are valid ES256 JWS values', () => {
  const jwt = signProviderToken(keys.privateKey, 'KEY1234567', 'TEAM123456', 1_700_000_000_000);
  const [header, claims, signature] = jwt.split('.') as [string, string, string];
  assert.deepEqual(JSON.parse(Buffer.from(header, 'base64url').toString()), {
    alg: 'ES256',
    kid: 'KEY1234567',
  });
  assert.deepEqual(JSON.parse(Buffer.from(claims, 'base64url').toString()), {
    iss: 'TEAM123456',
    iat: 1_700_000_000,
  });
  const raw = Buffer.from(signature, 'base64url');
  assert.equal(raw.length, 64);
  assert.ok(
    verify(
      'sha256',
      Buffer.from(`${header}.${claims}`),
      { key: createPublicKey(keys.privateKey), dsaEncoding: 'ieee-p1363' },
      raw,
    ),
  );
});

async function apnsServer(respond: (call: number) => { status: number; reason?: string }) {
  const seen: Array<Record<string, unknown>> = [];
  const server: Http2Server = createServer();
  const sessions = new Set<{ destroy(): void }>();
  server.on('session', (session) => sessions.add(session));
  server.on('stream', (stream, headers) => {
    let body = '';
    stream.on('data', (chunk: Buffer) => (body += chunk));
    stream.on('end', () => {
      seen.push({ ...headers, body });
      const { status, reason } = respond(seen.length);
      stream.respond({ ':status': status });
      stream.end(reason ? JSON.stringify({ reason }) : '');
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const authority = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return {
    seen,
    authority,
    close: () => {
      for (const session of sessions) session.destroy();
      return new Promise<void>((done) => server.close(() => done()));
    },
  };
}

const device: PushDevice = { token, platform: 'ios', environment: 'sandbox' };
const notification: PushNotification = { kind: 'reply', body: 'Hola', threadId: randomUUID() };
const env = { NOD_APNS_KEY: pem, NOD_APNS_KEY_ID: 'KEY1234567', NOD_APNS_TEAM_ID: 'TEAM123456' };

test('the APNs sender posts the contract request and maps device failures', async (t) => {
  const outcomes = [
    { status: 200 },
    { status: 410, reason: 'Unregistered' },
    { status: 400, reason: 'BadDeviceToken' },
    { status: 429, reason: 'TooManyRequests' },
    { status: 403, reason: 'ExpiredProviderToken' },
    { status: 200 },
  ];
  const server = await apnsServer((call) => outcomes[call - 1] ?? { status: 200 });
  t.after(server.close);
  const push = createApnsPush(env, {
    authorities: { sandbox: server.authority, production: server.authority },
  });
  assert.equal(push.available(), true);
  assert.deepEqual(await push.send(device, notification), { ok: true });
  const first = server.seen[0]!;
  assert.equal(first[':path'], `/3/device/${token}`);
  assert.equal(first['apns-topic'], 'mx.linking.linkoo');
  assert.equal(first['apns-push-type'], 'alert');
  assert.equal(first['apns-priority'], '10');
  assert.match(String(first.authorization), /^bearer [\w-]+\.[\w-]+\.[\w-]+$/);
  const payload = JSON.parse(String(first.body));
  assert.equal(payload.aps.alert.title, 'Linkoo');
  assert.equal(payload.aps['thread-id'], notification.threadId);
  assert.equal(payload.linkoo.kind, 'reply');
  assert.equal(payload.aps.category, 'LINKOO_REPLY');
  const failures = [] as unknown[];
  for (let index = 0; index < 3; index++) failures.push(await push.send(device, notification));
  assert.deepEqual(failures, [
    { ok: false, unregistered: true, reason: 'Unregistered' },
    { ok: false, unregistered: true, reason: 'BadDeviceToken' },
    { ok: false, unregistered: false, reason: 'TooManyRequests' },
  ]);
  assert.deepEqual(await push.send(device, notification), { ok: true });
  assert.equal(server.seen.length, 6);
  const categories = [] as unknown[];
  for (const kind of ['approval', 'test', 'question', 'failed', 'nudge', 'schedule'] as const) {
    const before = server.seen.length;
    await push.send(device, { ...notification, kind });
    categories.push(JSON.parse(String(server.seen[before]!.body)).aps.category);
  }
  await push.send(device, { ...notification, threadId: undefined });
  categories.push(JSON.parse(String(server.seen.at(-1)!.body)).aps.category);
  assert.deepEqual(categories, [
    undefined,
    undefined,
    'LINKOO_REPLY',
    'LINKOO_REPLY',
    'LINKOO_REPLY',
    'LINKOO_REPLY',
    undefined,
  ]);
});

test('push is unavailable without a usable key', () => {
  assert.equal(createApnsPush({}).available(), false);
  assert.equal(createApnsPush({ ...env, NOD_APNS_KEY: 'not a key' }).available(), false);
  assert.equal(createApnsPush({ ...env, NOD_APNS_KEY_ID: '' }).available(), false);
});

test(
  'push devices and notifications follow the owner settings',
  { skip: !process.env.TEST_DATABASE_URL, timeout: 60_000 },
  async (t) => {
    const schema = `test_push_${randomUUID().replaceAll('-', '')}`;
    const admin = new pg.Pool({ connectionString: process.env.TEST_DATABASE_URL });
    await admin.query(`CREATE SCHEMA ${schema}`);
    const url = new URL(process.env.TEST_DATABASE_URL!);
    url.searchParams.set('options', `-c search_path=${schema}`);
    process.env.DATABASE_URL = url.href;
    const db = await import('../src/server/db.ts');
    const { registerPush } = await import('../src/server/push.ts');
    const { turnSettled } = await import('../src/server/events.ts');
    const { ownerId } = await import('../src/server/config.ts');
    const pool = db.createPool({ connectionString: url.href, max: 4 });
    t.after(async () => {
      await pool.end();
      await db.pool.end();
      await admin.query(`DROP SCHEMA ${schema} CASCADE`);
      await admin.end();
    });
    await db.initializeDatabase();
    await pool.query('CREATE TABLE channel_outbox(message_id uuid PRIMARY KEY)');
    const sent: Array<{ device: PushDevice; notification: PushNotification }> = [];
    const unregistered = new Set<string>();
    const provider: PushProvider = {
      available: () => true,
      async send(target, sentNotification) {
        sent.push({ device: target, notification: sentNotification });
        return unregistered.has(target.token)
          ? { ok: false, unregistered: true, reason: 'Unregistered' }
          : { ok: true };
      },
    };
    let clock = new Date('2026-01-01T15:00:00Z');
    const app = Fastify();
    app.setErrorHandler((error: { statusCode?: number; name: string }, _request, reply) =>
      reply.code(error.name === 'ZodError' ? 400 : (error.statusCode ?? 500)).send({}),
    );
    await registerPush(app, { pool, ownerId, provider, now: () => clock });
    t.after(() => app.close());
    const call = (method: 'GET' | 'POST' | 'PATCH' | 'DELETE', path: string, payload?: object) =>
      app.inject({ method, url: path, ...(payload ? { payload } : {}) });

    const registered = await call('POST', '/api/push/devices', {
      token: token.toUpperCase(),
      environment: 'sandbox',
      platform: 'ios',
    });
    assert.equal(registered.statusCode, 200);
    const { id } = registered.json() as { id: string };
    const again = await call('POST', '/api/push/devices', {
      token,
      environment: 'production',
      platform: 'ios',
      preview: true,
    });
    assert.equal((again.json() as { id: string }).id, id);
    assert.equal(
      (
        await call('POST', '/api/push/devices', {
          token: 'short',
          environment: 'sandbox',
          platform: 'ios',
        })
      ).statusCode,
      400,
    );
    const status = (await call('GET', '/api/push/status')).json() as {
      available: boolean;
      devices: Array<{ id: string; environment: string; preview: boolean; token?: string }>;
    };
    assert.equal(status.available, true);
    assert.equal(status.devices.length, 1);
    assert.equal(status.devices[0]!.environment, 'production');
    assert.equal(status.devices[0]!.preview, true);
    assert.equal(
      (await call('PATCH', `/api/push/devices/${id}`, { preview: false })).statusCode,
      200,
    );
    assert.equal(
      (await call('PATCH', `/api/push/devices/${randomUUID()}`, { preview: true })).statusCode,
      404,
    );

    const threadId = randomUUID();
    await pool.query('INSERT INTO threads(id,owner_id) VALUES($1,$2)', [threadId, ownerId]);
    const turn = async (fields: {
      status?: string;
      waiting?: string;
      channel?: string;
      source?: string;
      proactive?: boolean;
      reply?: string;
      parent?: string;
    }) => {
      const turnId = randomUUID();
      await pool.query(
        `INSERT INTO turns(id,owner_id,thread_id,source,prompt,channel,status,waiting_reason,proactive,parent_turn_id)
         VALUES($1,$2,$3,$4,'synthetic',$5,$6,$7,$8,$9)`,
        [
          turnId,
          ownerId,
          threadId,
          fields.source ?? 'user',
          fields.channel ?? 'web',
          fields.status ?? 'succeeded',
          fields.waiting ?? null,
          fields.proactive ?? false,
          fields.parent ?? null,
        ],
      );
      const messageId = randomUUID();
      if (fields.reply !== undefined)
        await pool.query(
          "INSERT INTO messages(id,owner_id,role,text,thread_id,turn_id) VALUES($1,$2,'assistant',$3,$4,$5)",
          [messageId, ownerId, fields.reply, threadId, turnId],
        );
      return { turnId, messageId };
    };
    const settle = async (turnId: string, settled: string, expected: number) => {
      turnSettled({ ownerId, turnId, status: settled });
      for (let wait = 0; wait < 40 && sent.length < expected; wait++)
        await new Promise((resolve) => setTimeout(resolve, 25));
      await new Promise((resolve) => setTimeout(resolve, 100));
    };

    const reply = await turn({ reply: 'Private answer text' });
    await settle(reply.turnId, 'succeeded', 1);
    assert.equal(sent.length, 1);
    assert.equal(sent[0]!.notification.kind, 'reply');
    assert.equal(sent[0]!.notification.body, 'Linkoo replied to you.');
    assert.equal(sent[0]!.notification.threadId, threadId);
    assert.equal(sent[0]!.notification.messageId, reply.messageId);
    await settle(reply.turnId, 'succeeded', 2);
    assert.equal(sent.length, 1);

    await call('PATCH', `/api/push/devices/${id}`, { preview: true });
    const long = await turn({ reply: `${'word '.repeat(80)}` });
    await settle(long.turnId, 'succeeded', 2);
    assert.equal(sent.length, 2);
    assert.ok(sent[1]!.notification.body.startsWith('word word'));
    assert.ok(sent[1]!.notification.body.length <= 180);

    const kinds = [
      [{ status: 'waiting', waiting: 'approval', reply: 'Confirm?' }, 'waiting', 'approval'],
      [{ status: 'waiting', waiting: 'question', reply: 'Which one?' }, 'waiting', 'question'],
      [{ status: 'failed' }, 'failed', 'failed'],
      [{ source: 'schedule', reply: 'Done' }, 'succeeded', 'schedule'],
      [{ source: 'event', proactive: true, reply: 'Heads up' }, 'succeeded', 'nudge'],
    ] as const;
    for (const [fields, settled, kind] of kinds) {
      const created = await turn(fields);
      await settle(created.turnId, settled, sent.length + 1);
      assert.equal(sent.at(-1)!.notification.kind, kind);
    }
    const resumed = await turn({ source: 'schedule', reply: 'Parent' });
    const child = await turn({ source: 'resume', parent: resumed.turnId, reply: 'Child' });
    await settle(child.turnId, 'succeeded', sent.length + 1);
    assert.equal(sent.at(-1)!.notification.kind, 'schedule');

    const before = sent.length;
    const telegram = await turn({ channel: 'telegram', reply: 'On the phone' });
    await settle(telegram.turnId, 'succeeded', before + 1);
    const mirrored = await turn({ reply: 'Mirrored' });
    await pool.query('INSERT INTO channel_outbox(message_id) VALUES($1)', [mirrored.messageId]);
    await settle(mirrored.turnId, 'succeeded', before + 1);
    const absorbed = await turn({});
    await settle(absorbed.turnId, 'succeeded', before + 1);
    const running = await turn({ status: 'running' });
    await settle(running.turnId, 'running', before + 1);
    assert.equal(sent.length, before);

    await pool.query(
      `INSERT INTO preferences(owner_id,time_zone,quiet_hours_enabled,quiet_start,quiet_end)
       VALUES($1,'UTC',true,'22:00','08:00') ON CONFLICT(owner_id) DO UPDATE SET time_zone='UTC',
       quiet_hours_enabled=true,quiet_start='22:00',quiet_end='08:00'`,
      [ownerId],
    );
    clock = new Date('2026-01-01T03:00:00Z');
    const night = await turn({ status: 'waiting', waiting: 'approval', reply: 'Approve?' });
    await settle(night.turnId, 'waiting', before + 1);
    assert.equal(sent.length, before);
    assert.equal((await call('POST', '/api/push/test')).statusCode, 200);
    assert.equal(sent.at(-1)!.notification.kind, 'test');
    assert.equal(sent.at(-1)!.notification.body, 'Linkoo notifications are working.');

    unregistered.add(token);
    clock = new Date('2026-01-01T15:00:00Z');
    const last = await turn({ reply: 'Gone' });
    await settle(last.turnId, 'succeeded', sent.length + 1);
    const remaining = (await call('GET', '/api/push/status')).json() as { devices: unknown[] };
    assert.equal(remaining.devices.length, 0);

    await call('POST', '/api/push/devices', { token, environment: 'sandbox', platform: 'ios' });
    assert.equal((await call('DELETE', `/api/push/devices?token=${token}`)).statusCode, 200);
    await call('POST', '/api/push/devices', { token, environment: 'sandbox', platform: 'ios' });
    const third = (await call('GET', '/api/push/status')).json() as {
      devices: Array<{ id: string }>;
    };
    assert.equal(
      (await call('DELETE', `/api/push/devices/${third.devices[0]!.id}`)).statusCode,
      200,
    );
    assert.equal(
      ((await call('GET', '/api/push/status')).json() as { devices: unknown[] }).devices.length,
      0,
    );
  },
);
