import { fingerprintOf, hashOf, noRules } from '@/lib/engine/fingerprint';
import type {
  CheckVerdict,
  DefinitionSet,
  Proposal,
  ProposalRecord,
} from '@/lib/engine/types';
import {
  BRUNCH_ORDERS_DEFINITIONS as owner,
  BRUNCH_ORDERS_DIRECT_DEFINITIONS as direct,
  brunchOrdersDirectProcess,
  brunchOrdersProcess,
} from '@/lib/processes/brunch-orders/process';
import type { Database } from '@/server/db/client';
import { keepProposal } from '@/server/storage/reads/proposals';
import { keepStandInRead } from '@/server/storage/reads.fixture';
import { putRevision } from '@/server/storage/rules/rulebooks';

import { accepted, caller, keepAsCurrent } from './run.fixture';

export const PUBLISHED = brunchOrdersProcess.instructions.text;
export const DIRECT = brunchOrdersDirectProcess.instructions.text;

export const AT = '2026-10-29T09:00:00.000Z';
export const LATER = '2026-10-29T10:00:00.000Z';

const blockedCheck: CheckVerdict = {
  id: 'whole_cases',
  name: 'Whole cases',
  consequence: 'block',
  holds: false,
  steps: ['7 is not a multiple of 6'],
  error: null,
};

export const record = (
  order: number,
  {
    verdict = 'ready',
    unsure = null,
  }: { verdict?: ProposalRecord['verdict']; unsure?: string | null } = {},
): ProposalRecord => ({
  action: 'set',
  values: { order },
  reason: 'Worked out.',
  cited: [],
  unsure,
  verdict,
  checks: verdict === 'blocked' ? [blockedCheck] : [],
});

const RECORDS = {
  'EG-06': record(12),
  'CT-250': record(10),
  'SD-01': record(7, { verdict: 'blocked' }),
};

export const rulesSet: DefinitionSet = { ...accepted, hash: hashOf(PUBLISHED) };
export const rulesFingerprint = fingerprintOf(rulesSet);
const directFingerprint = fingerprintOf(noRules(DIRECT));

export async function keepRulesProposal(
  db: Database,
  readId: string,
  {
    at = AT,
    records = RECORDS,
  }: { at?: string; records?: Proposal['records'] } = {},
) {
  await keepAsCurrent(rulesSet);
  await keepStandInRead(db, readId);
  const proposal: Proposal = {
    fingerprint: rulesFingerprint,
    readId,
    model: 'test',
    at,
    records,
  };
  await keepProposal(owner, proposal);
  return proposal;
}

export async function keepDirectProposal(
  db: Database,
  readId: string,
  records: Proposal['records'],
  at = AT,
) {
  await keepStandInRead(db, readId);
  const proposal: Proposal = {
    fingerprint: directFingerprint,
    readId,
    model: 'test',
    at,
    records,
  };
  await keepProposal(direct, proposal);
  return proposal;
}

export const keepRulesRevision = () =>
  putRevision(owner, rulesSet, { reason: 'used' });

export async function startedRun(
  process: 'brunch-orders' | 'brunch-orders-direct',
  readId: string,
) {
  const text = process === 'brunch-orders' ? PUBLISHED : DIRECT;
  const run = await caller().runs.start({
    process,
    instructions: hashOf(text),
  });
  if (process === 'brunch-orders') await keepRulesRevision();
  await caller().runs.record({
    process,
    runId: run.id,
    readId,
    ...(process === 'brunch-orders' ? { rulebook: rulesFingerprint } : {}),
  });
  return { process, runId: run.id };
}
