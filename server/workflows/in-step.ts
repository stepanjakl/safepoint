import 'server-only';

import { getWorkflowMetadata, RetryableError } from 'workflow';

import { ModelsResting } from '@/lib/engine/calls';
import { fingerprintOf } from '@/lib/engine/fingerprint';
import {
  draftProgressSchema,
  type DefinitionProcess,
  type DefinitionSet,
  type DraftProgress,
} from '@/lib/engine/types';
import { noteJob, readJob } from '@/server/jobs/run-job';
import { processOfDefinitions } from '@/server/operations/kept-processes';
import { keptRead, READ_GONE } from '@/server/storage/reads/run-reads';
import { loadRevision, loadSet } from '@/server/storage/rules/rulebooks';
import { failureLine } from '@/server/storage/failures';
import { versionByHash } from '@/server/storage/rules/instructions';
import {
  attemptRecorder,
  triesSoFar,
  type AttemptContext,
  type Recorder,
} from '@/server/storage/models/model-attempts';

import type { JobRun, Outcome } from './types';

const WAIT_WITHIN_MS = 15 * 60_000;

function runHere(): string | null {
  try {
    return getWorkflowMetadata().workflowRunId;
  } catch {
    return null;
  }
}

export async function inStep<T>(
  run: JobRun,
  context: Omit<AttemptContext, 'process' | 'jobKind' | 'jobKey'>,
  fallback: DraftProgress,
  work: (
    progress: DraftProgress,
    note: () => Promise<void>,
    record: Recorder,
  ) => Promise<T>,
): Promise<Outcome<T>> {
  const kept = await readJob(run.job, draftProgressSchema);
  const progress = kept?.progress ?? fallback;
  const fence = { holder: run.holder, runId: runHere() };
  let tail = Promise.resolve();
  const note = () =>
    (tail = tail.then(async () => {
      try {
        await noteJob(run.job, fence, progress);
      } catch {}
    }));
  const where = {
    ...context,
    process: run.job.process,
    jobKind: run.job.kind,
    jobKey: run.job.key,
  };
  const record = attemptRecorder(
    where,
    kept ? await triesSoFar(where, kept.startedAt) : undefined,
  );
  try {
    const done = await work(progress, note, record);
    await note();
    return { done };
  } catch (error) {
    if (
      error instanceof ModelsResting &&
      error.until - Date.now() <= WAIT_WITHIN_MS
    )
      throw new RetryableError(error.message, {
        retryAfter: new Date(error.until),
      });
    return { stopped: failureLine(error) };
  } finally {
    await tail;
    await record.settled();
  }
}

export async function instructionsOf(process: string, hash: string) {
  const kept = processOfDefinitions(process);
  const version = await versionByHash(kept, hash);
  if (!version) throw new Error('These instructions are no longer kept.');
  return { owner: kept.runs.definitions, text: version.text };
}

export async function rulesOf(
  owner: DefinitionProcess,
  text: string,
  fingerprint: string,
): Promise<DefinitionSet> {
  const current = await loadSet(owner, text);
  if (current && fingerprintOf(current) === fingerprint) return current;
  const revision = await loadRevision(owner, text, fingerprint);
  if (!revision)
    throw new Error('The rules this was started on are no longer kept.');
  return revision;
}

export async function readOf(process: string, readId: string) {
  const read = await keptRead(processOfDefinitions(process).runs.reads, readId);
  if (!read) throw new Error(READ_GONE);
  return read;
}

export async function settle(
  run: JobRun,
  fallback: DraftProgress,
  end: (progress: DraftProgress) => void,
): Promise<void> {
  const kept = await readJob(run.job, draftProgressSchema);
  const progress = kept?.progress ?? fallback;
  progress.running = false;
  end(progress);
  await noteJob(run.job, { holder: run.holder, runId: runHere() }, progress);
}
