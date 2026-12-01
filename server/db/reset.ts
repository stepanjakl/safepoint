import 'server-only';

import { sql } from 'drizzle-orm';

import type { Database, Driver, Environment } from './client.ts';

export const RESETTABLE = 'SAFEPOINT_RESETTABLE_DATABASE_URL';

export function resetRefusal(
  driver: Driver,
  env: Environment = process.env,
): string | null {
  if (env.VERCEL || env.VERCEL_ENV)
    return 'Refused: a reset never runs on Vercel.';
  if (env.NODE_ENV === 'production') return 'Refused: NODE_ENV is production.';
  if (driver.kind === 'pglite') return null;
  const marked = env[RESETTABLE];
  if (!marked)
    return `Refused: the database is a server, and ${RESETTABLE} does not mark any as development. Set it to this exact URL to reset it.`;
  if (marked !== driver.url)
    return `Refused: the database URL is not the one ${RESETTABLE} marks as development.`;
  return null;
}

export async function dropEverything(db: Database) {
  await db.execute(sql`drop schema if exists drizzle cascade`);
  await db.execute(sql`drop schema if exists public cascade`);
  await db.execute(sql`create schema public`);
}
