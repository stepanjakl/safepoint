import 'server-only';

import {
  batchesStep,
  batchStep,
  finishStep,
  settleProposal,
} from './proposal-steps';
import type { ProposalRun } from './types';
import { said } from './said';

export async function proposalWorkflow(run: ProposalRun) {
  'use workflow';
  try {
    const batches = await batchesStep(run);
    if ('stopped' in batches)
      return await settleProposal(run, { step: null, error: batches.stopped });
    for (const [index, keys] of batches.done.entries()) {
      const answered = await batchStep(run, keys, {
        index,
        of: batches.done.length,
      });
      if ('stopped' in answered)
        return await settleProposal(run, {
          step: null,
          error: answered.stopped,
        });
    }
    const finished = await finishStep(run, new Date().toISOString());
    await settleProposal(
      run,
      'stopped' in finished
        ? { step: null, error: finished.stopped }
        : { step: finished.done, error: null },
    );
  } catch (error) {
    await settleProposal(run, { step: null, error: said(error) });
  }
}
