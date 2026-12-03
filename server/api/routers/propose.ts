import 'server-only';

import { z } from 'zod';

import { calculate } from '@/lib/engine/calculate';
import { fingerprintOf } from '@/lib/engine/fingerprint';
import { checkProposal } from '@/lib/engine/propose';
import { namesOf, type KeptRead } from '@/lib/engine/records';
import type { DefinitionProcess, DefinitionSet } from '@/lib/engine/types';
import { draftingModelSchema } from '../model-schemas';
import { figuresSchema } from '../input-schemas';
import { proposalProgress, startProposal } from '@/server/jobs/proposal';
import { evaluationSchema } from '@/server/operations/kept-processes';
import { keptProposal } from '@/server/storage/reads/proposals';

import { runFields, runProcedure, staleReply } from '../run-procedure';
import { runIdSchema } from '@/server/storage/ids';
import { modelForRun } from '@/server/storage/runs/runs';
import { limited, router } from '../trpc';

const run = { ...runFields, evaluation: evaluationSchema };

type Run = { owner: DefinitionProcess; set: DefinitionSet; read: KeptRead };

async function proposalOf({ owner, set, read }: Run, readId: string) {
  const fingerprint = fingerprintOf(set);
  const calculation = calculate(owner, set, read);
  const progress = await proposalProgress(owner, readId, fingerprint);
  return {
    kind: 'proposal' as const,
    fingerprint,
    names: namesOf(read, owner.subject.data),
    calculated: {
      calculations: calculation.calculations.map(({ id, name }) => ({
        id,
        name,
      })),
      rows: Object.fromEntries(
        calculation.rows.map((row) => [
          row.key,
          Object.fromEntries(
            Object.entries(row.values).map(([id, cell]) => [id, cell.value]),
          ),
        ]),
      ),
    },
    proposal: await keptProposal(owner, readId, fingerprint),
    progress,
  };
}

export const proposeRouter = router({
  get: runProcedure(z.strictObject(run)).query(async ({ ctx, input }) =>
    ctx.stale ? staleReply(ctx.stale) : await proposalOf(ctx, input.readId),
  ),

  start: runProcedure(
    z.strictObject({
      ...run,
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
      await startProposal(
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
          notStarted: ctx.refundUsage,
        },
      );
      return await proposalOf(ctx, input.readId);
    }),

  check: runProcedure(
    z.strictObject({
      ...run,
      key: z.string().max(80),
      values: figuresSchema(z.string().max(80), z.number().int()),
    }),
  ).query(({ ctx, input }) =>
    ctx.stale
      ? staleReply(ctx.stale)
      : {
          kind: 'check' as const,
          ...checkProposal(
            ctx.owner,
            ctx.set,
            ctx.read,
            input.key,
            input.values,
          ),
        },
  ),
});
