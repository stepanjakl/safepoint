import 'server-only';

import { TRPCError } from '@trpc/server';
import { z } from 'zod';

import { recordsOf, type KeptRead } from '@/lib/engine/records';
import { missingSheetEnv } from '@/lib/sheets/composio';
import { rulebookProcess } from '@/server/operations/kept-processes';
import { runIdSchema } from '@/server/storage/ids';
import {
  captureRead,
  keptRead,
  READ_GONE,
  readAndKeep,
} from '@/server/storage/reads/run-reads';

import { gatedProcedure, limited, router } from '../trpc';

const { definitions, reads } = rulebookProcess().runs;

const said = (error: unknown, otherwise: string) =>
  error instanceof Error ? error.message : otherwise;

function requireSheetEnv() {
  const missing = missingSheetEnv();
  if (missing.length)
    throw new TRPCError({
      code: 'SERVICE_UNAVAILABLE',
      message: `Missing ${missing.join(', ')}.`,
    });
}

async function keptOrRefuse(id: string) {
  let kept;
  try {
    kept = await keptRead(reads, id);
  } catch (error) {
    throw new TRPCError({
      code: 'INTERNAL_SERVER_ERROR',
      message: said(error, 'The read cannot be read.'),
      cause: error,
    });
  }
  if (!kept) throw new TRPCError({ code: 'NOT_FOUND', message: READ_GONE });
  return kept;
}

const summaryOf = (kept: KeptRead) => ({
  id: kept.id,
  readAt: kept.readAt,
  source: kept.source,
  spreadsheet: kept.spreadsheet,
  tabs: kept.tabs.map((t) => ({ name: t.name, rows: t.values.length })),
  problems: recordsOf(kept, definitions.subject.data).problems,
});

export const readRouter = router({
  get: gatedProcedure
    .input(z.strictObject({ id: z.string().max(80) }))
    .query(({ input }) => keptOrRefuse(input.id)),

  summary: gatedProcedure
    .input(z.strictObject({ id: z.string().max(80) }))
    .query(async ({ input }) => summaryOf(await keptOrRefuse(input.id))),

  keep: gatedProcedure
    .input(
      z.strictObject({
        source: z.enum(['captured', 'live']),
        runId: runIdSchema.optional(),
      }),
    )
    .use(
      limited(
        'reads',
        (input) => (input as { source?: string }).source === 'live',
      ),
    )
    .mutation(async ({ input }) => {
      if (input.source === 'live') requireSheetEnv();
      try {
        return summaryOf(await readAndKeep(reads, input.source, input.runId));
      } catch (error) {
        throw new TRPCError({
          code: 'BAD_GATEWAY',
          message: said(error, 'The read failed.'),
          cause: error,
        });
      }
    }),

  capture: gatedProcedure.mutation(async ({ ctx }) => {
    if (!ctx.local)
      throw new TRPCError({ code: 'NOT_FOUND', message: 'Not found.' });
    requireSheetEnv();
    try {
      return await captureRead(reads);
    } catch (error) {
      throw new TRPCError({
        code: 'BAD_GATEWAY',
        message: said(error, 'The read failed.'),
        cause: error,
      });
    }
  }),
});
