import 'server-only';

import { TRPCError } from '@trpc/server';
import { z } from 'zod';

import { blockFor, prepareWrite, writesOf } from '@/lib/engine/apply';
import type { DecisionMade, Prepared } from '@/lib/engine/apply';
import { modelPlanShortLabel } from '@/lib/models';
import { fingerprintOf } from '@/lib/engine/fingerprint';
import { namesOf, type KeptRead } from '@/lib/engine/records';
import type {
  Application,
  DefinitionProcess,
  DefinitionSet,
  Proposal,
} from '@/lib/engine/types';
import type { RunProcess } from '@/server/operations/kept-processes';
import { EARLIER_PROPOSAL } from '@/server/operations/record-decisions';
import {
  applyDecisions,
  keptApplication,
  undoApplication,
} from '@/server/storage/writes/applications';
import { liveSheetOf, whyNotWritable } from '@/server/storage/reads/run-reads';
import {
  currentDecisions,
  decidedOnEarlier,
  type KeptDecision,
} from '@/server/storage/runs/decisions';
import { currentProposalOf, runKeyOf } from '@/server/storage/reads/proposals';
import type { KeptRun } from '@/server/storage/runs/runs';

import { keptRunFields, keptRunProcedure, staleReply } from '../run-procedure';
import { limited, router } from '../trpc';

const acknowledged = {
  acknowledged: z.array(z.string().max(200)).max(1000),
};

type Run = {
  process: RunProcess;
  owner: DefinitionProcess;
  set: DefinitionSet;
  read: KeptRead;
  published: string;
  text: string;
  kept: KeptRun;
};

const NO_PROPOSAL = 'This run has no proposal kept.';

type Shared = {
  tab: string | undefined;
  names: Record<string, string>;
  application: Application | null;
};

const previewOf = (
  shared: Shared,
  notWritable: string | null,
  prepared: Pick<
    Prepared,
    'tabExists' | 'changes' | 'problems' | 'newlyFailing'
  >,
) => ({
  kind: 'preview' as const,
  ...shared,
  notWritable,
  tabExists: prepared.tabExists,
  changes: prepared.changes,
  problems: prepared.problems,
  newlyFailing: prepared.newlyFailing,
});

type Decided = {
  proposal: Proposal;
  decisions: Record<string, DecisionMade>;
  through: Parameters<typeof applyDecisions>[8];
};

async function decidedOf({ owner, set, read, kept }: Run): Promise<Decided> {
  const current = await currentProposalOf(
    runKeyOf(owner, read.id, fingerprintOf(set)),
  );
  if (!current) throw new Error(NO_PROPOSAL);
  const on = {
    process: kept.process,
    runId: kept.id,
    proposalId: current.id,
  };
  const decisions = madeOf(await currentDecisions(on));
  if (!Object.keys(decisions).length && (await decidedOnEarlier(on)))
    throw new Error(EARLIER_PROPOSAL);
  const seen = JSON.stringify(decisions);
  return {
    proposal: current.proposal,
    decisions,
    through: {
      runId: kept.id,
      unchanged: async (db) =>
        JSON.stringify(madeOf(await currentDecisions(on, db))) === seen,
    },
  };
}

const madeOf = (decisions: Record<string, KeptDecision>) =>
  Object.fromEntries(
    Object.entries(decisions).map(([key, { kind, values, at }]) => [
      key,
      { kind, ...(values ? { values } : {}), at } satisfies DecisionMade,
    ]),
  );

async function opened({ process, owner, set, read, published, text }: Run) {
  const fingerprint = fingerprintOf(set);
  const cannotReach = whyNotWritable(read);
  const notWritable =
    text === published
      ? cannotReach
      : 'This run answers to an earlier version of the instructions. Start a new run to write to the sheet.';
  const application = await keptApplication(
    owner,
    read.id,
    fingerprint,
    cannotReach ? undefined : liveSheetOf(process.runs.reads),
  );
  const shared: Shared = {
    tab: owner.subject.data.output?.tab,
    names: namesOf(read, owner.subject.data),
    application,
  };
  return { fingerprint, notWritable, shared };
}

function headersOf({
  owner,
  kept,
}: {
  owner: DefinitionProcess;
  kept: KeptRun;
}): Record<string, string> {
  if (!kept.ownRulebook) return {};
  const models = kept.modelPlan
    ? modelPlanShortLabel(kept.modelPlan)
    : 'default models';
  const run = kept.id.replace(/^run-/, '').slice(0, 6);
  return Object.fromEntries(
    owner.subject.proposal.map((field) => [
      field.id,
      `${field.id} · ${models} · ${run}`,
    ]),
  );
}

export const applyRouter = router({
  preview: keptRunProcedure(z.strictObject(keptRunFields))
    .use(limited('reads'))
    .mutation(async ({ ctx }) => {
      if (ctx.stale) return staleReply(ctx.stale);
      const { proposal, decisions } = await decidedOf(ctx);
      const { notWritable, shared } = await opened(ctx);
      if (notWritable)
        return previewOf(shared, notWritable, {
          tabExists: false,
          changes: blockFor(
            [],
            ctx.owner,
            writesOf(proposal, decisions),
            headersOf(ctx),
          ).changes,
          problems: [],
          newlyFailing: [],
        });
      return previewOf(
        shared,
        null,
        await prepareWrite(
          ctx.owner,
          ctx.set,
          ctx.read,
          proposal,
          decisions,
          liveSheetOf(ctx.process.runs.reads),
          headersOf(ctx),
        ),
      );
    }),

  write: keptRunProcedure(z.strictObject({ ...keptRunFields, ...acknowledged }))
    .use(limited('writes'))
    .mutation(async ({ ctx, input }) => {
      if (ctx.stale) return staleReply(ctx.stale);
      const { proposal, decisions, through } = await decidedOf(ctx);
      const { fingerprint, notWritable, shared } = await opened(ctx);
      if (notWritable) throw new Error(notWritable);
      const outcome = await applyDecisions(
        ctx.owner,
        ctx.set,
        ctx.read,
        fingerprint,
        proposal,
        decisions,
        input.acknowledged,
        liveSheetOf(ctx.process.runs.reads),
        through,
        headersOf(ctx),
      );
      return outcome.kind === 'written'
        ? { kind: 'applied' as const, application: outcome.application }
        : previewOf(shared, null, outcome.prepared);
    }),

  undo: keptRunProcedure(z.strictObject(keptRunFields), {
    discarded: 'allow',
  })
    .use(limited('writes'))
    .mutation(async ({ ctx }) => {
      if (ctx.stale) return staleReply(ctx.stale);
      const cannotReach = whyNotWritable(ctx.read);
      if (cannotReach) throw new Error(cannotReach);
      const outcome = await undoApplication(
        ctx.owner,
        ctx.read.id,
        fingerprintOf(ctx.set),
        liveSheetOf(ctx.process.runs.reads),
      );
      if (outcome.kind !== 'undone')
        throw new TRPCError({ code: 'CONFLICT', message: outcome.problem });
      return { kind: 'applied' as const, application: outcome.application };
    }),
});
