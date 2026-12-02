import 'server-only';

import { z } from 'zod';

import { availableModels } from '@/lib/engine/model-provider';
import { availableModelPlan } from '@/lib/models';
import { modelPlanSchema } from '../model-schemas';
import {
  runProcess,
  runProcessIdSchema,
} from '@/server/operations/kept-processes';
import {
  runActivities,
  type RunActivity,
} from '@/server/operations/run-activity';
import { readIdSchema, rulebookIdSchema } from '@/server/storage/ids';
import { Refused } from '@/server/storage/refused';
import { versionByHash } from '@/server/storage/rules/instructions';
import {
  discardRun,
  type KeptRun,
  listRuns,
  PROGRESS_STATUSES,
  recordProgress,
  runOrRefuse,
  startRun,
} from '@/server/storage/runs/runs';

import { keptRunFields } from '../run-procedure';
import { gatedProcedure, limited, router } from '../trpc';

const HASH = /^[0-9a-f]{12}$/;

export const runsRouter = router({
  start: gatedProcedure
    .input(
      z.strictObject({
        process: runProcessIdSchema,
        instructions: z.string().regex(HASH),
        trigger: z.enum(['manual', 'rerun']).default('manual'),
        additionalInstructions: z.string().max(20_000).nullable().default(null),
        modelPlan: modelPlanSchema.optional(),
        ownRulebook: z.boolean().default(false),
      }),
    )
    .use(limited('runs'))
    .mutation(({ ctx, input }) => {
      if (
        input.modelPlan &&
        !availableModelPlan(input.modelPlan, availableModels())
      )
        throw new Refused(
          'This model is unavailable. Choose another model for this run.',
          'BAD_REQUEST',
        );
      if (ctx.open && (input.additionalInstructions?.length ?? 0) > 2000)
        throw new Refused(
          'In this public demo a note can be up to 2,000 characters.',
          'BAD_REQUEST',
        );
      if (input.ownRulebook && process.env.NODE_ENV !== 'development')
        throw new Refused(
          'A run keeps rules of its own in development only.',
          'BAD_REQUEST',
        );
      return startRun(runProcess(input.process), {
        instructions: input.instructions,
        trigger: input.trigger,
        additionalInstructions: input.additionalInstructions?.trim() || null,
        modelPlan: input.modelPlan,
        ownRulebook: input.ownRulebook,
        actor: ctx.actor,
      });
    }),

  list: gatedProcedure
    .input(
      z.strictObject({
        process: runProcessIdSchema,
        discarded: z.boolean().default(false),
      }),
    )
    .query(async ({ input }) => {
      const runs = await listRuns(input.process, {
        discarded: input.discarded,
      });
      const activities = await runActivities(runProcess(input.process), runs);
      return runs.map((run): KeptRun & { activity?: RunActivity } => {
        const activity = activities.get(run.id);
        return activity ? { ...run, activity } : run;
      });
    }),

  get: gatedProcedure
    .input(z.strictObject(keptRunFields))
    .query(async ({ input }) => {
      const run = await runOrRefuse(input.process, input.runId);
      const version = await versionByHash(
        runProcess(input.process),
        run.instructions.hash,
      );
      return {
        ...run,
        instructions: { ...run.instructions, text: version!.text },
      };
    }),

  record: gatedProcedure
    .input(
      z
        .strictObject({
          ...keptRunFields,
          readId: readIdSchema.optional(),
          rulebook: rulebookIdSchema.nullable().optional(),
          stage: z.string().max(40).optional(),
          status: z.enum(PROGRESS_STATUSES).optional(),
        })
        .refine(
          (input) =>
            input.readId !== undefined ||
            input.rulebook !== undefined ||
            input.stage !== undefined ||
            input.status !== undefined,
          { message: 'Nothing to record.' },
        ),
    )
    .mutation(({ input: { process, runId, ...progress } }) =>
      recordProgress(runProcess(process), runId, progress),
    ),

  discard: gatedProcedure
    .input(z.strictObject(keptRunFields))
    .mutation(async ({ ctx, input }) => {
      if (ctx.open) {
        const run = await runOrRefuse(input.process, input.runId);
        if (run.startedBy !== ctx.actor)
          throw new Refused(
            'Only whoever started this run can discard it.',
            'BAD_REQUEST',
          );
      }
      return discardRun(input.process, input.runId);
    }),
});
