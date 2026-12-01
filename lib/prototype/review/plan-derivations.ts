import {
  DISPOSITIONS,
  type Disposition,
  type Effect,
  type Noun,
  type ReleasePlan,
} from './plan-contract';

export type DispositionCounts = Record<Disposition, number>;

function emptyCounts(): DispositionCounts {
  return { blocked: 0, needs_decision: 0, deferred: 0, will_apply: 0 };
}

export function evaluationCounts(effects: Effect[]): DispositionCounts {
  const counts = emptyCounts();
  for (const effect of effects) counts[effect.disposition] += 1;
  return counts;
}

export function selectedCounts(
  effects: Effect[],
  excluded: ReadonlySet<string>,
): DispositionCounts {
  const counts = emptyCounts();
  for (const effect of effects) {
    if (excluded.has(effect.id)) continue;
    counts[effect.disposition] += 1;
  }
  return counts;
}

export function totalOf(counts: DispositionCounts): number {
  return DISPOSITIONS.reduce((sum, key) => sum + counts[key], 0);
}

export function nonEmptyDispositions(counts: DispositionCounts): Disposition[] {
  return DISPOSITIONS.filter((key) => counts[key] > 0);
}

export type ReviewProgress =
  | { phase: 'reviewing'; decided: number }
  | { phase: 'ready'; approved: number; held: number }
  | { phase: 'committing' };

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

function plural(count: number, noun: Noun): string {
  return count === 1 ? noun.one : noun.other;
}

export function needingAttention(counts: DispositionCounts): number {
  return counts.blocked + counts.needs_decision + counts.deferred;
}

export function attentionLine(counts: DispositionCounts, noun: Noun): string {
  const needing = needingAttention(counts);
  const total = totalOf(counts);
  if (needing === 0) {
    return `${total} ${plural(total, noun)} will apply. Nothing needs attention.`;
  }
  const verb = needing === 1 ? 'needs' : 'need';
  return `${needing} of ${total} ${plural(total, noun)} ${verb} attention.`;
}

export const ROW_BUDGET = 8;
const MAX_REASON_ROWS = 5;

export type ReasonRollUp = { key: string; label: string; count: number };

export function rollUpByReason(
  effects: Effect[],
  reasons: { key: string; label: string }[],
): ReasonRollUp[] {
  const labels = new Map(reasons.map((reason) => [reason.key, reason.label]));
  const declared = new Map(reasons.map((reason, index) => [reason.key, index]));
  const counts = new Map<string, number>();
  let unattributed = 0;
  for (const effect of effects) {
    if (effect.reasonKey === null) {
      unattributed += 1;
      continue;
    }
    counts.set(effect.reasonKey, (counts.get(effect.reasonKey) ?? 0) + 1);
  }
  const rows: ReasonRollUp[] = [...counts.entries()]
    .map(([key, count]) => ({
      key,
      label: labels.get(key) ?? key,
      count,
    }))
    .sort(
      (a, b) =>
        b.count - a.count ||
        (declared.get(a.key) ?? Number.MAX_SAFE_INTEGER) -
          (declared.get(b.key) ?? Number.MAX_SAFE_INTEGER),
    );
  if (unattributed > 0) {
    rows.push({
      key: '__unattributed__',
      label: 'No recorded reason',
      count: unattributed,
    });
  }
  return rows;
}

export type BucketRows =
  | { kind: 'items'; items: Effect[]; hidden: number }
  | { kind: 'reasons'; reasons: ReasonRollUp[]; hidden: number };

export function bucketRows(
  effects: Effect[],
  reasons: { key: string; label: string }[],
): BucketRows {
  if (effects.length <= ROW_BUDGET) {
    return { kind: 'items', items: effects, hidden: 0 };
  }
  const all = rollUpByReason(effects, reasons);
  const shown = all.slice(0, MAX_REASON_ROWS);
  const covered = shown.reduce((sum, row) => sum + row.count, 0);
  return { kind: 'reasons', reasons: shown, hidden: effects.length - covered };
}

export function effectsByDisposition(
  effects: Effect[],
  disposition: Disposition,
): Effect[] {
  return effects.filter((effect) => effect.disposition === disposition);
}

export function appliedSummary(plan: ReleasePlan): {
  applied: number;
  total: number;
} | null {
  if (
    plan.status.kind === 'applied' ||
    plan.status.kind === 'partially_applied'
  )
    return {
      applied: plan.status.appliedIds.length,
      total: plan.effects.length,
    };
  return null;
}

const NOMINAL_BAR_WIDTH = 320;
const MINIMUM_SEGMENT_WIDTH = 8;

export type BarSegment = { disposition: Disposition; count: number };

export function barSegments(counts: DispositionCounts): BarSegment[] {
  const total = totalOf(counts);
  if (total === 0) return [];
  return nonEmptyDispositions(counts)
    .filter(
      (disposition) =>
        (counts[disposition] / total) * NOMINAL_BAR_WIDTH >=
        MINIMUM_SEGMENT_WIDTH,
    )
    .map((disposition) => ({ disposition, count: counts[disposition] }));
}
