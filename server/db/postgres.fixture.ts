import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { drizzle } from 'drizzle-orm/node-postgres';
import { Client, Pool } from 'pg';
import { afterAll, beforeAll, beforeEach } from 'vitest';

import type { Database } from './client';
import * as schema from './schema';

export const POSTGRES_URL = process.env.SAFEPOINT_TEST_DATABASE_URL || null;

const MIGRATIONS = path.join(import.meta.dirname, '..', '..', 'drizzle');

export function migrationsInto(into: string): string[] {
  const journal = JSON.parse(
    readFileSync(path.join(MIGRATIONS, 'meta', '_journal.json'), 'utf8'),
  ) as { entries: { tag: string }[] };
  return journal.entries.flatMap(({ tag }) => {
    const sql = readFileSync(path.join(MIGRATIONS, `${tag}.sql`), 'utf8')
      .split('"public".')
      .join(`"${into}".`);
    const left = sql
      .split('\n')
      .filter((line) => !line.trimStart().startsWith('--'))
      .join('\n');
    if (/\bpublic\b/i.test(left))
      throw new Error(`${tag}.sql names public in a way not rewritten.`);
    return sql
      .split('--> statement-breakpoint')
      .map((statement) => statement.trim())
      .filter(Boolean);
  });
}

async function tablesOf(client: Client, of: string) {
  const { rows } = await client.query<{ name: string }>(
    `select tablename as name from pg_tables where schemaname = $1 order by tablename`,
    [of],
  );
  const counted: Record<string, number> = {};
  for (const { name } of rows) {
    const { rows: count } = await client.query<{ n: string }>(
      `select count(*) as n from ${quoted(of)}.${quoted(name)}`,
    );
    counted[name] = Number(count[0]!.n);
  }
  return counted;
}

const quoted = (name: string) => `"${name.replaceAll('"', '""')}"`;

function directOnly(url: string) {
  const host = new URL(url).hostname;
  if (host.includes('-pooler'))
    throw new Error(
      'SAFEPOINT_TEST_DATABASE_URL is a pooled URL: give the direct one.',
    );
  if (process.env.VERCEL || process.env.NODE_ENV === 'production')
    throw new Error('The PostgreSQL tests never run in production.');
}

export type Postgres = {
  db: () => Database;
  schema: () => string;
  url: () => string;
  reset: () => Promise<void>;
  publicBefore: () => Record<string, number>;
  publicNow: () => Promise<Record<string, number>>;
};

export function inPostgresDatabase({
  connections = 10,
}: { connections?: number } = {}): Postgres {
  const name = `safepoint_test_${randomBytes(6).toString('hex')}`;
  let admin: Client | null = null;
  let pool: Pool | null = null;
  let db: Database | null = null;
  let before: Record<string, number> = {};
  let tables = '';
  const searchPath = `-c search_path=${name}`;
  const urlOf = () => {
    const url = new URL(POSTGRES_URL!);
    url.searchParams.set('options', searchPath);
    return url.toString();
  };
  const reset = async () => {
    await admin!.query(`truncate table ${tables} restart identity cascade`);
  };
  if (POSTGRES_URL) {
    beforeAll(async () => {
      directOnly(POSTGRES_URL);
      const client = new Client({ connectionString: POSTGRES_URL });
      await client.connect();
      admin = client;
      before = await tablesOf(admin, 'public');
      await admin.query('begin');
      try {
        await admin.query(`create schema ${quoted(name)}`);
        await admin.query(`set local search_path to ${quoted(name)}`);
        for (const statement of migrationsInto(name))
          await admin.query(statement);
        await admin.query('commit');
      } catch (error) {
        await admin.query('rollback');
        throw error;
      }
      const made = Object.keys(await tablesOf(admin, name));
      tables = made.map((table) => `${quoted(name)}.${quoted(table)}`).join();
      pool = new Pool({
        connectionString: POSTGRES_URL,
        options: searchPath,
        max: connections,
      });
      pool.on('error', () => undefined);
      db = drizzle({ client: pool, schema }) as unknown as Database;
      const { rows } = await pool.query<{ at: string }>(
        'select current_schema() as at',
      );
      if (rows[0]?.at !== name)
        throw new Error(`Connections use ${rows[0]?.at}, not ${name}.`);
    });
    beforeEach(async () => {
      const { useDatabaseInTests } = await import('./client');
      await reset();
      useDatabaseInTests(db);
    });
    afterAll(async () => {
      try {
        const { useDatabaseInTests } = await import('./client');
        useDatabaseInTests(null);
        await pool?.end();
        if (admin) {
          const after = await tablesOf(admin, 'public');
          if (JSON.stringify(after) !== JSON.stringify(before))
            throw new Error(
              `The run changed public: ${JSON.stringify(before)} before, ${JSON.stringify(after)} after.`,
            );
        }
      } finally {
        await admin?.query(`drop schema if exists ${quoted(name)} cascade`);
        await admin?.end();
      }
    });
  }
  return {
    db: () => {
      if (!db) throw new Error('No PostgreSQL test database: none was given.');
      return db;
    },
    schema: () => name,
    url: urlOf,
    reset,
    publicBefore: () => before,
    publicNow: () => tablesOf(admin!, 'public'),
  };
}

export const REPEATS = Number(process.env.SAFEPOINT_TEST_REPEATS) || 25;
