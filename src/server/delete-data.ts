import { readdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import type { FastifyInstance } from 'fastify';
import type { Pool } from 'pg';
import { z } from 'zod';
import { logFailure } from './failure-log.ts';
import { transaction } from './transaction.ts';

export const deleteConfirmation = 'ELIMINAR';

const keptTables: Record<string, string> = {
  nod_locks: 'server locks',
  integration_identities: 'server integration identity',
  channel_poll_offsets: 'server messaging offsets',
  channel_sessions: 'server messaging session',
  channel_session_keys: 'server messaging session',
  vault_key_check: 'server encryption check',
  model_settings: 'server model host settings',
  model_connections: 'server-managed model connections',
};

const body = z.object({ confirm: z.literal(deleteConfirmation) }).strict();

export function registerDeleteData(
  app: FastifyInstance,
  dependencies: {
    pool: Pool;
    ownerId: string;
    directories?: string[];
    disconnectApps?: () => Promise<string[]>;
    removeModelConnections?: () => Promise<string[]>;
    unlinkChannels?: () => Promise<void>;
  },
) {
  const { pool, ownerId } = dependencies;
  app.post('/api/account/delete-data', async (request) => {
    body.parse(request.body);
    const removed: string[] = [];
    const kept = Object.values(keptTables).filter(
      (name, index, all) => all.indexOf(name) === index,
    );
    const failed: string[] = [];

    const attempt = async (name: string, run: () => Promise<unknown>) => {
      try {
        await run();
        return true;
      } catch (error) {
        logFailure('delete_data_step_failed', error);
        failed.push(name);
        return false;
      }
    };

    if (
      dependencies.unlinkChannels &&
      (await attempt('chat channels', dependencies.unlinkChannels))
    )
      removed.push('chat channels');
    if (dependencies.disconnectApps)
      await attempt('connected apps', async () => {
        const left = await dependencies.disconnectApps!();
        if (left.length) throw new Error('Some connected apps could not be disconnected.');
        removed.push('connected apps');
      });
    if (dependencies.removeModelConnections)
      await attempt('model connections', async () => {
        const left = await dependencies.removeModelConnections!();
        if (left.length) throw new Error('Some model connections could not be removed.');
        removed.push('model connections');
      });

    const tables = await transaction(async (client) => {
      const { rows } = await client.query<{ tablename: string }>(
        'SELECT tablename FROM pg_tables WHERE schemaname=current_schema() ORDER BY tablename',
      );
      const names = rows.map((row) => row.tablename).filter((name) => !(name in keptTables));
      if (names.length)
        await client.query(
          `TRUNCATE ${names.map((name) => `"${name.replaceAll('"', '""')}"`).join(',')} RESTART IDENTITY`,
        );
      await client.query(
        "UPDATE model_settings SET selection=NULL,selection_set=false,routes='{}',backups='[]' WHERE owner_id=$1",
        [ownerId],
      );
      await client.query('DELETE FROM model_connections WHERE owner_id=$1 AND NOT managed', [
        ownerId,
      ]);
      return names;
    }, pool);
    removed.push(...tables);

    for (const directory of dependencies.directories ?? [])
      await attempt(`files in ${directory.split('/').pop()}`, async () => {
        const entries = await readdir(directory).catch((error: NodeJS.ErrnoException) => {
          if (error.code === 'ENOENT') return [];
          throw error;
        });
        for (const entry of entries)
          await rm(join(directory, entry), { recursive: true, force: true });
        removed.push(`files in ${directory.split('/').pop()}`);
      });

    return {
      ok: failed.length === 0,
      removed,
      kept: [...kept, ...failed.map((name) => `${name} (not removed)`)],
    };
  });
}
