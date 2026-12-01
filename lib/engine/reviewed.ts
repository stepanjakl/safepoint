import type { ProposalRecord } from './types';

export const asReviewed = (
  record: ProposalRecord,
  evaluation: 'rules' | 'model',
): ProposalRecord =>
  evaluation === 'model' &&
  record.unsure &&
  record.verdict !== 'decide' &&
  record.verdict !== 'blocked'
    ? { ...record, verdict: 'decide' }
    : record;
