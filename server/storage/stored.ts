import 'server-only';

import type { z } from 'zod';

import { StoredFileError } from './files';

export function parseStored<T>(
  body: unknown,
  schema: z.ZodType<T>,
  where: string,
): T {
  const parsed = schema.safeParse(body);
  if (!parsed.success)
    throw new StoredFileError(
      `${where} does not fit the stored shape: ${parsed.error.issues
        .slice(0, 3)
        .map((i) => `${i.path.join('.')}: ${i.message}`)
        .join('; ')}.`,
    );
  return parsed.data;
}
