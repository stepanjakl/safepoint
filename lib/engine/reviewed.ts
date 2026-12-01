import type { Proposal, ProposalRecord } from './types';

type Evaluation = 'rules' | 'model';

export const asReviewed = (
  record: ProposalRecord,
  evaluation: Evaluation,
): ProposalRecord =>
  evaluation === 'model' &&
  record.unsure &&
  record.verdict !== 'decide' &&
  record.verdict !== 'blocked'
    ? { ...record, verdict: 'decide' }
    : record;

export function proposalAsReviewed(
  proposal: Proposal | null,
  evaluation: Evaluation,
): Proposal | null {
  if (!proposal || evaluation === 'rules') return proposal;
  return {
    ...proposal,
    records: Object.fromEntries(
      Object.entries(proposal.records).map(([key, record]) => [
        key,
        asReviewed(record, evaluation),
      ]),
    ),
  };
}
