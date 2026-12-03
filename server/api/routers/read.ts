import 'server-only';

import { TRPCError } from '@trpc/server';
import { z } from 'zod';

import { recordsOf, type KeptRead } from '@/lib/engine/records';
import { missingSheetEnv } from '@/lib/sheets/composio';
import {
  keptProcesses,
  rulebookProcess,
} from '@/server/operations/kept-processes';
import { runIdSchema } from '@/server/storage/ids';
import {
  captureRead,
  keptRead,
  READ_GONE,
  readAndKeep,
} from '@/server/storage/reads/run-reads';
import { keptRun } from '@/server/storage/runs/runs';

import { failed, gatedProcedure, limited, router } from '../trpc';

const { definitions, reads } = rulebookProcess().runs;

function requireSheetEnv() {
  const missing = missingSheetEnv();
  if (missing.length)
    throw new TRPCError({
      code: 'SERVICE_UNAVAILABLE',
      message: `Missing ${missing.join(', ')}.`,
    });
}

async function refuseUnknownRun(runId: string | undefined) {
  if (runId === undefined) return;
  const found = await Promise.all(
    keptProcesses().map(({ summary }) => keptRun(summary.id, runId)),
  );
  if (!found.some(Boolean))
    throw new TRPCError({
      code: 'NOT_FOUND',
      message: 'This run is not kept on the server.',
    });
}

async function keptOrRefuse(id: string) {
  let kept;
  try {
    kept = await keptRead(reads, id);
  } catch (error) {
    throw failed(error, 'The read cannot be read.', 'INTERNAL_SERVER_ERROR');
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
      await refuseUnknownRun(input.runId);
      try {
        return summaryOf(await readAndKeep(reads, input.source, input.runId));
      } catch (error) {
        throw failed(error, 'The read failed.');
      }
    }),

  capture: gatedProcedure.mutation(async ({ ctx }) => {
    if (!ctx.local)
      throw new TRPCError({ code: 'NOT_FOUND', message: 'Not found.' });
    requireSheetEnv();
    try {
      return await captureRead(reads);
    } catch (error) {
      throw failed(error, 'The read failed.');
    }
  }),
});
