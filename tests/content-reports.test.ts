import { randomUUID } from 'node:crypto';
import test from 'node:test';
import assert from 'node:assert/strict';
import Fastify from 'fastify';
import pg from 'pg';
import type { Pool } from 'pg';
import type { FeedbackDelivery, FeedbackEnvelope } from '../src/ports/feedback.ts';
import { registerContentReports } from '../src/server/content-reports.ts';

function fakePool(excerpt: string | null) {
  const inserts: unknown[][] = [];
  const pool = {
    async query(sql: string, values: unknown[]) {
      if (sql.startsWith('INSERT')) inserts.push(values);
      if (sql.includes('SELECT')) return { rows: excerpt === null ? [] : [{ excerpt }] };
      return { rows: [] };
    },
  } as unknown as Pool;
  return { pool, inserts };
}

function delivery(configured: boolean, sent: FeedbackEnvelope[], fail = false): FeedbackDelivery {
  return {
    configured,
    recipient: null,
    async submit(envelope) {
      sent.push(envelope);
      if (fail) throw new Error('down');
      return { submissionId: envelope.submissionId, status: 'submitted' };
    },
    status: async (submissionId) => ({ submissionId, status: 'unknown' }),
  };
}

async function build(pool: Pool, feedback?: FeedbackDelivery) {
  const app = Fastify();
  app.setErrorHandler((error: { statusCode?: number; name: string }, _request, reply) =>
    reply.code(error.name === 'ZodError' ? 400 : (error.statusCode ?? 500)).send({}),
  );
  await registerContentReports(app, { pool, ownerId: 'owner', delivery: feedback });
  return app;
}

const post = (app: Awaited<ReturnType<typeof build>>, payload: unknown) =>
  app.inject({ method: 'POST', url: '/api/reports', payload: payload as object });

test('reports validate their input and unknown messages', async () => {
  const { pool, inserts } = fakePool(null);
  const app = await build(pool);
  const messageId = randomUUID();
  assert.equal((await post(app, { messageId: 'x', reason: 'other' })).statusCode, 400);
  assert.equal((await post(app, { messageId, reason: 'spam' })).statusCode, 400);
  assert.equal((await post(app, { messageId, reason: 'other', extra: 1 })).statusCode, 400);
  assert.equal((await post(app, { messageId, reason: 'other' })).statusCode, 404);
  assert.equal(inserts.length, 0);
});

test('reports are stored and delivered when feedback is configured', async () => {
  const { pool, inserts } = fakePool('hello');
  const sent: FeedbackEnvelope[] = [];
  const app = await build(pool, delivery(true, sent));
  const messageId = randomUUID();
  const response = await post(app, { messageId, reason: 'offensive', comment: ' bad ' });
  assert.equal(response.statusCode, 200);
  assert.deepEqual(response.json(), { ok: true });
  assert.equal(inserts.length, 1);
  assert.equal(inserts[0]![3], 'offensive');
  assert.equal(inserts[0]![4], 'bad');
  assert.equal(sent.length, 1);
  assert.equal(sent[0]!.kind, 'report');
  assert.match(sent[0]!.feedback, /hello/);
});

test('reports succeed when delivery is not configured or fails', async () => {
  const sent: FeedbackEnvelope[] = [];
  for (const feedback of [delivery(false, sent), delivery(true, sent, true), undefined]) {
    const app = await build(fakePool('hi').pool, feedback);
    const response = await post(app, { messageId: randomUUID(), reason: 'incorrect' });
    assert.equal(response.statusCode, 200);
  }
  assert.equal(sent.length, 1);
});

test(
  'reports persist a bounded excerpt of the assistant message',
  { skip: !process.env.TEST_DATABASE_URL, timeout: 60_000 },
  async (t) => {
    const schema = `test_reports_${randomUUID().replaceAll('-', '')}`;
    const admin = new pg.Pool({ connectionString: process.env.TEST_DATABASE_URL });
    await admin.query(`CREATE SCHEMA ${schema}`);
    const url = new URL(process.env.TEST_DATABASE_URL!);
    url.searchParams.set('options', `-c search_path=${schema}`);
    process.env.DATABASE_URL = url.href;
    const db = await import('../src/server/db.ts');
    const pool = db.createPool({ connectionString: url.href, max: 4 });
    t.after(async () => {
      await pool.end();
      await db.pool.end();
      await admin.query(`DROP SCHEMA ${schema} CASCADE`);
      await admin.end();
    });
    await db.initializeDatabase();
    const messageId = randomUUID();
    await pool.query(
      `INSERT INTO messages(id,owner_id,role,text) VALUES($1,'owner','assistant',$2)`,
      [messageId, 'a'.repeat(900)],
    );
    const app = await build(pool);
    assert.equal((await post(app, { messageId, reason: 'other' })).statusCode, 200);
    const rows = (await pool.query('SELECT * FROM content_reports')).rows;
    assert.equal(rows.length, 1);
    assert.equal(rows[0].message_id, messageId);
    assert.equal(rows[0].excerpt.length, 500);
    assert.equal(rows[0].comment, null);
  },
);
