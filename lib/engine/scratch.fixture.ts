import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import type { PGlite } from '@electric-sql/pglite';
import type { SQL } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, beforeEach, vi } from 'vitest';

import type { Database } from '@/server/db/client';

export function inScratchDirectory() {
  let scratch = '';
  beforeEach(() => {
    scratch = mkdtempSync(path.join(tmpdir(), 'definitions-'));
    vi.spyOn(process, 'cwd').mockReturnValue(scratch);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    rmSync(scratch, { recursive: true, force: true });
  });
  return () => scratch;
}

const MIGRATIONS = path.join(import.meta.dirname, '..', '..', 'drizzle');

export function inScratchDatabase() {
  let client: PGlite | null = null;
  let db: Database | null = null;
  let tables = '';
  beforeAll(async () => {
    const { PGlite } = await import('@electric-sql/pglite');
    const { drizzle } = await import('drizzle-orm/pglite');
    const { migrate } = await import('drizzle-orm/pglite/migrator');
    const schema = await import('@/server/db/schema');
    client = await PGlite.create();
    const migrated = drizzle({ client, schema });
    await migrate(migrated, { migrationsFolder: MIGRATIONS });
    db = migrated;
    const { rows } = await client.query<{ name: string }>(
      `select quote_ident(tablename) as name from pg_tables where schemaname = 'public'`,
    );
    tables = rows.map((row) => `public.${row.name}`).join(', ');
  });
  beforeEach(async () => {
    const { useDatabaseInTests } = await import('@/server/db/client');
    await client!.exec(`truncate table ${tables} restart identity cascade`);
    useDatabaseInTests(db);
  });
  afterEach(async () => {
    const { useDatabaseInTests } = await import('@/server/db/client');
    useDatabaseInTests(null);
  });
  afterAll(async () => {
    await client?.close();
    client = db = null;
  });
  return () => {
    if (!db) throw new Error('The scratch database exists only in a test.');
    return db;
  };
}

export function inScratchStorage() {
  return { directory: inScratchDirectory(), database: inScratchDatabase() };
}

export async function rowsOf<T>(db: Database, query: SQL): Promise<T[]> {
  return ((await db.execute(query)) as unknown as { rows: T[] }).rows;
}

export const eventually = <T>(check: () => T | Promise<T>) =>
  vi.waitFor(check, { timeout: 4_000 });
