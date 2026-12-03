import 'server-only';

import { fingerprintOf, hashOf } from '@/lib/engine/fingerprint';
import {
  draftProgressSchema,
  type DefinitionProcess,
  type DefinitionSet,
  type DraftProgress,
} from '@/lib/engine/types';
import type { Resolve } from '@/lib/engine/calls';
import type { ModelPreference } from '@/lib/models';
import { crossCheckWorkflow } from '@/server/workflows/cross-check';
import { holdStandIns } from '@/server/workflows/stand-ins';

import { jobProgress, startJob, type Starting } from './run-job';

const INTERRUPTED =
  'The server stopped during this cross-check, so it did not finish. Cross-check again to carry on from where it stopped.';

const jobFor = (
  owner: DefinitionProcess,
  readId: string,
  fingerprint: string,
) => ({
  kind: 'cross-checks' as const,
  process: owner.id,
  key: `${readId}:${fingerprint}`,
  schema: draftProgressSchema,
  interrupted: INTERRUPTED,
});

export function crossCheckProgress(
  owner: DefinitionProcess,
  readId: string,
  fingerprint: string,
): Promise<DraftProgress | null> {
  return jobProgress(jobFor(owner, readId, fingerprint));
}

export function startCrossCheck(
  owner: DefinitionProcess,
  set: DefinitionSet,
  readId: string,
  text: string,
  options: {
    model?: ModelPreference | null;
    resolve?: Resolve;
  } & Starting = {},
): Promise<DraftProgress> {
  const fingerprint = fingerprintOf(set);
  const job = jobFor(owner, readId, fingerprint);
  const { resolve } = options;
  return startJob({
    ...job,
    initial: { step: 'Cross-checking…', error: null, running: true },
    workflow: crossCheckWorkflow,
    input: (holder) => ({
      job: { kind: job.kind, process: job.process, key: job.key },
      holder,
      instructions: hashOf(text),
      readId,
      fingerprint,
      model: options.model ?? null,
    }),
    held: resolve ? (holder) => holdStandIns(holder, resolve) : undefined,
    notStarted: options.notStarted,
  });
}
