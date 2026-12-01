import { z } from 'zod';

import {
  DISPOSITIONS,
  type Disposition,
  type Effect,
  type ReleasePlan,
} from '@/lib/shell/plan-contract';

export * from '@/lib/shell/plan-contract';

export const dispositionSchema = z.enum(DISPOSITIONS);

export const DISPOSITION_LABELS: Record<Disposition, string> = {
  blocked: 'Blocked',
  needs_decision: 'Awaiting a decision',
  deferred: 'Deferred',
  will_apply: 'Will apply',
};

export function severityRank(disposition: Disposition): number {
  return DISPOSITIONS.indexOf(disposition);
}

export type LabelledDelta = Effect['deltas'][number];
export type DisplayHint = NonNullable<
  Extract<LabelledDelta, { kind: 'scalar' }>['display']
>;
export type Reason = ReleasePlan['reasons'][number];
export type Noun = ReleasePlan['noun'];
