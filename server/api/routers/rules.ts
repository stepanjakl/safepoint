import 'server-only';

import { z } from 'zod';

import { advise } from '@/lib/engine/advise';
import { debugDefinition, debugDraft } from '@/lib/engine/debug';
import {
  confirmProfile,
  profileOf,
  setColumnBlank,
  setColumnLabel,
  setColumnType,
} from '@/lib/engine/profile';
import { fitting, namesOf } from '@/lib/engine/records';
import { revisionChanges } from '@/lib/engine/revision-changes';
import { sentencesOf } from '@/lib/engine/shapes';
import {
  complete,
  CONFIRM_FIRST,
  type DataProfile,
  type DefinitionSet,
  type ProfileState,
} from '@/lib/engine/types';
import { workingOf } from '@/lib/engine/working';
import { draftingModelSchema } from '@/lib/models';
import { draftProgress, startDraft, startRewrite } from '@/server/jobs/draft';
import {
  accept,
  choose,
  confirmIntent,
  deny,
  rebaseSet,
  setAppliesTo,
} from '@/server/operations/decide';
import { rulebookProcess } from '@/server/operations/kept-processes';
import {
  keptRead as keptReadOf,
  READ_GONE,
} from '@/server/storage/reads/run-reads';
import { attemptRecorder } from '@/server/storage/models/model-attempts';
import {
  readIdSchema,
  rulebookIdSchema,
  runIdSchema,
} from '@/server/storage/ids';
import {
  listRevisions,
  loadProfile,
  loadRevision,
  loadSet,
  ownerFor,
  saveProfile,
  textOf,
  updateProfile,
  type RulebookAt,
} from '@/server/storage/rules/rulebooks';

import { modelForRun, rulebookAtFor } from '@/server/storage/runs/runs';

import { TRPCError } from '@trpc/server';

import { sharedRulesLocked } from '@/server/access/shared-rules';

import { failed, gatedProcedure, limited, router } from '../trpc';

const { definitions: owner, reads } = rulebookProcess().runs;
const keptRead = (id: string) => keptReadOf(reads, id);

const text = z.string().min(1).max(20_000);
const id = z.string().max(400);
const model = draftingModelSchema.optional();
const column = z.string().min(1).max(160);

const rulesProcedure = <Schema extends z.ZodType>(input: Schema) =>
  gatedProcedure.input(input).use(async ({ next }) => {
    const result = await next();
    if (!result.ok && result.error.code === 'INTERNAL_SERVER_ERROR')
      throw failed(result.error.cause ?? result.error);
    return result;
  });

async function profileState(readId: string | null): Promise<ProfileState> {
  const profile = await loadProfile(owner);
  if (profile)
    return {
      state: profile.confirmedAt ? 'confirmed' : 'review',
      profile,
    };
  const read = readId ? await keptRead(readId) : null;
  let proposed: DataProfile | null = null;
  try {
    if (read) {
      fitting(read, owner.subject.data);
      proposed = profileOf(read, owner.subject.data);
    }
  } catch {}
  return { state: 'none', proposed };
}

async function changeProfile(
  change: (profile: DataProfile) => DataProfile,
  actor: string | null,
) {
  const changed = await updateProfile(owner, change, { actor });
  if (!changed) throw new Error('No data profile is kept yet.');
  return changed;
}

async function historyOf(at: RulebookAt) {
  const text = textOf(at);
  const history = await listRevisions(owner, at);
  const revisions = await Promise.all(
    history.revisions.map(async (revision) => {
      const set = await loadRevision(owner, text, revision.id);
      const parent = revision.parent
        ? await loadRevision(owner, text, revision.parent)
        : null;
      return {
        ...revision,
        changes: set ? revisionChanges(parent, set) : null,
      };
    }),
  );
  return { ...history, revisions };
}

async function reply(
  at: RulebookAt,
  readId: string | null,
  set: DefinitionSet | null,
  drafting: Awaited<ReturnType<typeof draftProgress>>,
) {
  const profile = await profileState(readId);
  if (!set) return { kind: 'none' as const, drafting, profile };
  const read = set.readId ? await keptRead(set.readId) : null;
  const reading = await ownerFor(owner, set);
  return {
    kind: 'rules' as const,
    set,
    names: read ? namesOf(read, reading.subject.data) : {},
    working: read
      ? Object.fromEntries(
          set.definitions.map((d) => [d.id, workingOf(reading, set, read, d)]),
        )
      : {},
    sentences: read ? sentencesOf(reading.subject, set, read) : {},
    drafting,
    profile,
    history: await historyOf(at),
  };
}

async function replyWith(
  at: RulebookAt,
  readId: string | null,
  load: () => Promise<DefinitionSet | null>,
) {
  const drafting = await draftProgress(owner, at);
  return reply(at, readId, await load(), drafting);
}

const placeOf = (input: { text: string; runId?: string }) =>
  rulebookAtFor(owner.id, input.runId, input.text);

async function mayChange(
  ctx: { open?: boolean },
  input: { text: string; runId?: string },
) {
  if (!sharedRulesLocked(ctx.open ?? false)) return;
  if (typeof (await placeOf(input)) === 'string')
    throw new TRPCError({ code: 'FORBIDDEN', message: SHARED_RULES_LOCKED });
}
const SHARED_RULES_LOCKED =
  'In this public demo the shared rules are fixed, so a run can use them but not change them.';

const runId = runIdSchema.optional();

const readOf = async (readId: string) => {
  const read = await keptRead(readId);
  if (!read) throw new Error(READ_GONE);
  return read;
};

const NO_RULES = 'No rules are kept for these instructions.';

export const rulesRouter = router({
  get: rulesProcedure(
    z.strictObject({ text, runId, readId: readIdSchema.nullable().optional() }),
  ).query(async ({ input }) => {
    const at = await placeOf(input);
    return replyWith(at, input.readId ?? null, () => loadSet(owner, at));
  }),

  applied: rulesProcedure(
    z.strictObject({ text, rulebook: rulebookIdSchema.nullable() }),
  ).query(async ({ input }) => {
    if (!input.rulebook) return null;
    const revision = await loadRevision(owner, input.text, input.rulebook);
    return revision?.definitions.map(({ id, text }) => ({ id, text })) ?? null;
  }),

  profile: rulesProcedure(z.strictObject({ text, runId, readId: readIdSchema }))
    .use(async ({ ctx, input, next }) => {
      await mayChange(ctx, input as { text: string; runId?: string });
      return next();
    })
    .mutation(async ({ input }) => {
      const at = await placeOf(input);
      const read = await readOf(input.readId);
      fitting(read, owner.subject.data);
      await saveProfile(owner, profileOf(read, owner.subject.data));
      return replyWith(at, input.readId, () => loadSet(owner, at));
    }),

  profileColumn: rulesProcedure(
    z.strictObject({
      text,
      runId,
      column,
      label: z.string().min(1).max(120).optional(),
      type: z.enum(['whole_number', 'decimal', 'yes_no', 'text']).optional(),
      blank: z.enum(['skip', 'fail']).nullable().optional(),
    }),
  )
    .use(async ({ ctx, input, next }) => {
      await mayChange(ctx, input as { text: string; runId?: string });
      return next();
    })
    .mutation(async ({ ctx, input }) => {
      const at = await placeOf(input);
      const { column, label, type, blank } = input;
      await changeProfile((profile) => {
        let changed = profile;
        if (label !== undefined)
          changed = setColumnLabel(changed, column, label);
        if (type !== undefined)
          changed = setColumnType(changed, column, { kind: type });
        if (blank !== undefined)
          changed = setColumnBlank(changed, column, blank);
        return changed;
      }, ctx.actor);
      return replyWith(at, null, () => loadSet(owner, at));
    }),

  confirmProfile: rulesProcedure(z.strictObject({ text, runId }))
    .use(async ({ ctx, input, next }) => {
      await mayChange(ctx, input as { text: string; runId?: string });
      return next();
    })
    .mutation(async ({ ctx, input }) => {
      const at = await placeOf(input);
      const confirmed = await changeProfile(
        (kept) => (kept.confirmedAt ? kept : confirmProfile(kept)),
        ctx.actor,
      );
      const set = await loadSet(owner, at);
      if (set && !complete(set) && set.readId)
        await rebaseSet(owner, at, await readOf(set.readId), confirmed);
      return replyWith(at, null, () => loadSet(owner, at));
    }),

  draft: rulesProcedure(
    z.strictObject({
      text,
      version: z.string().max(20),
      readId: readIdSchema,
      model,
      runId,
    }),
  )
    .use(async ({ ctx, input, next }) => {
      await mayChange(ctx, input as { text: string; runId?: string });
      return next();
    })
    .use(limited('model'))
    .mutation(async ({ input }) => {
      const at = await placeOf(input);
      const profile = await loadProfile(owner);
      if (!profile?.confirmedAt) throw new Error(CONFIRM_FIRST);
      await startDraft(owner, at, input.version, await readOf(input.readId), {
        model: await modelForRun(owner.id, input.runId, input.model),
      });
      return replyWith(at, input.readId, () => loadSet(owner, at));
    }),

  intent: rulesProcedure(z.strictObject({ text, runId }))
    .use(async ({ ctx, input, next }) => {
      await mayChange(ctx, input as { text: string; runId?: string });
      return next();
    })
    .mutation(async ({ ctx, input }) => {
      const at = await placeOf(input);
      return replyWith(at, null, () =>
        confirmIntent(owner, at, keptRead, ctx.actor),
      );
    }),

  write: rulesProcedure(
    z.strictObject({
      text,
      readId: readIdSchema,
      id,
      model,
      runId,
    }),
  )
    .use(async ({ ctx, input, next }) => {
      await mayChange(ctx, input as { text: string; runId?: string });
      return next();
    })
    .use(limited('model'))
    .mutation(async ({ input }) => {
      const at = await placeOf(input);
      await startRewrite(owner, at, await readOf(input.readId), input.id, {
        model: await modelForRun(owner.id, input.runId, input.model),
      });
      return replyWith(at, input.readId, () => loadSet(owner, at));
    }),

  choose: rulesProcedure(
    z.strictObject({ text, runId, id, index: z.number().int().min(0).max(5) }),
  )
    .use(async ({ ctx, input, next }) => {
      await mayChange(ctx, input as { text: string; runId?: string });
      return next();
    })
    .mutation(async ({ ctx, input }) => {
      const at = await placeOf(input);
      return replyWith(at, null, () =>
        choose(owner, at, input.id, input.index, ctx.actor),
      );
    }),

  appliesTo: rulesProcedure(
    z.strictObject({ text, runId, id, value: z.enum(['every', 'some']) }),
  )
    .use(async ({ ctx, input, next }) => {
      await mayChange(ctx, input as { text: string; runId?: string });
      return next();
    })
    .mutation(async ({ ctx, input }) => {
      const at = await placeOf(input);
      return replyWith(at, null, () =>
        setAppliesTo(owner, at, input.id, input.value, keptRead, ctx.actor),
      );
    }),

  advise: rulesProcedure(z.strictObject({ text, id, runId }))
    .use(limited('model'))
    .mutation(async ({ input }) => {
      const at = await placeOf(input);
      const set = await loadSet(owner, at);
      if (!set) throw new Error(NO_RULES);
      const read = set.readId ? await keptRead(set.readId) : null;
      if (!read) throw new Error(READ_GONE);
      const record = attemptRecorder({
        process: owner.id,
        instructionsHash: set.hash,
        readId: read.id,
        ...(input.runId ? { runId: input.runId } : {}),
      });
      return {
        kind: 'advice' as const,
        advice: await advise(
          await ownerFor(owner, set),
          input.text,
          set,
          read,
          input.id,
          { model: await modelForRun(owner.id, input.runId), record },
        ).finally(record.settled),
      };
    }),

  debug: rulesProcedure(
    z.strictObject({
      text,
      runId,
      readId: readIdSchema.nullable(),
      id,
      inputs: z.record(z.string().max(400), z.number().int().min(0)),
    }),
  ).query(async ({ input }) => {
    const at = await placeOf(input);
    const set = await loadSet(owner, at);
    if (!set) throw new Error(NO_RULES);
    const readId = input.readId ?? set.readId;
    const read = readId ? await keptRead(readId) : null;
    if (!read) throw new Error(READ_GONE);
    const debug = debugDefinition(
      await ownerFor(owner, set),
      input.text,
      set,
      read,
      input.id,
      input.inputs,
    );
    if (!debug) throw new Error('No such definition.');
    return { kind: 'debug' as const, debug };
  }),

  debugDraft: rulesProcedure(
    z.strictObject({ text, runId, readId: readIdSchema.nullable() }),
  ).query(async ({ input }) => {
    const at = await placeOf(input);
    const set = await loadSet(owner, at);
    if (!set) throw new Error(NO_RULES);
    return {
      kind: 'debugDraft' as const,
      debug: debugDraft(
        await ownerFor(owner, set),
        input.text,
        set,
        await keptRead(input.readId ?? set.readId ?? ''),
      ),
    };
  }),

  decide: rulesProcedure(
    z.strictObject({
      text,
      runId,
      id,
      decision: z.enum(['accept', 'deny']),
      note: z.string().max(500).optional(),
    }),
  )
    .use(async ({ ctx, input, next }) => {
      await mayChange(ctx, input as { text: string; runId?: string });
      return next();
    })
    .mutation(async ({ ctx, input }) => {
      const at = await placeOf(input);
      return replyWith(at, null, () =>
        input.decision === 'accept'
          ? accept(owner, at, input.id, keptRead, ctx.actor)
          : deny(owner, at, input.id, input.note, ctx.actor),
      );
    }),
});
