import type { Decision } from './types';

export const madeNow = (
  kind: Decision['kind'],
  at: string,
  change?: {
    values: Record<string, number>;
    checked: Pick<Decision, 'verdict' | 'checks'>;
  },
): Decision => ({
  kind,
  values: change?.values ?? null,
  verdict: change?.checked.verdict ?? null,
  checks: change?.checked.checks ?? null,
  actor: null,
  at,
});
