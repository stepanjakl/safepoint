import 'server-only';

import {
  crossCheckBatchesStep,
  crossCheckBatchStep,
  finishCrossCheckStep,
  settleCrossCheck,
} from './cross-check-steps';
import type { CrossCheckRun } from './types';
import { said } from './said';

export async function crossCheckWorkflow(run: CrossCheckRun) {
  'use workflow';
  try {
    const batches = await crossCheckBatchesStep(run);
    if ('stopped' in batches)
      return await settleCrossCheck(run, {
        step: null,
        error: batches.stopped,
      });
    for (const [index, keys] of batches.done.entries()) {
      const answered = await crossCheckBatchStep(run, keys, {
        index,
        of: batches.done.length,
      });
      if ('stopped' in answered)
        return await settleCrossCheck(run, {
          step: null,
          error: answered.stopped,
        });
    }
    const finished = await finishCrossCheckStep(run, new Date().toISOString());
    await settleCrossCheck(
      run,
      'stopped' in finished
        ? { step: null, error: finished.stopped }
        : { step: finished.done, error: null },
    );
  } catch (error) {
    await settleCrossCheck(run, { step: null, error: said(error) });
  }
}
