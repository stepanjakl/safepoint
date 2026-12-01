import 'server-only';

import { TRPCError } from '@trpc/server';
import { z } from 'zod';

import { fingerprintOf } from '@/lib/engine/fingerprint';
import type { Stale } from '@/lib/engine/fits';
import {
  evaluationSchema,
  processOfEvaluation,
  runProcess,
  runProcessIdSchema,
  type RunProcess,
} from '@/server/operations/kept-processes';
import { rulebookFor } from '@/server/operations/run-rulebook';
import { runKeyOfKept } from '@/server/operations/record-decisions';
import { keptRead, READ_GONE } from '@/server/storage/reads/run-reads';
import {
  readIdSchema,
  rulebookIdSchema,
  runIdSchema,
} from '@/server/storage/ids';
import { versionByHash } from '@/server/storage/rules/instructions';
import { Refused } from '@/server/storage/refused';
import {
  RUN_DISCARDED,
  rulebookAtFor,
  runOrRefuse,
  type KeptRun,
} from '@/server/storage/runs/runs';

import { failed, gatedProcedure } from './trpc';

export const runFields = {
  text: z.string().min(1).max(20_000),
  readId: readIdSchema,
  rulebook: rulebookIdSchema.optional(),
  runId: runIdSchema.optional(),
};

export const keptRunFields = {
  process: runProcessIdSchema,
  runId: runIdSchema,
};

type RunInput = {
  text: string;
  readId: string;
  rulebook?: string | undefined;
  runId?: string | undefined;
  evaluation?: z.infer<typeof evaluationSchema> | undefined;
};
type KeptRunInput = { process: string; runId: string };

export const staleReply = (stale: Stale) => ({
  kind: 'stale' as const,
  ...stale,
});

async function opened(
  { text, readId, rulebook, runId }: RunInput,
  process: RunProcess,
) {
  const read = await keptRead(process.runs.reads, readId);
  if (!read) throw new TRPCError({ code: 'NOT_FOUND', message: READ_GONE });
  const at = await rulebookAtFor(process.summary.id, runId, text);
  return {
    process,
    read,
    text,
    at,
    ...(await rulebookFor(process, at, rulebook, read)),
  };
}

async function fieldsOf(
  { process, runId }: KeptRunInput,
  { discarded }: { discarded: 'refuse' | 'allow' },
): Promise<{ run: KeptRun; fields: RunInput }> {
  const kept = runProcess(process);
  const run = await runOrRefuse(process, runId);
  if (run.discardedAt && discarded === 'refuse')
    throw new Refused(RUN_DISCARDED);
  const version = await versionByHash(kept, run.instructions.hash);
  if (!version) throw new Error('This run’s instructions are not kept.');
  if (!run.readId) throw new Refused('This run has not read its data yet.');
  const { evaluation } = kept.runs;
  if (evaluation === 'rules' && !run.rulebook)
    throw new Refused('This run has not calculated on a rulebook yet.');
  return {
    run,
    fields: {
      text: version.text,
      readId: run.readId,
      rulebook: run.rulebook ?? undefined,
      runId: run.id,
      evaluation,
    },
  };
}

const opening = (error: unknown) =>
  error instanceof TRPCError || error instanceof Refused
    ? error
    : failed(error);

export const runProcedure = <Schema extends z.ZodType<RunInput>>(
  input: Schema,
) =>
  gatedProcedure.input(input).use(async ({ input, next }) => {
    let run;
    try {
      const named = input as RunInput;
      run = await opened(
        named,
        processOfEvaluation(named.evaluation ?? 'rules'),
      );
    } catch (error) {
      throw opening(error);
    }
    const result = await next({ ctx: run });
    if (!result.ok && result.error.code === 'INTERNAL_SERVER_ERROR')
      throw failed(result.error.cause ?? result.error);
    return result;
  });

export const keptRunProcedure = <Schema extends z.ZodType<KeptRunInput>>(
  input: Schema,
  { discarded = 'refuse' }: { discarded?: 'refuse' | 'allow' } = {},
) =>
  gatedProcedure.input(input).use(async ({ input, next }) => {
    let run;
    try {
      const given = input as KeptRunInput;
      const { run: kept, fields } = await fieldsOf(given, { discarded });
      const open = await opened(fields, runProcess(given.process));
      const key = await runKeyOfKept(runProcess(given.process), kept);
      if (key?.fingerprint !== fingerprintOf(open.set))
        throw new Refused(
          'The rulebook this run calculated on is not kept any more. Calculate again on the current rules.',
        );
      run = { ...open, kept };
    } catch (error) {
      throw opening(error);
    }
    const result = await next({ ctx: run });
    if (!result.ok && result.error.code === 'INTERNAL_SERVER_ERROR')
      throw failed(result.error.cause ?? result.error);
    return result;
  });
