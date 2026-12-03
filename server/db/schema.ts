import 'server-only';

import { sql, type SQL } from 'drizzle-orm';
import {
  bigint,
  boolean,
  check,
  date,
  foreignKey,
  index,
  integer,
  json,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uniqueIndex,
  type AnyPgColumn,
} from 'drizzle-orm/pg-core';

import type { CrossCheck } from '@/lib/engine/calculate';
import type { KeptRead } from '@/lib/engine/records';
import type { ModelPlan } from '@/lib/models';
import type {
  AppliedDecision,
  CellChange,
  CheckVerdict,
  DataProfile,
  Definition,
  DefinitionSet,
  Proposal,
  ProposalActivity,
} from '@/lib/engine/types';

const mirrors = (column: AnyPgColumn, body: AnyPgColumn, field: string) =>
  sql`${column} is not distinct from (${body} ->> ${sql.raw(`'${field}'`)})`;

const instant = (name: string) =>
  timestamp(name, { withTimezone: true, mode: 'date' });
const created = () => instant('created_at').notNull().defaultNow();

const oneOf = (column: AnyPgColumn, values: readonly string[]): SQL =>
  sql`${column} in (${sql.join(
    values.map((value) => sql.raw(`'${value}'`)),
    sql`, `,
  )})`;

const HASH = '^[0-9a-f]{12}$';
const READ_ID = '^[A-Za-z0-9_-]{1,80}$';
const matches = (column: AnyPgColumn, pattern: string): SQL =>
  sql`${column} ~ ${sql.raw(`'${pattern}'`)}`;

export const processes = pgTable(
  'processes',
  {
    id: text('id').primaryKey(),
    createdAt: created(),
  },
  (t) => [check('processes_id_shape', matches(t.id, '^[a-z0-9][a-z0-9-]*$'))],
);

const processColumn = () =>
  text('process')
    .notNull()
    .references(() => processes.id, { onDelete: 'restrict' });

export const INSTRUCTION_ORIGINS = ['declared', 'published'] as const;

export const instructionVersions = pgTable(
  'instruction_versions',
  {
    process: processColumn(),
    hash: text('hash').notNull(),
    version: text('version').notNull(),
    text: text('text').notNull(),
    note: text('note'),
    origin: text('origin').notNull(),
    publishedBy: text('published_by'),
    publishedAt: instant('published_at').notNull(),
    createdAt: created(),
  },
  (t) => [
    primaryKey({ columns: [t.process, t.hash] }),
    unique('instruction_versions_version').on(t.process, t.version),
    check('instruction_versions_origin', oneOf(t.origin, INSTRUCTION_ORIGINS)),
    check(
      'instruction_versions_hash_is_text',
      sql`${t.hash} = left(encode(sha256(convert_to(${t.text}, 'UTF8')), 'hex'), 12)`,
    ),
  ],
);

export const reads = pgTable(
  'reads',
  {
    process: processColumn(),
    id: text('id').notNull(),
    readAt: instant('read_at').notNull(),
    source: text('source').notNull(),
    body: json('body').$type<KeptRead>().notNull(),
    createdAt: created(),
  },
  (t) => [
    primaryKey({ columns: [t.process, t.id] }),
    check('reads_id_shape', matches(t.id, READ_ID)),
    check('reads_body_id', mirrors(t.id, t.body, 'id')),
  ],
);

export const sourceReads = pgTable(
  'source_reads',
  {
    source: text('source').notNull(),
    readId: text('read_id').notNull(),
    readAt: instant('read_at').notNull(),
    body: json('body').notNull(),
    createdAt: created(),
  },
  (t) => [
    primaryKey({ columns: [t.source, t.readId] }),
    index('source_reads_latest').on(
      t.source,
      sql`${t.readId} collate "C" desc`,
    ),
    check('source_reads_id_shape', matches(t.readId, READ_ID)),
    check('source_reads_not_captured', sql`${t.readId} <> 'captured'`),
  ],
);

export const dataProfiles = pgTable(
  'data_profiles',
  {
    process: processColumn(),
    id: text('id').notNull(),
    readId: text('read_id').notNull(),
    confirmedAt: instant('confirmed_at').notNull(),
    confirmedBy: text('confirmed_by'),
    body: json('body').$type<DataProfile>().notNull(),
    createdAt: created(),
  },
  (t) => [
    primaryKey({ columns: [t.process, t.id] }),
    check('data_profiles_id_shape', matches(t.id, HASH)),
    check('data_profiles_body_id', mirrors(t.id, t.body, 'id')),
    check('data_profiles_body_read', mirrors(t.readId, t.body, 'readId')),
  ],
);

export const currentProfiles = pgTable(
  'current_profiles',
  {
    process: processColumn().primaryKey(),
    profileId: text('profile_id').notNull(),
    body: json('body').$type<DataProfile>().notNull(),
    revision: integer('revision').notNull().default(1),
    updatedAt: instant('updated_at').notNull().defaultNow(),
    updatedBy: text('updated_by'),
  },
  (t) => [
    check('current_profiles_id_shape', matches(t.profileId, HASH)),
    check('current_profiles_body_id', mirrors(t.profileId, t.body, 'id')),
  ],
);

export const currentRulebooks = pgTable(
  'current_rulebooks',
  {
    process: processColumn(),
    instructionsHash: text('instructions_hash').notNull(),
    body: json('body').$type<DefinitionSet>().notNull(),
    schemaVersion: integer('schema_version').notNull(),
    revision: integer('revision').notNull().default(1),
    updatedAt: instant('updated_at').notNull().defaultNow(),
    updatedBy: text('updated_by'),
  },
  (t) => [
    primaryKey({ columns: [t.process, t.instructionsHash] }),
    check(
      'current_rulebooks_body_hash',
      mirrors(t.instructionsHash, t.body, 'hash'),
    ),
    foreignKey({
      name: 'current_rulebooks_instructions_fk',
      columns: [t.process, t.instructionsHash],
      foreignColumns: [instructionVersions.process, instructionVersions.hash],
    }).onDelete('restrict'),
  ],
);

export const REVISION_REASONS = ['accepted', 'migrated', 'used'] as const;

export const rulebookRevisions = pgTable(
  'rulebook_revisions',
  {
    process: processColumn(),
    instructionsHash: text('instructions_hash').notNull(),
    id: text('id').notNull(),
    seq: bigint('seq', { mode: 'number' })
      .notNull()
      .generatedAlwaysAsIdentity(),
    parent: text('parent'),
    reason: text('reason').notNull(),
    revisedAt: instant('revised_at').notNull(),
    schemaVersion: integer('schema_version').notNull(),
    note: text('note'),
    profileId: text('profile_id'),
    actor: text('actor'),
    runId: text('run_id'),
    body: json('body').$type<DefinitionSet>().notNull(),
    createdAt: created(),
  },
  (t) => [
    primaryKey({ columns: [t.process, t.instructionsHash, t.id] }),
    unique('rulebook_revisions_seq').on(t.seq),
    index('rulebook_revisions_by_instructions').on(
      t.process,
      t.instructionsHash,
      t.seq,
    ),
    check('rulebook_revisions_id_shape', matches(t.id, HASH)),
    check(
      'rulebook_revisions_body_hash',
      mirrors(t.instructionsHash, t.body, 'hash'),
    ),
    check(
      'rulebook_revisions_body_profile',
      mirrors(t.profileId, t.body, 'profileId'),
    ),
    check('rulebook_revisions_reason', oneOf(t.reason, REVISION_REASONS)),
    foreignKey({
      name: 'rulebook_revisions_instructions_fk',
      columns: [t.process, t.instructionsHash],
      foreignColumns: [instructionVersions.process, instructionVersions.hash],
    }).onDelete('restrict'),
    foreignKey({
      name: 'rulebook_revisions_parent_fk',
      columns: [t.process, t.instructionsHash, t.parent],
      foreignColumns: [t.process, t.instructionsHash, t.id],
    }).onDelete('restrict'),
    foreignKey({
      name: 'rulebook_revisions_profile_fk',
      columns: [t.process, t.profileId],
      foreignColumns: [dataProfiles.process, dataProfiles.id],
    }).onDelete('restrict'),
  ],
);

export const rulebookHeads = pgTable(
  'rulebook_heads',
  {
    process: processColumn(),
    instructionsHash: text('instructions_hash').notNull(),
    revisionId: text('revision_id').notNull(),
    updatedAt: instant('updated_at').notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.process, t.instructionsHash] }),
    foreignKey({
      name: 'rulebook_heads_revision_fk',
      columns: [t.process, t.instructionsHash, t.revisionId],
      foreignColumns: [
        rulebookRevisions.process,
        rulebookRevisions.instructionsHash,
        rulebookRevisions.id,
      ],
    }).onDelete('restrict'),
  ],
);

export const RUN_STATUSES = [
  'queued',
  'running',
  'awaiting_review',
  'approved',
  'completed',
  'held',
  'failed',
  'superseded',
  'cancelled',
] as const;
export const RUN_TRIGGERS = ['schedule', 'manual', 'rerun'] as const;
export const RUN_STAGES = [
  'instructions',
  'read',
  'rules',
  'calculate',
  'propose',
  'apply',
] as const;

export const runs = pgTable(
  'runs',
  {
    process: processColumn(),
    id: text('id').notNull(),
    instructionsHash: text('instructions_hash').notNull(),
    readProcess: text('read_process').notNull(),
    readId: text('read_id'),
    rulebookId: text('rulebook_id'),
    stage: text('stage').notNull(),
    status: text('status').notNull(),
    trigger: text('trigger').notNull(),
    additionalInstructions: text('additional_instructions'),
    modelPlan: text('model_plan').$type<ModelPlan>(),
    ownRulebook: boolean('own_rulebook').notNull().default(false),
    startedBy: text('started_by'),
    startedAt: instant('started_at').notNull(),
    updatedAt: instant('updated_at').notNull().defaultNow(),
    discardedAt: instant('discarded_at'),
  },
  (t) => [
    primaryKey({ columns: [t.process, t.id] }),
    index('runs_by_start').on(t.process, t.startedAt),
    check('runs_stage', oneOf(t.stage, RUN_STAGES)),
    check('runs_status', oneOf(t.status, RUN_STATUSES)),
    check('runs_trigger', oneOf(t.trigger, RUN_TRIGGERS)),
    check('runs_id_shape', matches(t.id, READ_ID)),
    check(
      'runs_rulebook_shape',
      sql`${t.rulebookId} is null or ${matches(t.rulebookId, HASH)}`,
    ),
    foreignKey({
      name: 'runs_instructions_fk',
      columns: [t.process, t.instructionsHash],
      foreignColumns: [instructionVersions.process, instructionVersions.hash],
    }).onDelete('restrict'),
    foreignKey({
      name: 'runs_read_fk',
      columns: [t.readProcess, t.readId],
      foreignColumns: [reads.process, reads.id],
    }).onDelete('restrict'),
    foreignKey({
      name: 'runs_rulebook_fk',
      columns: [t.process, t.instructionsHash, t.rulebookId],
      foreignColumns: [
        rulebookRevisions.process,
        rulebookRevisions.instructionsHash,
        rulebookRevisions.id,
      ],
    }).onDelete('restrict'),
  ],
);

export const runRulebooks = pgTable(
  'run_rulebooks',
  {
    process: processColumn(),
    runId: text('run_id').notNull(),
    instructionsHash: text('instructions_hash').notNull(),
    body: json('body').$type<DefinitionSet>().notNull(),
    schemaVersion: integer('schema_version').notNull(),
    revision: integer('revision').notNull().default(1),
    updatedAt: instant('updated_at').notNull().defaultNow(),
    updatedBy: text('updated_by'),
  },
  (t) => [
    primaryKey({ columns: [t.process, t.runId] }),
    check(
      'run_rulebooks_body_hash',
      mirrors(t.instructionsHash, t.body, 'hash'),
    ),
    foreignKey({
      name: 'run_rulebooks_run_fk',
      columns: [t.process, t.runId],
      foreignColumns: [runs.process, runs.id],
    }).onDelete('restrict'),
    foreignKey({
      name: 'run_rulebooks_instructions_fk',
      columns: [t.process, t.instructionsHash],
      foreignColumns: [instructionVersions.process, instructionVersions.hash],
    }).onDelete('restrict'),
  ],
);

export const proposals = pgTable(
  'proposals',
  {
    id: bigint('id', { mode: 'number' })
      .primaryKey()
      .generatedAlwaysAsIdentity(),
    process: processColumn(),
    readProcess: text('read_process').notNull(),
    readId: text('read_id').notNull(),
    fingerprint: text('fingerprint').notNull(),
    proposedAt: instant('proposed_at').notNull(),
    model: text('model').notNull(),
    body: json('body').$type<Proposal>().notNull(),
    createdAt: created(),
  },
  (t) => [
    unique('proposals_scoped').on(t.process, t.id),
    unique('proposals_by_run_key').on(
      t.process,
      t.readId,
      t.fingerprint,
      t.proposedAt,
    ),
    check('proposals_fingerprint_shape', matches(t.fingerprint, HASH)),
    check(
      'proposals_body_run_key',
      sql`${mirrors(t.fingerprint, t.body, 'fingerprint')} and ${mirrors(t.readId, t.body, 'readId')}`,
    ),
    foreignKey({
      name: 'proposals_read_fk',
      columns: [t.readProcess, t.readId],
      foreignColumns: [reads.process, reads.id],
    }).onDelete('restrict'),
  ],
);

export const crossChecks = pgTable(
  'cross_checks',
  {
    process: processColumn(),
    readProcess: text('read_process').notNull(),
    readId: text('read_id').notNull(),
    fingerprint: text('fingerprint').notNull(),
    checkedAt: instant('checked_at').notNull(),
    model: text('model').notNull(),
    agreed: integer('agreed').notNull(),
    total: integer('total').notNull(),
    body: json('body').$type<CrossCheck>().notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.process, t.readId, t.fingerprint] }),
    check(
      'cross_checks_counts',
      sql`0 <= ${t.agreed} and ${t.agreed} <= ${t.total}`,
    ),
    foreignKey({
      name: 'cross_checks_read_fk',
      columns: [t.readProcess, t.readId],
      foreignColumns: [reads.process, reads.id],
    }).onDelete('restrict'),
  ],
);

export const PART_KINDS = ['proposal', 'cross-check'] as const;

export const answerParts = pgTable(
  'answer_parts',
  {
    process: processColumn(),
    kind: text('kind').notNull(),
    readProcess: text('read_process').notNull(),
    readId: text('read_id').notNull(),
    fingerprint: text('fingerprint').notNull(),
    body: json('body').notNull(),
    updatedAt: instant('updated_at').notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.process, t.kind, t.readId, t.fingerprint] }),
    check('answer_parts_kind', oneOf(t.kind, PART_KINDS)),
    foreignKey({
      name: 'answer_parts_read_fk',
      columns: [t.readProcess, t.readId],
      foreignColumns: [reads.process, reads.id],
    }).onDelete('restrict'),
  ],
);

export const RECORD_DECISIONS = [
  'approve',
  'change',
  'reject',
  'withdraw',
] as const;
export const VERDICTS = ['ready', 'decide', 'blocked', 'unchecked'] as const;

export const recordDecisions = pgTable(
  'record_decisions',
  {
    id: bigint('id', { mode: 'number' })
      .primaryKey()
      .generatedAlwaysAsIdentity(),
    process: processColumn(),
    runId: text('run_id').notNull(),
    proposalId: bigint('proposal_id', { mode: 'number' }).notNull(),
    recordKey: text('record_key').notNull(),
    kind: text('kind').notNull(),
    values: json('values').$type<Record<string, number>>(),
    verdict: text('verdict'),
    checks: json('checks').$type<CheckVerdict[]>(),
    actor: text('actor'),
    decidedAt: instant('decided_at').notNull().defaultNow(),
  },
  (t) => [
    index('record_decisions_by_proposal').on(
      t.process,
      t.runId,
      t.proposalId,
      t.recordKey,
      t.id,
    ),
    check('record_decisions_kind', oneOf(t.kind, RECORD_DECISIONS)),
    check(
      'record_decisions_verdict',
      sql`${t.verdict} is null or ${oneOf(t.verdict, VERDICTS)}`,
    ),
    check(
      'record_decisions_values',
      sql`(${t.kind} = 'change') = (${t.values} is not null)`,
    ),
    foreignKey({
      name: 'record_decisions_run_fk',
      columns: [t.process, t.runId],
      foreignColumns: [runs.process, runs.id],
    }).onDelete('restrict'),
    foreignKey({
      name: 'record_decisions_proposal_fk',
      columns: [t.process, t.proposalId],
      foreignColumns: [proposals.process, proposals.id],
    }).onDelete('restrict'),
  ],
);

export const RULE_DECISIONS = [
  'confirm_intent',
  'accept',
  'deny',
  'choose',
  'applies_to',
  'confirm_profile',
] as const;
const ON_A_DEFINITION = `('accept', 'deny', 'choose', 'applies_to')`;

export const ruleDecisions = pgTable(
  'rule_decisions',
  {
    id: bigint('id', { mode: 'number' })
      .primaryKey()
      .generatedAlwaysAsIdentity(),
    process: processColumn(),
    instructionsHash: text('instructions_hash'),
    kind: text('kind').notNull(),
    definitionId: text('definition_id'),
    definition: json('definition').$type<Definition>(),
    rulebookRevision: integer('rulebook_revision'),
    note: text('note'),
    versionIndex: integer('version_index'),
    appliesTo: text('applies_to'),
    profileId: text('profile_id'),
    refusal: text('refusal'),
    runId: text('run_id'),
    actor: text('actor'),
    decidedAt: instant('decided_at').notNull().defaultNow(),
  },
  (t) => [
    index('rule_decisions_by_instructions').on(
      t.process,
      t.instructionsHash,
      t.id,
    ),
    check('rule_decisions_kind', oneOf(t.kind, RULE_DECISIONS)),
    check(
      'rule_decisions_definition',
      sql`(${t.kind} in ${sql.raw(ON_A_DEFINITION)}) = (${t.definitionId} is not null and ${t.definition} is not null and ${t.rulebookRevision} is not null)`,
    ),
    check(
      'rule_decisions_instructions',
      sql`(${t.kind} = 'confirm_profile') = (${t.instructionsHash} is null)`,
    ),
    check(
      'rule_decisions_profile',
      sql`(${t.kind} = 'confirm_profile') = (${t.profileId} is not null)`,
    ),
    check(
      'rule_decisions_choice',
      sql`(${t.kind} = 'choose') = (${t.versionIndex} is not null)`,
    ),
    check(
      'rule_decisions_applies_to',
      sql`(${t.kind} = 'applies_to') = (${t.appliesTo} is not null) and (${t.appliesTo} is null or ${t.appliesTo} in ('every', 'some'))`,
    ),
    foreignKey({
      name: 'rule_decisions_instructions_fk',
      columns: [t.process, t.instructionsHash],
      foreignColumns: [instructionVersions.process, instructionVersions.hash],
    }).onDelete('restrict'),
    foreignKey({
      name: 'rule_decisions_profile_fk',
      columns: [t.process, t.profileId],
      foreignColumns: [dataProfiles.process, dataProfiles.id],
    }).onDelete('restrict'),
  ],
);

export const APPLICATION_STATUSES = [
  'pending',
  'verified',
  'mismatch',
  'failed',
  'undone',
] as const;
const STANDING = `('pending', 'verified', 'mismatch')`;

export const applications = pgTable(
  'applications',
  {
    id: bigint('id', { mode: 'number' })
      .primaryKey()
      .generatedAlwaysAsIdentity(),
    process: processColumn(),
    readProcess: text('read_process').notNull(),
    readId: text('read_id').notNull(),
    fingerprint: text('fingerprint').notNull(),
    proposalId: bigint('proposal_id', { mode: 'number' }).notNull(),
    runId: text('run_id'),
    status: text('status').notNull(),
    resource: text('resource').notNull(),
    range: text('range').notNull(),
    writtenAt: instant('written_at').notNull(),
    error: text('error'),
    undoneAt: instant('undone_at'),
    undoStartedAt: instant('undo_started_at'),
    addsResource: boolean('adds_resource'),
    before: json('before').$type<unknown[][]>().notNull(),
    after: json('after').$type<unknown[][]>().notNull(),
    changes: json('changes').$type<CellChange[]>().notNull(),
    decisions: json('decisions')
      .$type<Record<string, AppliedDecision>>()
      .notNull(),
    actor: text('actor'),
    holder: text('holder'),
    heartbeatAt: instant('heartbeat_at'),
  },
  (t) => [
    unique('applications_scoped').on(t.process, t.id),
    uniqueIndex('applications_one_standing')
      .on(t.process, t.readId, t.fingerprint)
      .where(sql`${t.status} in ${sql.raw(STANDING)}`),
    index('applications_by_run_key').on(
      t.process,
      t.readId,
      t.fingerprint,
      t.id,
    ),
    index('applications_by_time').on(t.process, t.writtenAt),
    check('applications_status', oneOf(t.status, APPLICATION_STATUSES)),
    check(
      'applications_undone',
      sql`(${t.status} = 'undone') = (${t.undoneAt} is not null)`,
    ),
    check(
      'applications_undo_started',
      sql`${t.undoStartedAt} is null or ${t.status} in ('verified', 'mismatch', 'undone')`,
    ),
    check(
      'applications_held',
      sql`(${t.holder} is null) = (${t.heartbeatAt} is null)`,
    ),
    foreignKey({
      name: 'applications_proposal_fk',
      columns: [t.process, t.proposalId],
      foreignColumns: [proposals.process, proposals.id],
    }).onDelete('restrict'),
    foreignKey({
      name: 'applications_read_fk',
      columns: [t.readProcess, t.readId],
      foreignColumns: [reads.process, reads.id],
    }).onDelete('restrict'),
    foreignKey({
      name: 'applications_run_fk',
      columns: [t.process, t.runId],
      foreignColumns: [runs.process, runs.id],
    }).onDelete('restrict'),
  ],
);

export const JOB_KINDS = ['drafts', 'proposals', 'cross-checks'] as const;

export const jobs = pgTable(
  'jobs',
  {
    process: processColumn(),
    kind: text('kind').notNull(),
    key: text('key').notNull(),
    step: text('step').notNull(),
    running: boolean('running').notNull(),
    error: text('error'),
    writing: text('writing'),
    activity: json('activity').$type<ProposalActivity>(),
    holder: text('holder'),
    heartbeatAt: instant('heartbeat_at'),
    runId: text('run_id'),
    startedBy: text('started_by'),
    startedAt: instant('started_at').notNull(),
    updatedAt: instant('updated_at').notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.process, t.kind, t.key] }),
    check('jobs_kind', oneOf(t.kind, JOB_KINDS)),
    check(
      'jobs_held',
      sql`not ${t.running} or (${t.holder} is not null and ${t.heartbeatAt} is not null)`,
    ),
    index('jobs_running')
      .on(t.heartbeatAt)
      .where(sql`${t.running}`),
  ],
);

export const modelLimits = pgTable(
  'model_limits',
  {
    model: text('model').primaryKey(),
    sharesWith: text('shares_with'),
    perMinute: integer('per_minute'),
    perMinuteLearnedAt: instant('per_minute_learned_at'),
    perDay: integer('per_day'),
    perDayLearnedAt: instant('per_day_learned_at'),
    usedDay: date('used_day', { mode: 'string' }),
    usedCount: integer('used_count').notNull().default(0),
    updatedAt: instant('updated_at').notNull().defaultNow(),
  },
  (t) => [
    check(
      'model_limits_per_minute',
      sql`(${t.perMinute} is null) = (${t.perMinuteLearnedAt} is null) and (${t.perMinute} is null or ${t.perMinute} > 0)`,
    ),
    check(
      'model_limits_per_day',
      sql`(${t.perDay} is null) = (${t.perDayLearnedAt} is null) and (${t.perDay} is null or ${t.perDay} > 0)`,
    ),
    check('model_limits_used', sql`${t.usedCount} >= 0`),
  ],
);

export const USAGE_KINDS = ['runs', 'model', 'reads', 'writes'] as const;

export const usageCounts = pgTable(
  'usage_counts',
  {
    kind: text('kind').notNull(),
    subject: text('subject').notNull(),
    day: date('day', { mode: 'string' }).notNull(),
    count: integer('count').notNull().default(0),
    updatedAt: instant('updated_at').notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.kind, t.subject, t.day] }),
    check('usage_counts_kind', oneOf(t.kind, USAGE_KINDS)),
    check('usage_counts_count', sql`${t.count} >= 0`),
  ],
);

export const ATTEMPT_PURPOSES = [
  'find',
  'write',
  'cross-check',
  'propose',
  'advise',
] as const;
export const ATTEMPT_OUTCOMES = [
  'answered',
  'refused',
  'quota',
  'busy',
  'failed',
] as const;

export const modelAttempts = pgTable(
  'model_attempts',
  {
    id: bigint('id', { mode: 'number' })
      .primaryKey()
      .generatedAlwaysAsIdentity(),
    process: processColumn(),
    purpose: text('purpose').notNull(),
    model: text('model').notNull(),
    jobKind: text('job_kind'),
    jobKey: text('job_key'),
    runId: text('run_id'),
    instructionsHash: text('instructions_hash'),
    readId: text('read_id'),
    fingerprint: text('fingerprint'),
    definitionId: text('definition_id'),
    attempt: integer('attempt').notNull(),
    startedAt: instant('started_at').notNull(),
    durationMs: integer('duration_ms'),
    outcome: text('outcome').notNull(),
    inputTokens: integer('input_tokens'),
    outputTokens: integer('output_tokens'),
    thinkingTokens: integer('thinking_tokens'),
    requests: integer('requests'),
    waitedMs: integer('waited_ms'),
    asked: json('asked').notNull(),
    answer: json('answer'),
    error: text('error'),
  },
  (t) => [
    index('model_attempts_by_time').on(t.process, t.startedAt),
    index('model_attempts_by_job').on(t.process, t.jobKind, t.jobKey, t.id),
    index('model_attempts_by_run').on(t.process, t.runId, t.id),
    check('model_attempts_purpose', oneOf(t.purpose, ATTEMPT_PURPOSES)),
    check('model_attempts_outcome', oneOf(t.outcome, ATTEMPT_OUTCOMES)),
    check('model_attempts_attempt', sql`${t.attempt} >= 1`),
  ],
);
