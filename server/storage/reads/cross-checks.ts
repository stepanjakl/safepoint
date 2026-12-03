import 'server-only';

import type { RecordAttempt } from '@/lib/engine/attempts';

import { and, eq } from 'drizzle-orm';
import { z } from 'zod';

import {
  calculate,
  crossCheckBatch,
  type CrossCheck,
} from '@/lib/engine/calculate';
import { DRAFT_MODELS, type Resolve } from '@/lib/engine/calls';
import type { KeptRead } from '@/lib/engine/records';
import type { DefinitionProcess, DefinitionSet } from '@/lib/engine/types';
import { modelsFor, type ModelPreference } from '@/lib/models';

import { database } from '@/server/db/client';
import { ensureProcess } from '@/server/db/scope';
import { crossChecks } from '@/server/db/schema';

import { readProcessOf } from './run-reads';
import { dropPart, keepPart, keptPart } from './answer-parts';

const BATCH = 25;

const cellsSchema = z.record(
  z.string(),
  z.record(
    z.string(),
    z.object({ model: z.number(), working: z.string(), agrees: z.boolean() }),
  ),
);
export const crossCheckPartSchema = z.object({
  cells: cellsSchema,
  models: z.array(z.string()),
});

const runKey = (owner: DefinitionProcess, readId: string, fp: string) => ({
  process: owner.id,
  readId,
  fingerprint: fp,
});

export const crossCheckSchema = z.object({
  fingerprint: z.string(),
  readId: z.string(),
  model: z.string(),
  at: z.string(),
  cells: cellsSchema,
  agreed: z.number(),
  total: z.number(),
});

export async function keepCrossCheck(
  owner: DefinitionProcess,
  check: CrossCheck,
): Promise<void> {
  const body = crossCheckSchema.parse(check);
  const db = await database();
  await ensureProcess(db, owner.id);
  const row = {
    checkedAt: new Date(body.at),
    model: body.model,
    agreed: body.agreed,
    total: body.total,
    body,
  };
  await db.transaction(async (tx) => {
    await tx
      .insert(crossChecks)
      .values({
        process: owner.id,
        readProcess: readProcessOf(owner),
        readId: body.readId,
        fingerprint: body.fingerprint,
        ...row,
      })
      .onConflictDoUpdate({
        target: [
          crossChecks.process,
          crossChecks.readId,
          crossChecks.fingerprint,
        ],
        set: row,
      });
    await dropPart(
      tx,
      'cross-check',
      runKey(owner, body.readId, body.fingerprint),
    );
  });
}

export async function keptCrossCheck(
  owner: DefinitionProcess,
  readId: string,
  fingerprint: string,
): Promise<CrossCheck | null> {
  const [row] = await (
    await database()
  )
    .select({ body: crossChecks.body })
    .from(crossChecks)
    .where(
      and(
        eq(crossChecks.process, owner.id),
        eq(crossChecks.readId, readId),
        eq(crossChecks.fingerprint, fingerprint),
      ),
    );
  const parsed = row && crossCheckSchema.safeParse(row.body);
  return parsed?.success ? parsed.data : null;
}

type Asking = {
  model?: ModelPreference | null;
  resolve?: Resolve;
  record?: RecordAttempt;
};

function opening(owner: DefinitionProcess, set: DefinitionSet, read: KeptRead) {
  const calculation = calculate(owner, set, read);
  const keys = calculation.rows.map((row) => row.key);
  if (!keys.length) throw new Error('The read has no records.');
  return { calculation, keys };
}

export async function crossCheckBatches(
  owner: DefinitionProcess,
  set: DefinitionSet,
  read: KeptRead,
  readId: string,
  batch = BATCH,
): Promise<string[][]> {
  const { calculation, keys } = opening(owner, set, read);
  const key = runKey(owner, readId, calculation.fingerprint);
  const sofar = await keptPart('cross-check', key, crossCheckPartSchema);
  const left = keys.filter((key) => !sofar?.cells[key]);
  const batches: string[][] = [];
  for (let at = 0; at < left.length; at += batch)
    batches.push(left.slice(at, at + batch));
  return batches;
}

export async function answerCrossCheckBatch(
  owner: DefinitionProcess,
  set: DefinitionSet,
  read: KeptRead,
  readId: string,
  text: string,
  batch: string[],
  { model: chosen = null, resolve, record }: Asking = {},
): Promise<void> {
  const { calculation } = opening(owner, set, read);
  const key = runKey(owner, readId, calculation.fingerprint);
  const sofar = await keptPart('cross-check', key, crossCheckPartSchema);
  const [first, ...rest] = batch.filter((key) => !sofar?.cells[key]);
  if (!first) return;
  const answer = await crossCheckBatch(
    owner,
    calculation,
    read,
    text,
    [first, ...rest],
    modelsFor(chosen, DRAFT_MODELS),
    resolve,
    record,
  );
  await keepPart('cross-check', key, crossCheckPartSchema, {
    cells: { ...sofar?.cells, ...answer.cells },
    models: [...new Set([...(sofar?.models ?? []), answer.model])],
  });
}

export async function finishCrossCheck(
  owner: DefinitionProcess,
  set: DefinitionSet,
  read: KeptRead,
  readId: string,
  at: string,
): Promise<CrossCheck> {
  const { calculation, keys } = opening(owner, set, read);
  const { fingerprint } = calculation;
  const kept = await keptCrossCheck(owner, readId, fingerprint);
  if (kept?.at === at) return kept;
  const key = runKey(owner, readId, fingerprint);
  const sofar = await keptPart('cross-check', key, crossCheckPartSchema);
  const missing = keys.filter((key) => !sofar?.cells[key]);
  if (!sofar || missing.length)
    throw new Error(
      `Not every record was answered: ${missing.slice(0, 5).join(', ')}.`,
    );
  const all = keys.flatMap((key) => Object.values(sofar.cells[key]!));
  const check: CrossCheck = {
    fingerprint,
    readId,
    model: sofar.models.join(', '),
    at,
    cells: Object.fromEntries(keys.map((key) => [key, sofar.cells[key]!])),
    agreed: all.filter((cell) => cell.agrees).length,
    total: all.length,
  };
  await keepCrossCheck(owner, check);
  return check;
}

export async function crossCheck(
  owner: DefinitionProcess,
  set: DefinitionSet,
  read: KeptRead,
  readId: string,
  text: string,
  { batch = BATCH, ...asking }: Asking & { batch?: number } = {},
): Promise<CrossCheck> {
  const batches = await crossCheckBatches(owner, set, read, readId, batch);
  for (const keys of batches)
    await answerCrossCheckBatch(owner, set, read, readId, text, keys, asking);
  return finishCrossCheck(owner, set, read, readId, new Date().toISOString());
}
