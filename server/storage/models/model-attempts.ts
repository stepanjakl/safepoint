import 'server-only';

import { and, count, eq, gte } from 'drizzle-orm';

import type { Attempt, RecordAttempt } from '@/lib/engine/attempts';
import { database } from '@/server/db/client';
import { ensureProcess } from '@/server/db/scope';
import { modelAttempts, type JOB_KINDS } from '@/server/db/schema';

export type AttemptContext = {
  process: string;
  jobKind?: (typeof JOB_KINDS)[number];
  jobKey?: string;
  runId?: string;
  instructionsHash?: string;
  readId?: string;
  fingerprint?: string;
};

export type Recorder = RecordAttempt & { settled: () => Promise<void> };

const triedFor = (purpose: string, definitionId: string | null) =>
  `${purpose}:${definitionId ?? ''}`;

export async function triesSoFar(
  context: AttemptContext &
    Required<Pick<AttemptContext, 'jobKind' | 'jobKey'>>,
  since: Date,
): Promise<Map<string, number>> {
  const rows = await (
    await database()
  )
    .select({
      purpose: modelAttempts.purpose,
      definitionId: modelAttempts.definitionId,
      tries: count(),
    })
    .from(modelAttempts)
    .where(
      and(
        eq(modelAttempts.process, context.process),
        eq(modelAttempts.jobKind, context.jobKind),
        eq(modelAttempts.jobKey, context.jobKey),
        gte(modelAttempts.startedAt, since),
      ),
    )
    .groupBy(modelAttempts.purpose, modelAttempts.definitionId);
  return new Map(
    rows.map((row) => [triedFor(row.purpose, row.definitionId), row.tries]),
  );
}

export function attemptRecorder(
  context: AttemptContext,
  before: Map<string, number> = new Map(),
): Recorder {
  const writing = new Set<Promise<void>>();
  const tries = new Map(before);
  const keep = async (attempt: Attempt, number: number) => {
    const db = await database();
    await ensureProcess(db, context.process);
    await db.insert(modelAttempts).values({
      process: context.process,
      purpose: attempt.purpose,
      model: attempt.model,
      jobKind: context.jobKind ?? null,
      jobKey: context.jobKey ?? null,
      runId: context.runId ?? null,
      instructionsHash: context.instructionsHash ?? null,
      readId: context.readId ?? null,
      fingerprint: context.fingerprint ?? null,
      definitionId: attempt.definitionId,
      attempt: number,
      startedAt: attempt.startedAt,
      durationMs: attempt.durationMs,
      outcome: attempt.outcome,
      inputTokens: attempt.inputTokens,
      outputTokens: attempt.outputTokens,
      thinkingTokens: attempt.thinkingTokens,
      requests: attempt.requests,
      waitedMs: attempt.waitedMs,
      asked: attempt.asked,
      answer: attempt.answer,
      error: attempt.error,
    });
  };
  const record: RecordAttempt = (attempt) => {
    const of = triedFor(attempt.purpose, attempt.definitionId);
    const number = (tries.get(of) ?? 0) + 1;
    tries.set(of, number);
    const kept = keep(attempt, number).catch(() => undefined);
    writing.add(kept);
    void kept.then(() => writing.delete(kept));
  };
  return Object.assign(record, {
    settled: async () => {
      while (writing.size) await Promise.all([...writing]);
    },
  });
}
