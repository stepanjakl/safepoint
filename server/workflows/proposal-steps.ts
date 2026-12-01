import 'server-only';

import type { Outcome, ProposalRun } from './types';

export async function batchesStep(
  run: ProposalRun,
): Promise<Outcome<string[][]>> {
  'use step';
  return (await import('./proposal-work')).batches(run);
}

export async function batchStep(
  run: ProposalRun,
  keys: string[],
  at: { index: number; of: number },
): Promise<Outcome<null>> {
  'use step';
  return (await import('./proposal-work')).answer(run, keys, at);
}

export async function finishStep(
  run: ProposalRun,
  at: string,
): Promise<Outcome<string>> {
  'use step';
  return (await import('./proposal-work')).finish(run, at);
}

export async function settleProposal(
  run: ProposalRun,
  end: { step: string | null; error: string | null },
): Promise<void> {
  'use step';
  await (await import('./proposal-work')).end(run, end);
}
