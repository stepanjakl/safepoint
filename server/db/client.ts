import 'server-only';

import { mkdir } from 'node:fs/promises';
import path from 'node:path';

import { drizzle as overPool } from 'drizzle-orm/node-postgres';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import { Pool } from 'pg';

import * as schema from './schema.ts';

type Schema = typeof schema;

export type Database = PgDatabase<PgQueryResultHKT, Schema>;

export type Environment = Record<string, string | undefined>;

export type Driver =
  { kind: 'node-postgres'; url: string } | { kind: 'pglite'; dataDir: string };

export function driverFor(
  env: Environment = process.env,
  { migrating = false }: { migrating?: boolean } = {},
): Driver {
  const url =
    (migrating ? env.DATABASE_URL_UNPOOLED : undefined) || env.DATABASE_URL;
  if (!url && env.VERCEL)
    throw new Error(
      'DATABASE_URL is not set. On Vercel the app keeps everything in the Postgres database that variable names, and has no local one to fall back to: set DATABASE_URL (and DATABASE_URL_UNPOOLED) in the project settings.',
    );
  return url
    ? { kind: 'node-postgres', url }
    : {
        kind: 'pglite',
        dataDir: path.resolve(
          /*turbopackIgnore: true*/ process.cwd(),
          env.SAFEPOINT_PGLITE_DIR || path.join('data', 'pglite'),
        ),
      };
}

const migrationsFolder = () =>
  path.join(/*turbopackIgnore: true*/ process.cwd(), 'drizzle');

type Opened = {
  db: Database;
  migrate: () => Promise<void>;
  close: () => Promise<void>;
};

export function poolFor(url: string, { max = 5 }: { max?: number } = {}) {
  const pool = new Pool({
    connectionString: url,
    max,
    idleTimeoutMillis: 10_000,
    connectionTimeoutMillis: 10_000,
    query_timeout: 30_000,
    application_name: 'safepoint',
  });
  pool.on('error', () => undefined);
  return pool;
}

export async function open(
  driver: Driver,
  { migrate = driver.kind === 'pglite', migrations = migrationsFolder() } = {},
): Promise<Opened> {
  let opened: Opened;
  if (driver.kind === 'node-postgres') {
    const pool = poolFor(driver.url);
    if (process.env.VERCEL) {
      const { attachDatabasePool } =
        await import('@vercel/functions/db-connections');
      attachDatabasePool(pool);
    }
    const db = overPool({ client: pool, schema });
    opened = {
      db,
      migrate: async () => {
        const { migrate: run } =
          await import('drizzle-orm/node-postgres/migrator');
        await run(db, { migrationsFolder: migrations });
      },
      close: () => pool.end(),
    };
  } else {
    const { PGlite } = await import('@electric-sql/pglite');
    const { drizzle } = await import('drizzle-orm/pglite');
    await mkdir(path.dirname(driver.dataDir), { recursive: true });
    const client = await PGlite.create(driver.dataDir);
    const db = drizzle({ client, schema });
    opened = {
      db,
      migrate: async () => {
        const { migrate: run } = await import('drizzle-orm/pglite/migrator');
        await run(db, { migrationsFolder: migrations });
      },
      close: () => client.close(),
    };
  }
  if (migrate) await opened.migrate();
  return opened;
}

const server = globalThis as {
  safepointDatabase?: Promise<Opened>;
  safepointDatabaseInTests?: Database | null;
  safepointOnce?: Map<string, Promise<void>>;
};

export async function database(): Promise<Database> {
  if (server.safepointDatabaseInTests) return server.safepointDatabaseInTests;
  const driver = driverFor();
  if (
    process.env.VITEST &&
    !process.env.SAFEPOINT_PGLITE_IN_TESTS &&
    driver.kind === 'pglite'
  )
    throw new Error('A test reaches the database through inScratchDatabase().');
  const opening = (server.safepointDatabase ??= open(driver));
  try {
    return (await opening).db;
  } catch (error) {
    if (server.safepointDatabase === opening) delete server.safepointDatabase;
    throw error;
  }
}

export async function closeDatabase() {
  const opening = server.safepointDatabase;
  delete server.safepointDatabase;
  delete server.safepointOnce;
  await (await opening?.catch(() => null))?.close();
}

export function useDatabaseInTests(db: Database | null) {
  if (!process.env.VITEST)
    throw new Error('Only a test hands the database in.');
  server.safepointDatabaseInTests = db;
  delete server.safepointOnce;
}

export function oncePerDatabase(
  key: string,
  task: () => Promise<void>,
): Promise<void> {
  const done = (server.safepointOnce ??= new Map());
  let running = done.get(key);
  if (!running) {
    running = task();
    done.set(key, running);
    running.catch(() => {
      if (done.get(key) === running) done.delete(key);
    });
  }
  return running;
}
