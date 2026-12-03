import 'server-only';

import {
  answerCrossCheckBatch,
  crossCheckBatches,
  finishCrossCheck,
} from '@/server/storage/reads/cross-checks';
import { ownerFor } from '@/server/storage/rules/rulebooks';

import { inStep, instructionsOf, readOf, rulesOf, settle } from './in-step';
import { standInsFor } from './stand-ins';
import type { CrossCheckRun, Outcome } from './types';

const STARTING = { step: '', error: null, running: true };

async function opened(run: CrossCheckRun) {
  const { owner, text } = await instructionsOf(
    run.job.process,
    run.instructions,
  );
  const set = await rulesOf(owner, text, run.fingerprint);
  return {
    owner: await ownerFor(owner, set),
    set,
    text,
    read: await readOf(run.job.process, run.readId),
    asking: { model: run.model, resolve: standInsFor(run.holder) },
  };
}

const context = (run: CrossCheckRun) => ({
  instructionsHash: run.instructions,
  readId: run.readId,
  fingerprint: run.fingerprint,
});

export function batches(run: CrossCheckRun): Promise<Outcome<string[][]>> {
  return inStep(run, context(run), STARTING, async () => {
    const { owner, set, read } = await opened(run);
    return crossCheckBatches(owner, set, read, run.readId);
  });
}

export function answer(
  run: CrossCheckRun,
  keys: string[],
  at: { index: number; of: number },
): Promise<Outcome<null>> {
  return inStep(run, context(run), STARTING, async (progress, note, record) => {
    const { owner, set, read, text, asking } = await opened(run);
    progress.step =
      at.of > 1
        ? `Cross-checking ${at.index + 1} of ${at.of} batches…`
        : 'Cross-checking…';
    void note();
    await answerCrossCheckBatch(owner, set, read, run.readId, text, keys, {
      ...asking,
      record,
    });
    return null;
  });
}

export function finish(
  run: CrossCheckRun,
  at: string,
): Promise<Outcome<string>> {
  return inStep(run, context(run), STARTING, async () => {
    const { owner, set, read } = await opened(run);
    const check = await finishCrossCheck(owner, set, read, run.readId, at);
    return `Cross-checked ${check.total} values.`;
  });
}

export function end(
  run: CrossCheckRun,
  { step, error }: { step: string | null; error: string | null },
): Promise<void> {
  return settle(run, STARTING, (progress) => {
    if (step) progress.step = step;
    progress.error = error;
  });
}
