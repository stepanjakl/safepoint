import 'server-only';

import { z } from 'zod';

import { calculate } from '@/lib/engine/calculate';
import { fingerprintOf, hashOf } from '@/lib/engine/fingerprint';
import type { KeptRead } from '@/lib/engine/records';
import type { DefinitionProcess, DefinitionSet } from '@/lib/engine/types';
import { draftingModelSchema } from '../model-schemas';
import { rulebookProcess } from '@/server/operations/kept-processes';
import {
  crossCheck,
  keepCrossCheck,
  keptCrossCheck,
} from '@/server/storage/reads/cross-checks';
import { attemptRecorder } from '@/server/storage/models/model-attempts';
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

async function worked(run: Run) {
  const calculation = calculate(run.owner, run.set, run.read);
  if (!run.pinned)
    await putRevision(owner, run.set, { reason: 'used', run: runOf(run.at) });
  return { calculation, current: fingerprintOf(run.current) };
}

export const calculateRouter = router({
  get: runProcedure(z.strictObject(runFields)).query(async ({ ctx, input }) => {
    if (ctx.stale) return staleReply(ctx.stale);
    const { calculation, current } = await worked(ctx);
    return {
      kind: 'calculation' as const,
      calculation,
      check: await keptCrossCheck(owner, input.readId, calculation.fingerprint),
      current,
    };
  }),

  crossCheck: runProcedure(
    z.strictObject({
      ...runFields,
      model: draftingModelSchema.optional(),
      runId: runIdSchema.optional(),
    }),
  )
    .use(limited('model'))
    .mutation(async ({ ctx, input }) => {
      if (ctx.stale) return staleReply(ctx.stale);
      const { calculation, current } = await worked(ctx);
      const record = attemptRecorder({
        process: ctx.owner.id,
        instructionsHash: hashOf(input.text),
        readId: input.readId,
        fingerprint: calculation.fingerprint,
      });
      const check = await crossCheck(
        ctx.owner,
        ctx.set,
        ctx.read,
        input.readId,
        input.text,
        {
          model: await modelForRun(
            ctx.process.summary.id,
            input.runId,
            input.model,
          ),
          record,
        },
      ).finally(record.settled);
      await keepCrossCheck(owner, check);
      return { kind: 'calculation' as const, calculation, check, current };
    }),
});
