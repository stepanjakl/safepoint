import { DISPOSITIONS, type Disposition } from './dispositions';
import type { Effect, ReleasePlan } from './plan-contract';

export type DispositionCounts = Record<Disposition, number>;

function emptyCounts(): DispositionCounts {
  return { blocked: 0, needs_decision: 0, deferred: 0, will_apply: 0 };
}

export function evaluationCounts(effects: Effect[]): DispositionCounts {
  const counts = emptyCounts();
  for (const effect of effects) counts[effect.disposition] += 1;
  return counts;
}

export function nonEmptyDispositions(counts: DispositionCounts): Disposition[] {
  return DISPOSITIONS.filter((key) => counts[key] > 0);
}

export type PlanState =
  | 'incomplete'
  | 'stale'
  | 'applied'
  | 'partially_applied'
  | 'empty'
  | 'fully_blocked'
  | 'all_clear'
  | 'mixed';

export function planState(plan: ReleasePlan): PlanState {
  if (plan.status.kind === 'incomplete') return 'incomplete';
  if (plan.status.kind === 'stale') return 'stale';
  if (plan.status.kind === 'applied') return 'applied';
  if (plan.status.kind === 'partially_applied') return 'partially_applied';
  if (plan.effects.length === 0) return 'empty';

  const counts = evaluationCounts(plan.effects);
  const present = nonEmptyDispositions(counts);
  if (present.length === 1 && present[0] === 'blocked') return 'fully_blocked';
  if (present.length === 1 && present[0] === 'will_apply') return 'all_clear';
  return 'mixed';
}
