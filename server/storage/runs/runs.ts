import 'server-only';

import { randomUUID } from 'node:crypto';

import { and, desc, eq, isNull, sql } from 'drizzle-orm';

import type { DraftingModel, ModelPlan, ModelPreference } from '@/lib/models';
import { database, type Database } from '@/server/db/client';
import { instructionVersions, reads, runs } from '@/server/db/schema';
import type { RunProcess } from '@/server/operations/kept-processes';

import { readProcessOf } from '@/server/storage/reads/run-reads';
import { declared, versionByHash } from '@/server/storage/rules/instructions';
import { violatesForeignKey } from '@/server/storage/failures';
import { Refused } from '@/server/storage/refused';
import type { RulebookAt } from '@/server/storage/rules/rulebooks';
import { hashOf } from '@/lib/engine/fingerprint';

export const PROGRESS_STATUSES = [
  'running',
  'awaiting_review',
  'approved',
  'completed',
  'held',
  'failed',
] as const;
export type ProgressStatus = (typeof PROGRESS_STATUSES)[number];

const LEAVES_COMPLETED: ReadonlySet<ProgressStatus> = new Set([
  'completed',
  'approved',
  'held',
]);

const firstStep = (kept: RunProcess) =>
  kept.summary.steps?.find((step) => step.id !== 'instructions')?.id ??
  'instructions';

export type KeptRun = {
  process: string;
  id: string;
  instructions: { hash: string; version: string };
  readId: string | null;
  rulebook: string | null;
  stage: string;
  status: string;
  trigger: string;
  additionalInstructions: string | null;
  modelPlan: ModelPlan | null;
  ownRulebook: boolean;
  startedBy: string | null;
  startedAt: string;
  updatedAt: string;
  discardedAt: string | null;
};

const RUN_NOT_KEPT = 'This run is not kept on the server.';
const RULEBOOK_NOT_KEPT =
  'This rulebook is not kept on the server for these instructions.';
export const RUN_DISCARDED = 'This run was discarded. Start a new run.';

const COLUMNS = {
  process: runs.process,
  id: runs.id,
  instructionsHash: runs.instructionsHash,
  version: instructionVersions.version,
  readId: runs.readId,
  rulebookId: runs.rulebookId,
  stage: runs.stage,
  status: runs.status,
  trigger: runs.trigger,
  additionalInstructions: runs.additionalInstructions,
  modelPlan: runs.modelPlan,
  ownRulebook: runs.ownRulebook,
  startedBy: runs.startedBy,
  startedAt: runs.startedAt,
  updatedAt: runs.updatedAt,
  discardedAt: runs.discardedAt,
};

type Row = {
  process: string;
  id: string;
  instructionsHash: string;
  version: string;
  readId: string | null;
  rulebookId: string | null;
  stage: string;
  status: string;
  trigger: string;
  additionalInstructions: string | null;
  modelPlan: ModelPlan | null;
  ownRulebook: boolean;
  startedBy: string | null;
  startedAt: Date;
  updatedAt: Date;
  discardedAt: Date | null;
};

const runOf = (row: Row): KeptRun => ({
  process: row.process,
  id: row.id,
  instructions: { hash: row.instructionsHash, version: row.version },
  readId: row.readId,
  rulebook: row.rulebookId,
  stage: row.stage,
  status: row.status,
  trigger: row.trigger,
  additionalInstructions: row.additionalInstructions,
  modelPlan: row.modelPlan,
  ownRulebook: row.ownRulebook,
  startedBy: row.startedBy,
  startedAt: row.startedAt.toISOString(),
  updatedAt: row.updatedAt.toISOString(),
  discardedAt: row.discardedAt?.toISOString() ?? null,
});

const selectRuns = (db: Database) =>
  db
    .select(COLUMNS)
    .from(runs)
    .innerJoin(
      instructionVersions,
      and(
        eq(instructionVersions.process, runs.process),
        eq(instructionVersions.hash, runs.instructionsHash),
      ),
    );

const ofRun = (process: string, id: string) =>
  and(eq(runs.process, process), eq(runs.id, id));

export async function keptRun(
  process: string,
  id: string,
  db?: Database,
): Promise<KeptRun | null> {
  db ??= await database();
  const [row] = await selectRuns(db).where(ofRun(process, id));
  return row ? runOf(row) : null;
}

export async function runOrRefuse(process: string, id: string) {
  const run = await keptRun(process, id);
  if (!run) throw new Refused(RUN_NOT_KEPT, 'NOT_FOUND');
  return run;
}

export async function modelForRun(
  process: string,
  runId: string | undefined,
  model?: DraftingModel,
): Promise<ModelPreference | undefined> {
  if (!runId) return model;
  const run = await runOrRefuse(process, runId);
  if (run.discardedAt) throw new Refused(RUN_DISCARDED);
  return run.modelPlan ? { plan: run.modelPlan } : model;
}

export async function rulebookAtFor(
  process: string,
  runId: string | undefined,
  text: string,
): Promise<RulebookAt> {
  if (!runId) return text;
  const run = await runOrRefuse(process, runId);
  if (!run.ownRulebook) return text;
  if (hashOf(text) !== run.instructions.hash)
    throw new Refused('This run keeps rules for other instructions.');
  return { text, run: run.id };
}

export async function startRun(
  kept: RunProcess,
  start: {
    instructions: string;
    trigger: 'manual' | 'rerun';
    additionalInstructions: string | null;
    modelPlan?: ModelPlan;
    ownRulebook?: boolean;
    actor: string | null;
  },
): Promise<KeptRun> {
  const process = kept.summary.id;
  const db = await database();
  await declared(db, kept);
  if (!(await versionByHash(kept, start.instructions, db)))
    throw new Refused(
      'These instructions are not kept on the server. Publish them first.',
      'NOT_FOUND',
    );
  const first = firstStep(kept);
  const id = `run-${randomUUID()}`;
  await db.insert(runs).values({
    process,
    id,
    instructionsHash: start.instructions,
    readProcess: readProcessOf(kept.runs.definitions),
    stage: first,
    status: 'running',
    trigger: start.trigger,
    additionalInstructions: start.additionalInstructions,
    modelPlan: start.modelPlan,
    ownRulebook: start.ownRulebook ?? false,
    startedBy: start.actor,
    startedAt: sql`now()`,
  });
  return (await keptRun(process, id, db))!;
}

export async function listRuns(
  process: string,
  { discarded = false }: { discarded?: boolean } = {},
): Promise<KeptRun[]> {
  const rows = await selectRuns(await database())
    .where(
      discarded
        ? eq(runs.process, process)
        : and(eq(runs.process, process), isNull(runs.discardedAt)),
    )
    .orderBy(desc(runs.startedAt), desc(runs.id));
  return rows.map(runOf);
}

export type Progress = {
  readId?: string;
  rulebook?: string | null;
  stage?: string;
  status?: ProgressStatus;
};

export async function recordProgress(
  kept: RunProcess,
  id: string,
  progress: Progress,
): Promise<KeptRun> {
  const process = kept.summary.id;
  const db = await database();
  if (progress.stage !== undefined) {
    const steps = (kept.summary.steps ?? []).map((step) => step.id);
    if (!steps.includes(progress.stage))
      throw new Refused(
        `A ${kept.summary.name} run has no step ${progress.stage}.`,
        'BAD_REQUEST',
      );
  }
  if (
    progress.rulebook !== undefined &&
    progress.rulebook !== null &&
    kept.runs.evaluation === 'model'
  )
    throw new Refused(
      `A ${kept.summary.name} run keeps no rulebook.`,
      'BAD_REQUEST',
    );
  if (progress.readId !== undefined) {
    const [read] = await db
      .select({ id: reads.id })
      .from(reads)
      .where(
        and(
          eq(reads.process, readProcessOf(kept.runs.definitions)),
          eq(reads.id, progress.readId),
        ),
      );
    if (!read)
      throw new Refused('This read is not kept on the server.', 'NOT_FOUND');
  }
  const rulebookMoves =
    progress.rulebook === undefined
      ? undefined
      : sql`${runs.rulebookId} is distinct from ${progress.rulebook}`;
  const stage =
    progress.stage !== undefined
      ? progress.stage
      : rulebookMoves
        ? sql`case when ${rulebookMoves} then ${firstStep(kept)} else ${runs.stage} end`
        : undefined;
  const status =
    progress.status === undefined
      ? rulebookMoves
        ? sql`case when ${rulebookMoves} and ${runs.status} in ('approved', 'completed') then 'running' else ${runs.status} end`
        : undefined
      : LEAVES_COMPLETED.has(progress.status)
        ? progress.status
        : sql`case when ${runs.status} = 'completed' then ${runs.status} else ${progress.status} end`;
  const changed = await db
    .update(runs)
    .set({
      ...(progress.readId === undefined ? {} : { readId: progress.readId }),
      ...(progress.rulebook === undefined
        ? {}
        : { rulebookId: progress.rulebook }),
      ...(stage === undefined ? {} : { stage }),
      ...(status === undefined ? {} : { status }),
      updatedAt: sql`now()`,
    })
    .where(and(ofRun(process, id), isNull(runs.discardedAt)))
    .returning({ id: runs.id })
    .catch((error: unknown) => {
      throw violatesForeignKey(error, 'runs_rulebook_fk')
        ? new Refused(RULEBOOK_NOT_KEPT, 'NOT_FOUND')
        : error;
    });
  if (!changed.length) {
    const run = await keptRun(process, id, db);
    throw run
      ? new Refused(RUN_DISCARDED)
      : new Refused(RUN_NOT_KEPT, 'NOT_FOUND');
  }
  return (await keptRun(process, id, db))!;
}

export async function discardRun(
  process: string,
  id: string,
): Promise<KeptRun> {
  const db = await database();
  await db
    .update(runs)
    .set({ discardedAt: sql`now()`, updatedAt: sql`now()` })
    .where(and(ofRun(process, id), isNull(runs.discardedAt)));
  const run = await keptRun(process, id, db);
  if (!run) throw new Refused(RUN_NOT_KEPT, 'NOT_FOUND');
  return run;
}
