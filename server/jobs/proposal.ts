import 'server-only';

import { fingerprintOf, hashOf, noRules } from '@/lib/engine/fingerprint';
import { newActivity } from '@/lib/engine/propose';
import type { KeptRead } from '@/lib/engine/records';
import {
  draftProgressSchema,
  type DefinitionProcess,
  type DefinitionSet,
  type DraftProgress,
} from '@/lib/engine/types';
import type { Resolve } from '@/lib/engine/calls';
import type { ModelPreference } from '@/lib/models';
import { runKeyOf } from '@/server/storage/reads/proposals';
import { proposalWorkflow } from '@/server/workflows/proposal';
import { holdStandIns } from '@/server/workflows/stand-ins';

import { jobProgress, startJob, type Starting } from './run-job';

export const INTERRUPTED =
  'The server stopped during this proposal, so it did not finish. Propose again to carry on from where it stopped.';

const jobFor = (
  owner: DefinitionProcess,
  readId: string,
  fingerprint: string,
) => {
  const key = runKeyOf(owner, readId, fingerprint);
  return {
    kind: 'proposals' as const,
    process: key.process,
    key: `${key.readId}:${key.fingerprint}`,
    schema: draftProgressSchema,
    interrupted: INTERRUPTED,
  };
};

export async function proposalProgress(
  owner: DefinitionProcess,
  readId: string,
  fingerprint: string,
): Promise<DraftProgress | null> {
  return jobProgress(jobFor(owner, readId, fingerprint));
}

export function startProposal(
  owner: DefinitionProcess,
  set: DefinitionSet,
  read: KeptRead,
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
    initial: {
      step: 'Proposing…',
      error: null,
      running: true,
      activity: newActivity(),
    },
    workflow: proposalWorkflow,
    input: (holder) => ({
      job: { kind: job.kind, process: job.process, key: job.key },
      holder,
      instructions: hashOf(text),
      readId,
      fingerprint,
      rules: fingerprint !== fingerprintOf(noRules(text)),
      model: options.model ?? null,
    }),
    held: resolve ? (holder) => holdStandIns(holder, resolve) : undefined,
    notStarted: options.notStarted,
  });
}
