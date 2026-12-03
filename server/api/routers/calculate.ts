import 'server-only';

import { z } from 'zod';

import { calculate } from '@/lib/engine/calculate';
import { fingerprintOf } from '@/lib/engine/fingerprint';
import type { KeptRead } from '@/lib/engine/records';
import type { DefinitionProcess, DefinitionSet } from '@/lib/engine/types';
import { draftingModelSchema } from '../model-schemas';
import { crossCheckProgress, startCrossCheck } from '@/server/jobs/cross-check';
import { rulebookProcess } from '@/server/operations/kept-processes';
import { keptCrossCheck } from '@/server/storage/reads/cross-checks';
import {
  putRevision,
  runOf,
  type RulebookAt,
} from '@/server/storage/rules/rulebooks';

import { runFields, runProcedure, staleReply } from '../run-procedure';
import { runIdSchema } from '@/server/storage/ids';
import { modelForRun } from '@/server/storage/runs/runs';
import { limited, router } from '../trpc';

const { definitions: owner } = rulebookProcess().runs;

type Run = {
  owner: DefinitionProcess;
  set: DefinitionSet;
  current: DefinitionSet;
  pinned: boolean;
  read: KeptRead;
  at: RulebookAt;
};

async function worked(run: Run, readId: string) {
  const calculation = calculate(run.owner, run.set, run.read);
  if (!run.pinned)
    await putRevision(owner, run.set, { reason: 'used', run: runOf(run.at) });
  const [check, progress] = await Promise.all([
    keptCrossCheck(owner, readId, calculation.fingerprint),
    crossCheckProgress(owner, readId, calculation.fingerprint),
  ]);
  return {
    kind: 'calculation' as const,
    calculation,
    check,
    progress,
    current: fingerprintOf(run.current),
  };
}

export const calculateRouter = router({
  get: runProcedure(z.strictObject(runFields)).query(async ({ ctx, input }) =>
    ctx.stale ? staleReply(ctx.stale) : await worked(ctx, input.readId),
  ),

  crossCheck: runProcedure(
    z.strictObject({
      ...runFields,
      model: draftingModelSchema.optional(),
      runId: runIdSchema.optional(),
    }),
  )
    .use(limited('model'))
    .mutation(async ({ ctx, input }) => {
      if (ctx.stale) {
        await ctx.refundUsage();
        return staleReply(ctx.stale);
      }
      const before = await worked(ctx, input.readId);
      const progress = await startCrossCheck(
        ctx.owner,
        ctx.set,
        input.readId,
        input.text,
        {
          model: await modelForRun(
            ctx.process.summary.id,
            input.runId,
            input.model,
          ),
          notStarted: ctx.refundUsage,
        },
      );
      return { ...before, progress };
    }),
});
