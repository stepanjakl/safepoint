import 'server-only';

import { and, eq, sql } from 'drizzle-orm';
import type { z } from 'zod';

import { database, type Database } from '@/server/db/client';
import { ensureProcess } from '@/server/db/scope';
import { answerParts, type PART_KINDS } from '@/server/db/schema';

import { readProcessOf } from './run-reads';
import type { RunKey } from '@/server/storage/run-key';

export type PartKind = (typeof PART_KINDS)[number];

const keyOf = (kind: PartKind, { process, readId, fingerprint }: RunKey) =>
  and(
    eq(answerParts.process, process),
    eq(answerParts.kind, kind),
    eq(answerParts.readId, readId),
    eq(answerParts.fingerprint, fingerprint),
  );

export async function keptPart<T>(
  kind: PartKind,
  key: RunKey,
  schema: z.ZodType<T>,
): Promise<T | null> {
  const [row] = await (
    await database()
  )
    .select({ body: answerParts.body })
    .from(answerParts)
    .where(keyOf(kind, key));
  const parsed = row && schema.safeParse(row.body);
  return parsed?.success ? parsed.data : null;
}

export async function keepPart<T>(
  kind: PartKind,
  key: RunKey,
  schema: z.ZodType<T>,
  part: T,
): Promise<void> {
  const body = schema.parse(part);
  const db = await database();
  await ensureProcess(db, key.process);
  await db
    .insert(answerParts)
    .values({
      ...key,
      readProcess: readProcessOf({ id: key.process }),
      kind,
      body,
    })
    .onConflictDoUpdate({
      target: [
        answerParts.process,
        answerParts.kind,
        answerParts.readId,
        answerParts.fingerprint,
      ],
      set: { body, updatedAt: sql`now()` },
    });
}

export async function dropPart(
  db: Database,
  kind: PartKind,
  key: RunKey,
): Promise<void> {
  await db.delete(answerParts).where(keyOf(kind, key));
}
