import 'server-only';

import { valueProblems } from '@/lib/engine/apply';
import { fingerprintOf, noRules } from '@/lib/engine/fingerprint';
import { checkProposal } from '@/lib/engine/propose';
import { asReviewed } from '@/lib/engine/reviewed';
import type { KeptRead } from '@/lib/engine/records';
import type {
  DefinitionProcess,
  DefinitionSet,
  Proposal,
} from '@/lib/engine/types';

import {
  appendDecisions,
  currentDecisions,
  type KeptDecision,
  type Kind,
  type NewEvent,
} from '@/server/storage/runs/decisions';
import { versionByHash } from '@/server/storage/rules/instructions';
import { currentProposalOf } from '@/server/storage/reads/proposals';
import { Refused } from '@/server/storage/refused';
import type { RunKey } from '@/server/storage/run-key';
import type { KeptRun } from '@/server/storage/runs/runs';

import type { RunProcess } from './kept-processes';

export const EARLIER_PROPOSAL =
  'These decisions were made on an earlier proposal. Decide on the current one.';

export async function runKeyOfKept(
  kept: RunProcess,
  run: KeptRun,
): Promise<RunKey | null> {
  if (!run.readId) return null;
  const process = kept.runs.definitions.id;
  if (kept.runs.evaluation === 'rules')
    return run.rulebook
      ? { process, readId: run.readId, fingerprint: run.rulebook }
      : null;
  const version = await versionByHash(kept, run.instructions.hash);
  if (!version) throw new Error('This run’s instructions are not kept.');
  return {
    process,
    readId: run.readId,
    fingerprint: fingerprintOf(noRules(version.text)),
  };
}

export type CurrentDecisions = {
  kind: 'decisions';
  proposal: { id: number; at: string } | null;
  decisions: Record<string, KeptDecision>;
};

const inRecordOrder = (
  proposal: Proposal,
  decisions: Record<string, KeptDecision>,
) =>
  Object.fromEntries(
    Object.keys(proposal.records).flatMap((key) =>
      decisions[key] ? [[key, decisions[key]]] : [],
    ),
  );

export async function decisionsOfRun(
  kept: RunProcess,
  run: KeptRun,
): Promise<CurrentDecisions> {
  const key = await runKeyOfKept(kept, run);
  const current = key && (await currentProposalOf(key));
  if (!current) return { kind: 'decisions', proposal: null, decisions: {} };
  return {
    kind: 'decisions',
    proposal: { id: current.id, at: current.proposal.at },
    decisions: inRecordOrder(
      current.proposal,
      await currentDecisions({
        process: run.process,
        runId: run.id,
        proposalId: current.id,
      }),
    ),
  };
}

export type Asked = {
  key: string;
  kind: Kind | 'withdraw';
  values?: Record<string, number> | undefined;
};

type Opened = {
  owner: DefinitionProcess;
  set: DefinitionSet;
  read: KeptRead;
};

function eventOf(
  { owner, set, read }: Opened,
  evaluation: 'rules' | 'model',
  proposal: Proposal,
  asked: Asked,
): NewEvent {
  const found = proposal.records[asked.key];
  if (!found)
    throw new Refused(`${asked.key} is not in this proposal.`, 'BAD_REQUEST');
  if (asked.kind !== 'change' && asked.values !== undefined)
    throw new Refused(
      `Only a change sets values; ${asked.key} was given some.`,
      'BAD_REQUEST',
    );
  const record = asReviewed(found, evaluation);
  const blocking = (checks: typeof record.checks) =>
    checks
      .filter((check) => !check.holds && check.consequence === 'block')
      .map((check) => check.name)
      .join(', ');
  switch (asked.kind) {
    case 'withdraw':
      return {
        recordKey: asked.key,
        kind: 'withdraw',
        values: null,
        verdict: null,
        checks: null,
      };
    case 'approve':
    case 'reject':
      if (asked.kind === 'approve' && record.verdict === 'blocked')
        throw new Refused(
          `${asked.key} cannot be approved: ${blocking(record.checks)} fails. Change it to values that pass, or reject it.`,
        );
      return {
        recordKey: asked.key,
        kind: asked.kind,
        values: null,
        verdict: record.verdict,
        checks: record.checks,
      };
    case 'change': {
      const values = asked.values;
      if (!values)
        throw new Refused(
          `A change to ${asked.key} needs its values.`,
          'BAD_REQUEST',
        );
      const fields = owner.subject.proposal.map((field) => field.id);
      const extra = Object.keys(values).filter((id) => !fields.includes(id));
      if (extra.length)
        throw new Refused(
          `${asked.key} cannot set ${extra.join(', ')}: this proposal sets ${fields.join(', ')}.`,
          'BAD_REQUEST',
        );
      const problems = valueProblems(owner.subject, asked.key, values);
      if (problems.length) throw new Refused(problems.join(' '), 'BAD_REQUEST');
      const checked = checkProposal(owner, set, read, asked.key, values);
      if (checked.verdict === 'blocked')
        throw new Refused(
          `${asked.key} cannot be changed to these values: ${blocking(checked.checks)} fails.`,
        );
      const ordered = Object.fromEntries(fields.map((id) => [id, values[id]!]));
      return {
        recordKey: asked.key,
        kind: 'change',
        values: ordered,
        verdict: checked.verdict,
        checks: checked.checks,
      };
    }
  }
}

export async function decide(
  opened: Opened,
  kept: RunProcess,
  run: KeptRun,
  proposedAt: string,
  asked: Asked[],
  actor: string | null,
): Promise<CurrentDecisions> {
  const key = await runKeyOfKept(kept, run);
  const current = key && (await currentProposalOf(key));
  if (!key || !current) throw new Refused('This run has no proposal kept.');
  if (current.proposal.at !== proposedAt) throw new Refused(EARLIER_PROPOSAL);
  const keys = asked.map((one) => one.key);
  const twice = keys.filter((one, at) => keys.indexOf(one) !== at);
  if (twice.length)
    throw new Refused(
      `Each record is decided once at a time: ${[...new Set(twice)].join(', ')} twice.`,
      'BAD_REQUEST',
    );
  const events = asked.map((one) =>
    eventOf(opened, kept.runs.evaluation, current.proposal, one),
  );
  const decisions = await appendDecisions(
    opened.owner,
    key,
    { process: run.process, runId: run.id, proposalId: current.id },
    events,
    actor,
  );
  return {
    kind: 'decisions',
    proposal: { id: current.id, at: current.proposal.at },
    decisions: inRecordOrder(current.proposal, decisions),
  };
}
