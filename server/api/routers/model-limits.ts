import 'server-only';

import { z } from 'zod';

import { limitsOf, limitsReady } from '@/lib/engine/limits';
import { availableModels } from '@/lib/engine/model-provider';
import { DRAFTING_MODELS } from '@/lib/models';
import { draftingModelSchema } from '../model-schemas';

import { gatedProcedure, router } from '../trpc';

export const modelLimitsRouter = router({
  available: gatedProcedure.query(availableModels),
  get: gatedProcedure
    .input(z.strictObject({ model: draftingModelSchema }))
    .query(async ({ input }) => {
      await limitsReady();
      return limitsOf(input.model, DRAFTING_MODELS);
    }),
});
