import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdir, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import Fastify from 'fastify';
import pg from 'pg';

test(
  'deleting owner data requires the confirmation word and empties every owner table',
  { skip: !process.env.TEST_DATABASE_URL, timeout: 60_000 },
  async (t) => {
    const schema = `test_delete_${randomUUID().replaceAll('-', '')}`;
    const admin = new pg.Pool({ connectionString: process.env.TEST_DATABASE_URL });
    await admin.query(`CREATE SCHEMA ${schema}`);
    const url = new URL(process.env.TEST_DATABASE_URL!);
    url.searchParams.set('options', `-c search_path=${schema}`);
    process.env.DATABASE_URL = url.href;
    const db = await import('../src/server/db.ts');
    const { registerDeleteData } = await import('../src/server/delete-data.ts');
    const { createAccountStore } = await import('../src/server/account-store.ts');
    const { createPostgresObjectStore } = await import('../src/server/object-storage.ts');
    const { ownerId } = await import('../src/server/config.ts');
    const pool = db.createPool({ connectionString: url.href, max: 4 });
    const root = await mkdtemp(join(tmpdir(), 'delete-data-'));
    t.after(async () => {
      await pool.end();
      await db.pool.end();
      await admin.query(`DROP SCHEMA ${schema} CASCADE`);
      await admin.end();
      await rm(root, { recursive: true, force: true });
    });
    await db.initializeDatabase();
    await createAccountStore(pool).initialize();
    const objects = createPostgresObjectStore({ database: pool, ownerId });
    await objects.initialize();
    await pool.query(
      `CREATE TABLE push_devices(id uuid PRIMARY KEY,owner_id text NOT NULL,token text NOT NULL);
       CREATE TABLE model_settings(owner_id text PRIMARY KEY,selection jsonb,selection_set boolean NOT NULL DEFAULT false,routes jsonb NOT NULL DEFAULT '{}',backups jsonb NOT NULL DEFAULT '[]');
       CREATE TABLE model_connections(id uuid PRIMARY KEY,owner_id text NOT NULL,managed boolean NOT NULL DEFAULT false);`,
    );
    const threadId = randomUUID();
    const messageId = randomUUID();
    await pool.query('INSERT INTO threads(id,owner_id) VALUES($1,$2)', [threadId, ownerId]);
    await pool.query(
      "INSERT INTO messages(id,owner_id,role,text,thread_id) VALUES($1,$2,'user','hola',$3)",
      [messageId, ownerId, threadId],
    );
    await pool.query(
      "INSERT INTO approvals(id,owner_id,thread_id,action,args) VALUES($1,$2,$3,'x','{}')",
      [randomUUID(), ownerId, threadId],
    );
    await pool.query('INSERT INTO preferences(owner_id,notification_rule) VALUES($1,$2)', [
      ownerId,
      'avísame todo',
    ]);
    await pool.query('INSERT INTO push_devices(id,owner_id,token) VALUES($1,$2,$3)', [
      randomUUID(),
      ownerId,
      'token',
    ]);
    await pool.query(
      'INSERT INTO account_settings(owner_id,onboarding_completed) VALUES($1,true)',
      [ownerId],
    );
    await pool.query("INSERT INTO model_settings(owner_id,selection) VALUES($1,'{}')", [ownerId]);
    const managed = randomUUID();
    await pool.query(
      'INSERT INTO model_connections(id,owner_id,managed) VALUES($1,$2,false),($3,$2,true)',
      [randomUUID(), ownerId, managed],
    );
    await pool.query(
      "INSERT INTO private_objects(owner_id,object_key,version,bytes) VALUES($1,'memory/a.md','v','\\x01')",
      [ownerId],
    );
    await mkdir(join(root, 'sessions'));
    await writeFile(join(root, 'sessions', 'chat.jsonl'), 'privado');

    const calls: string[] = [];
    const app = Fastify();
    app.setErrorHandler((error: { statusCode?: number; name: string }, _request, reply) =>
      reply.code(error.name === 'ZodError' ? 400 : (error.statusCode ?? 500)).send({}),
    );
    registerDeleteData(app, {
      pool,
      ownerId,
      directories: [join(root, 'sessions'), join(root, 'missing')],
      disconnectApps: async () => {
        calls.push('apps');
        return [];
      },
      unlinkChannels: async () => {
        calls.push('channels');
      },
    });
    t.after(() => app.close());
    const count = async (table: string) =>
      (await pool.query<{ n: number }>(`SELECT count(*)::int AS n FROM ${table}`)).rows[0]!.n;

    for (const payload of [{}, { confirm: 'eliminar' }, { confirm: 'ELIMINAR', extra: 1 }]) {
      const response = await app.inject({
        method: 'POST',
        url: '/api/account/delete-data',
        payload,
      });
      assert.equal(response.statusCode, 400);
    }
    assert.equal(await count('threads'), 1);
    assert.deepEqual(calls, []);

    const response = await app.inject({
      method: 'POST',
      url: '/api/account/delete-data',
      payload: { confirm: 'ELIMINAR' },
    });
    assert.equal(response.statusCode, 200);
    const result = response.json<{ ok: boolean; removed: string[]; kept: string[] }>();
    assert.equal(result.ok, true);
    assert.ok(result.removed.includes('messages'));
    assert.ok(result.kept.includes('server-managed model connections'));
    assert.deepEqual(calls, ['channels', 'apps']);
    for (const table of [
      'threads',
      'messages',
      'approvals',
      'preferences',
      'push_devices',
      'account_settings',
      'private_objects',
    ])
      assert.equal(await count(table), 0, table);
    assert.equal(await count('model_settings'), 1);
    assert.deepEqual(
      (await pool.query('SELECT id FROM model_connections')).rows.map((row) => row.id),
      [managed],
    );
    assert.deepEqual(await readdir(join(root, 'sessions')), []);
  },
);
