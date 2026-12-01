import { z } from 'zod';

import type { DefinitionSubject } from './subject';

import { shapeSchema } from './shape-schema';

export const resultSchema = z.enum(['check', 'number']);
const consequenceSchema = z.enum(['block', 'decide']);
const appliesToSchema = z.enum(['every', 'some']);

const constantSchema = z.object({
  id: z.string(),
  value: z.number(),
  quote: z.string(),
});
const groupSchema = z.object({
  id: z.string(),
  keys: z.array(z.string()),
  quote: z.string(),
});

const exampleSchema = z.object({
  key: z.string(),
  inputs: z.record(z.string(), z.number()),
  expect: z.union([z.boolean(), z.number()]),
  why: z.string(),
  actual: z.union([z.boolean(), z.number()]).nullable(),
  error: z.string().nullable(),
  agrees: z.boolean(),
});

const writtenVersionSchema = z.object({
  shape: shapeSchema.nullable().optional(),
  unfit: z.string().nullable().optional(),
  formula: z.string(),
  constants: z.array(constantSchema),
  groups: z.array(groupSchema),
  uses: z.array(z.string()),
  examples: z.array(exampleSchema),
  model: z.string(),
});

const differenceSchema = z.object({
  key: z.string(),
  inputs: z.record(z.string(), z.number()),
  results: z.array(z.string()),
});

const agreementSchema = z.object({
  status: z.enum(['agreed', 'split', 'chosen', 'unconfirmed']),
  runs: z.number().int(),
  versions: z.array(writtenVersionSchema),
  differences: z.array(differenceSchema),
});

const definitionSchema = z.object({
  id: z.string(),
  name: z.string(),
  text: z.string(),
  result: resultSchema,
  consequence: consequenceSchema.nullable(),
  appliesTo: appliesToSchema.optional(),
  constants: z.array(constantSchema),
  groups: z.array(groupSchema),
  uses: z.array(z.string()),
  shape: shapeSchema.nullable().optional(),
  unfit: z.string().nullable().optional(),
  formula: z.string().nullable(),
  examples: z.array(exampleSchema),
  problem: z.string().nullable(),
  model: z.string().nullable(),
  approvedAt: z.string().nullable(),
  deniedAt: z.string().nullable(),
  denial: z.string().nullable(),
  agreement: agreementSchema.nullable().optional(),
});

const accountedSentenceSchema = z.object({
  sentence: z.string(),
  kind: z.enum(['quantity', 'check', 'context']),
  definitions: z.array(z.string()),
});

export const definitionSetSchema = z.object({
  hash: z.string(),
  version: z.string(),
  intent: z.string(),
  intentConfirmedAt: z.string().nullable(),
  readId: z.string().nullable(),
  foundAt: z.string(),
  model: z.string(),
  definitions: z.array(definitionSchema),
  accounting: z.array(accountedSentenceSchema).optional(),
  refused: z.array(z.string()).optional(),
  profileId: z.string().optional(),
  acceptedKeys: z.array(z.string()).optional(),
});

const fieldTypeSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('key') }),
  z.object({ kind: z.literal('text') }),
  z.object({ kind: z.literal('whole_number') }),
  z.object({ kind: z.literal('decimal') }),
  z.object({ kind: z.literal('percent') }),
  z.object({
    kind: z.literal('money'),
    currency: z.object({ code: z.string(), minor_units: z.number().int() }),
  }),
  z.object({ kind: z.literal('date'), timeZone: z.string() }),
  z.object({ kind: z.literal('datetime'), timeZone: z.string() }),
  z.object({ kind: z.literal('weekday') }),
  z.object({ kind: z.literal('time_of_day') }),
  z.object({ kind: z.literal('yes_no') }),
  z.object({
    kind: z.literal('one_of'),
    values: z.array(z.string()).readonly(),
  }),
]);

const profileColumnSchema = z.object({
  column: z.string(),
  type: fieldTypeSchema.nullable(),
  origin: z.enum(['declared', 'inferred', 'person']),
  label: z.string(),
  blanksSeen: z.boolean(),
  blank: z.enum(['skip', 'fail']).nullable(),
});

export const dataProfileSchema = z.object({
  id: z.string(),
  readId: z.string(),
  confirmedAt: z.string().nullable(),
  columns: z.array(profileColumnSchema),
});

export type DataProfile = z.infer<typeof dataProfileSchema>;
export type ProfileColumn = z.infer<typeof profileColumnSchema>;

export type ProfileState =
  | { state: 'none'; proposed: DataProfile | null }
  | { state: 'review' | 'confirmed'; profile: DataProfile };

export const CONFIRM_FIRST =
  'Confirm the data first: the rules are checked against what its columns hold.';

export const BLANKS_UNANSWERED = 'Say what a blank cell means before accepting';

export const SCOPE_MISMATCH =
  'The scope written does not match how the instructions were read';

export const RULEBOOK_SCHEMA = 1;

export const revisionSchema = z.object({
  id: z.string(),
  parent: z.string().nullable(),
  reason: z.enum(['accepted', 'migrated', 'used']),
  at: z.string(),
  schemaVersion: z.number().int(),
  note: z.string().nullable(),
});
export const revisionIndexSchema = z.object({
  head: z.string().nullable(),
  revisions: z.array(revisionSchema),
});
export type Revision = z.infer<typeof revisionSchema>;
export type RevisionIndex = z.infer<typeof revisionIndexSchema>;

export type Result = z.infer<typeof resultSchema>;
export type AppliesTo = z.infer<typeof appliesToSchema>;
export type Example = z.infer<typeof exampleSchema>;
export type Definition = z.infer<typeof definitionSchema>;
export type DefinitionSet = z.infer<typeof definitionSetSchema>;
export type WrittenVersion = z.infer<typeof writtenVersionSchema>;
export type VersionDifference = z.infer<typeof differenceSchema>;
export type Agreement = z.infer<typeof agreementSchema>;
export type AccountedSentence = z.infer<typeof accountedSentenceSchema>;

export type DefinitionProcess = { id: string; subject: DefinitionSubject };

const answerProblemSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('twice'), key: z.string() }),
  z.object({ kind: z.literal('no-values'), key: z.string() }),
  z.object({ kind: z.literal('unanswered'), key: z.string() }),
  z.object({ kind: z.literal('no-tab'), tab: z.string(), key: z.string() }),
  z.object({
    kind: z.literal('no-column'),
    tab: z.string(),
    column: z.string(),
    key: z.string(),
  }),
  z.object({
    kind: z.literal('no-row'),
    tab: z.string(),
    row: z.number(),
    key: z.string(),
  }),
  z.object({ kind: z.literal('blank'), cell: z.string(), key: z.string() }),
]);

const proposalEventSchema = z.discriminatedUnion('kind', [
  z.object({ at: z.string(), kind: z.literal('asked'), model: z.string() }),
  z.object({
    at: z.string(),
    kind: z.literal('busy'),
    model: z.string(),
    why: z.enum(['quota', 'slow', 'unavailable']),
    until: z.string().optional(),
    status: z.number().optional(),
  }),
  z.object({ at: z.string(), kind: z.literal('tried'), records: z.number() }),
  z.object({
    at: z.string(),
    kind: z.literal('answered'),
    records: z.number(),
    set: z.number(),
    leave: z.number(),
    unsure: z.number(),
    cited: z.number(),
    problems: z.array(z.union([answerProblemSchema, z.string()])),
  }),
  z.object({
    at: z.string(),
    kind: z.literal('warned'),
    warnings: z.array(z.string()),
  }),
  z.object({ at: z.string(), kind: z.literal('ended'), reason: z.string() }),
]);

const streamedPartSchema = z.object({
  at: z.string(),
  from: z.enum(['model', 'app']),
  part: z.looseObject({ type: z.string() }),
});

const proposalActivitySchema = z.object({
  model: z.string().nullable(),
  thought: z.string().nullable(),
  writing: z.number(),
  events: z.array(proposalEventSchema),
  tokens: z.object({
    input: z.number(),
    output: z.number(),
    thinking: z.number(),
  }),
  stream: z.array(streamedPartSchema).optional(),
  stepMs: z.number().optional(),
});

export const draftProgressSchema = z.object({
  step: z.string(),
  error: z.string().nullable(),
  running: z.boolean(),
  writing: z.string().nullable().optional(),
  activity: proposalActivitySchema.optional(),
});

export type DraftProgress = z.infer<typeof draftProgressSchema>;
export type ProposalActivity = z.infer<typeof proposalActivitySchema>;
export type ProposalEvent = z.infer<typeof proposalEventSchema>;
export type AnswerProblem = z.infer<typeof answerProblemSchema>;
export type StreamedPart = z.infer<typeof streamedPartSchema>;

export const acceptable = (definition: Definition) =>
  definition.formula !== null &&
  definition.examples.length > 0 &&
  definition.examples.every((e) => e.agrees);

const plainWords = (text: string) =>
  text.toLowerCase().replace(/[\s"'‘’“”]+/g, ' ');
export const worksOutItself = (definition: Definition) =>
  definition.result === 'check' &&
  definition.constants.filter(
    (constant) =>
      definition.formula?.includes(`constants.${constant.id}`) &&
      !plainWords(definition.text).includes(plainWords(constant.quote)),
  ).length >= 2;

export const quotedFrom = (
  definitions: Definition[],
  sentence: string,
): Definition[] =>
  definitions.filter((definition) =>
    [...definition.constants, ...definition.groups].some((part) =>
      plainWords(sentence).includes(plainWords(part.quote)),
    ),
  );

export const canAccept = (definition: Definition) =>
  acceptable(definition) && definition.agreement?.status !== 'split';

export const readsName = (formula: string, name: string) =>
  new RegExp(`(?<![.\\w])${name}\\b`).test(
    formula.replace(/"[^"]*"|'[^']*'/g, ''),
  );

export function ignoresProposal(
  definition: Definition,
  definitions: Definition[],
  fields: string[],
): boolean {
  if (definition.result !== 'check' || !definition.formula) return false;
  const seen = new Set<string>();
  const reads = (d: Definition): boolean => {
    if (seen.has(d.id)) return false;
    seen.add(d.id);
    return (
      (d.formula !== null &&
        fields.some((field) => readsName(d.formula!, field))) ||
      d.uses.some((id) => {
        const used = definitions.find((one) => one.id === id);
        return used ? reads(used) : false;
      })
    );
  };
  return !reads(definition);
}

export const complete = (set: DefinitionSet) =>
  set.intentConfirmedAt !== null &&
  set.definitions.length > 0 &&
  set.definitions.every((d) => d.approvedAt);

const verdictSchema = z.enum(['ready', 'decide', 'blocked', 'unchecked']);

const checkVerdictSchema = z.looseObject({
  id: z.string(),
  name: z.string(),
  consequence: consequenceSchema,
  holds: z.boolean(),
  applies: z.boolean().optional(),
  steps: z.array(z.string()),
  error: z.string().nullable(),
});

const proposalRecordSchema = z.looseObject({
  action: z.enum(['set', 'leave']),
  values: z.record(z.string(), z.number()).nullable(),
  reason: z.string(),
  cited: z.array(z.string()),
  unsure: z.string().nullable(),
  verdict: verdictSchema,
  checks: z.array(checkVerdictSchema),
});

export const proposalSchema = z.object({
  fingerprint: z.string(),
  readId: z.string(),
  model: z.string(),
  at: z.string(),
  records: z.record(z.string(), proposalRecordSchema),
});

export const proposalPartSchema = z.object({
  records: z.record(z.string(), proposalRecordSchema),
  models: z.array(z.string()),
});

export const checkVerdictsSchema = z.array(checkVerdictSchema);

export type Verdict = z.infer<typeof verdictSchema>;
export type CheckVerdict = z.infer<typeof checkVerdictSchema>;
export type ProposalRecord = z.infer<typeof proposalRecordSchema>;
export type Proposal = z.infer<typeof proposalSchema>;

const appliedDecisionSchema = z.looseObject({
  kind: z.enum(['approve', 'change', 'reject']),
  values: z.record(z.string(), z.number()).nullable(),
  at: z.string(),
  verdict: verdictSchema.nullable(),
  failing: z.array(z.string()),
});

const cellChangeSchema = z.looseObject({
  key: z.string(),
  field: z.string(),
  cell: z.string(),
  before: z.union([z.string(), z.number(), z.boolean(), z.null()]),
  after: z.number(),
});

export const applicationSchema = z.looseObject({
  proposedAt: z.string(),
  tab: z.string(),
  at: z.string(),
  status: z.enum(['pending', 'verified', 'mismatch', 'failed', 'undone']),
  error: z.string().nullable(),
  undoneAt: z.string().nullable(),
  range: z.string(),
  before: z.array(z.array(z.unknown())),
  after: z.array(z.array(z.unknown())),
  changes: z.array(cellChangeSchema),
  decisions: z.record(z.string(), appliedDecisionSchema),
  addsResource: z.boolean().optional(),
  undoStartedAt: z.string().optional(),
});

export type AppliedDecision = z.infer<typeof appliedDecisionSchema>;
export type CellChange = z.infer<typeof cellChangeSchema>;
export type Application = z.infer<typeof applicationSchema>;

export const TRIED = ['\uE000', '\uE001'] as const;
