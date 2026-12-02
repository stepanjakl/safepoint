import 'server-only';

import { z } from 'zod';

import { DRAFTING_MODELS, MODEL_PLANS } from '@/lib/models';

export const draftingModelSchema = z.enum(DRAFTING_MODELS);
export const modelPlanSchema = z.enum(MODEL_PLANS);
