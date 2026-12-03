import 'server-only';

import { randomUUID } from 'node:crypto';

import { and, eq, or, sql, type SQL } from 'drizzle-orm';
import type { z } from 'zod';

import type { ProposalActivity } from '@/lib/engine/types';
import { database } from '@/server/db/client';
import { ensureProcess } from '@/server/db/scope';
import { failureLine } from '@/server/storage/failures';
import { JOB_KINDS, jobs } from '@/server/db/schema';
import { runner, type RunStatus } from '@/server/workflows/runner';

type Progress = {
  step: string;
  running: boolean;
  error: string | null;
  writing?: string | null | undefined;
  activity?: ProposalActivity | undefined;
};

export type JobKey = {
  kind: (typeof JOB_KINDS)[number];
  process: string;
  key: string;
};

export type JobRecord<P extends Progress> = JobKey & {
  schema: z.ZodType<P>;
  interrupted: string;
};

export const LEASE_MS = 60_000;
const FRESH_MS = 10_000;

const whereJob = (job: JobKey) =>
  and(
    eq(jobs.process, job.process),
    eq(jobs.kind, job.kind),
    eq(jobs.key, job.key),
  );

const olderThan = (ms: number) =>
  sql`${jobs.heartbeatAt} < now() - make_interval(secs => ${ms / 1000})`;
const lapsed = sql`(${jobs.runId} is null and coalesce(${olderThan(LEASE_MS)}, true))`;

const columns = (progress: Progress) => ({
  step: progress.step,
  running: progress.running,
  error: progress.error,
  writing: progress.writing ?? null,
  activity: progress.activity ?? null,
});

type Kept = Pick<
  typeof jobs.$inferSelect,
  'step' | 'running' | 'error' | 'writing' | 'activity' | 'holder' | 'runId'
> & { lapsed: boolean; fresh: boolean };

async function keptRow(job: JobKey): Promise<Kept | null> {
  const [row] = await (
    await database()
  )
    .select({
      step: jobs.step,
      running: jobs.running,
      error: jobs.error,
      writing: jobs.writing,
      activity: jobs.activity,
      holder: jobs.holder,
      runId: jobs.runId,
      lapsed: sql<boolean>`${lapsed}`,
      fresh: sql<boolean>`not coalesce(${olderThan(FRESH_MS)}, true)`,
    })
    .from(jobs)
    .where(whereJob(job));
  return row ?? null;
}

function progressOf<P extends Progress>(
  schema: z.ZodType<P>,
  row: Pick<Kept, 'step' | 'running' | 'error' | 'writing' | 'activity'>,
): P | null {
  const parsed = schema.safeParse({
    step: row.step,
    error: row.error,
    running: row.running,
    writing: row.writing,
    ...(row.activity ? { activity: row.activity } : {}),
  });
  return parsed.success ? parsed.data : null;
}

const live = (status: RunStatus) =>
  status === 'pending' || status === 'running';

async function standing(row: Kept): Promise<'live' | 'over'> {
  if (!row.runId) return row.lapsed ? 'over' : 'live';
  if (row.fresh) return 'live';
  try {
    return live(await runner().status(row.runId)) ? 'live' : 'over';
  } catch {
    return 'live';
  }
}

async function settleOver(job: JobKey, runId: string, error: string) {
  await (
    await database()
  )
    .update(jobs)
    .set({ running: false, error, updatedAt: sql`now()` })
    .where(and(whereJob(job), eq(jobs.runId, runId), eq(jobs.running, true)));
}

export async function jobProgress<P extends Progress>(
  job: JobRecord<P>,
): Promise<P | null> {
  const row = await keptRow(job);
  const kept = row && progressOf(job.schema, row);
  if (!row || !kept) return null;
  if (!kept.running || (await standing(row)) === 'live') return kept;
  if (row.runId) await settleOver(job, row.runId, job.interrupted);
  return { ...kept, running: false, error: job.interrupted };
}

export async function claimJob<P extends Progress>(
  job: JobRecord<P>,
  initial: P,
): Promise<{ holder: string } | { other: P | null }> {
  const db = await database();
  const before = await keptRow(job);
  let over: SQL | undefined;
  if (before?.running) {
    if ((await standing(before)) === 'live')
      return { other: progressOf(job.schema, before) };
    if (before.runId) over = eq(jobs.runId, before.runId);
  }
  await ensureProcess(db, job.process);
  const holder = randomUUID();
  const claimed = {
    ...columns(initial),
    holder,
    runId: null,
    heartbeatAt: sql`now()`,
    startedAt: sql`now()`,
  };
  const taken = await db
    .insert(jobs)
    .values({ process: job.process, kind: job.kind, key: job.key, ...claimed })
    .onConflictDoUpdate({
      target: [jobs.process, jobs.kind, jobs.key],
      set: { ...claimed, updatedAt: sql`now()` },
      setWhere: or(sql`not ${jobs.running}`, lapsed, over),
    })
    .returning({ holder: jobs.holder });
  if (taken.length) return { holder };
  const row = await keptRow(job);
  return { other: row && progressOf(job.schema, row) };
}

export type Fence = { holder: string; runId?: string | null };

const fenced = (job: JobKey, { holder, runId }: Fence) =>
  and(
    whereJob(job),
    runId
      ? or(eq(jobs.holder, holder), eq(jobs.runId, runId))
      : eq(jobs.holder, holder),
  );

export async function recordRun(job: JobKey, holder: string, runId: string) {
  await (
    await database()
  )
    .update(jobs)
    .set({ runId, heartbeatAt: sql`now()`, updatedAt: sql`now()` })
    .where(fenced(job, { holder }));
}

export async function readJob<P extends Progress>(
  job: JobKey,
  schema: z.ZodType<P>,
): Promise<{ progress: P | null; startedAt: Date } | null> {
  const [row] = await (
    await database()
  )
    .select()
    .from(jobs)
    .where(whereJob(job));
  return row
    ? { progress: progressOf(schema, row), startedAt: row.startedAt }
    : null;
}

export async function noteJob(
  job: JobKey,
  fence: Fence,
  progress: Progress,
): Promise<boolean> {
  const written = await (
    await database()
  )
    .update(jobs)
    .set({
      ...columns(progress),
      ...(fence.runId
        ? { runId: sql`coalesce(${jobs.runId}, ${fence.runId})` }
        : {}),
      heartbeatAt: sql`now()`,
      updatedAt: sql`now()`,
    })
    .where(fenced(job, fence))
    .returning({ key: jobs.key });
  return written.length > 0;
}

const tokenOf = ({ kind, process, key }: JobKey) =>
  `safepoint:${kind}:${process}:${key}`;

export type Starting = { notStarted?: () => Promise<void> };

export async function startJob<P extends Progress, I>(
  job: JobRecord<P> &
    Starting & {
      initial: P;
      workflow: (input: I) => Promise<unknown>;
      input: (holder: string) => NoInfer<I>;
      held?: (holder: string) => void;
    },
): Promise<P> {
  const claim = await claimJob(job, job.initial);
  if ('other' in claim) {
    await job.notStarted?.();
    return { ...job.initial, ...claim.other };
  }
  const { holder } = claim;
  job.held?.(holder);
  try {
    const { runId } = await runner().start(
      job.workflow,
      [job.input(holder)],
      tokenOf(job),
    );
    await recordRun(job, holder, runId);
    return job.initial;
  } catch (error) {
    const stopped = {
      ...job.initial,
      running: false,
      error: failureLine(error),
    };
    await noteJob(job, { holder }, stopped);
    await job.notStarted?.();
    return stopped;
  }
}
