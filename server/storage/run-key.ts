import 'server-only';

import { sql } from 'drizzle-orm';

import type { Database } from '@/server/db/client';

export type RunKey = { process: string; readId: string; fingerprint: string };

export async function lockRunKey(db: Database, key: RunKey) {
  await db.execute(
    sql`select pg_advisory_xact_lock(hashtextextended(${`run-key:${key.process}:${key.readId}:${key.fingerprint}`}, 0))`,
  );
}
