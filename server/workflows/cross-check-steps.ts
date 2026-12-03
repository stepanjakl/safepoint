import 'server-only';

import type { CrossCheckRun, Outcome } from './types';

export async function crossCheckBatchesStep(
  run: CrossCheckRun,
): Promise<Outcome<string[][]>> {
  'use step';
  return (await import('./cross-check-work')).batches(run);
}

export async function crossCheckBatchStep(
  run: CrossCheckRun,
  keys: string[],
  at: { index: number; of: number },
): Promise<Outcome<null>> {
  'use step';
  return (await import('./cross-check-work')).answer(run, keys, at);
}

export async function finishCrossCheckStep(
  run: CrossCheckRun,
  at: string,
): Promise<Outcome<string>> {
  'use step';
  return (await import('./cross-check-work')).finish(run, at);
}

export async function settleCrossCheck(
  run: CrossCheckRun,
  end: { step: string | null; error: string | null },
): Promise<void> {
  'use step';
  await (await import('./cross-check-work')).end(run, end);
}
