import 'server-only';

import type { Asking } from '@/lib/engine/find';
import { hashOf } from '@/lib/engine/fingerprint';
import { fitting, type KeptRead } from '@/lib/engine/records';
import {
  draftProgressSchema,
  type DefinitionProcess,
  type DraftProgress,
} from '@/lib/engine/types';
import { draftWorkflow, rewriteWorkflow } from '@/server/workflows/draft';
import { writtenNow } from '@/server/workflows/draft-work';
import type { DraftRun } from '@/server/workflows/types';
import { holdStandIns } from '@/server/workflows/stand-ins';
import {
  runOf,
  textOf,
  type RulebookAt,
} from '@/server/storage/rules/rulebooks';

import { jobProgress, startJob, type Starting } from './run-job';

const INTERRUPTED =
  'The server stopped while this was being written, so it did not finish. Try it again.';

const draftKey = (hash: string, run: string | null) =>
  run ? `${hash}:${run}` : hash;

const jobFor = (owner: DefinitionProcess, at: RulebookAt) => ({
  kind: 'drafts' as const,
  process: owner.id,
  key: draftKey(hashOf(textOf(at)), runOf(at)),
  schema: draftProgressSchema,
  interrupted: INTERRUPTED,
});

export const draftProgress = (owner: DefinitionProcess, at: RulebookAt) =>
  jobProgress(jobFor(owner, at));

export const draftProgressByHash = (
  owner: DefinitionProcess,
  hash: string,
  run: string | null = null,
) => jobProgress({ ...jobFor(owner, ''), key: draftKey(hash, run) });

const draftRunOf = (
  job: ReturnType<typeof jobFor>,
  at: RulebookAt,
  holder: string,
  read: KeptRead,
  asking: Asking,
): DraftRun => ({
  job: { kind: job.kind, process: job.process, key: job.key },
  instructions: hashOf(textOf(at)),
  rulebookRun: runOf(at),
  holder,
  readId: read.id,
  model: asking.model ?? null,
});

const initial = (step: string): DraftProgress => ({
  step,
  error: null,
  running: true,
  writing: null,
});

const standIns = (asking: Asking) =>
  asking.resolve
    ? (holder: string) => holdStandIns(holder, asking.resolve!)
    : undefined;

export function startDraft(
  owner: DefinitionProcess,
  at: RulebookAt,
  version: string,
  read: KeptRead,
  asking: Asking & Starting = {},
): Promise<DraftProgress> {
  fitting(read, owner.subject.data);
  const job = jobFor(owner, at);
  const since = Date.now();
  return startJob({
    ...job,
    initial: initial('Finding the definitions in the instructions…'),
    workflow: draftWorkflow,
    input: (holder) => ({
      ...draftRunOf(job, at, holder, read, asking),
      version,
      since,
    }),
    held: standIns(asking),
    notStarted: asking.notStarted,
  });
}

export async function startRewrite(
  owner: DefinitionProcess,
  at: RulebookAt,
  read: KeptRead,
  id: string,
  asking: Asking & Starting = {},
): Promise<DraftProgress> {
  const job = jobFor(owner, at);
  const before = await writtenNow(owner, at, id);
  return startJob({
    ...job,
    initial: initial('Writing it again…'),
    workflow: rewriteWorkflow,
    input: (holder) => ({
      ...draftRunOf(job, at, holder, read, asking),
      found: { id, name: id },
      before,
    }),
    held: standIns(asking),
    notStarted: asking.notStarted,
  });
}
