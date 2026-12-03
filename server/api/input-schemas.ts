import 'server-only';

import { z } from 'zod';

const MAX_FIGURES = 100;

export const figuresSchema = <Value extends z.ZodType<number>>(
  key: z.ZodString,
  value: Value,
) =>
  z
    .record(key, value)
    .refine((figures) => Object.keys(figures).length <= MAX_FIGURES, {
      message: `At most ${MAX_FIGURES} values.`,
    });
