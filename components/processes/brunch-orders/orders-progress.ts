import type { RunProgressStatus } from '@/components/app-shell/runs/run-progress';
import { modelRunAnnouncement } from '@/lib/shell/model-run';
import type { Application } from '@/lib/engine/types';
import type { ApplyProgress } from '@/components/engine/apply-step';
import type { CalculateProgress } from '@/components/engine/calculate-step';
import type { ProposeProgress } from '@/components/engine/propose/types';
import type { RulesProgress } from '@/components/engine/rules/rules-step';
import { ORDER_STEPS } from '@/lib/processes/brunch-orders/steps';
import type { ProcessStep } from '@/lib/shell/model';
import { plural } from '@/lib/ui/plural';

export function ordersRunStatus({
  latest,
  proposalReady,
  noWrites,
  application,
  stopped,
  held,
}: {
  latest: string;
  proposalReady: boolean;
  noWrites: boolean;
  application: Application['status'] | null | undefined;
  stopped: boolean;
  held: boolean;
}): RunProgressStatus {
  if (stopped) return 'failed';
  if (held) return 'held';
  if (latest === 'apply') {
    if (application === 'verified' || noWrites) return 'completed';
    if (application === 'mismatch' || application === 'pending') return 'held';
    return 'approved';
  }
  return latest === 'propose' && proposalReady ? 'awaiting_review' : 'running';
}

export function ordersAnnouncement(
  latest: string,
  status: RunProgressStatus,
  noWrites: boolean,
) {
  switch (status) {
    case 'awaiting_review':
      return modelRunAnnouncement('awaiting_review');
    case 'approved':
      return modelRunAnnouncement('ready_to_commit');
    case 'completed':
      return noWrites
        ? 'Everything decided. Nothing to write.'
        : modelRunAnnouncement('committed');
    case 'held':
      return 'The run needs attention.';
    case 'failed':
      return modelRunAnnouncement('stopped');
    case 'running':
      switch (latest) {
        case 'read':
          return modelRunAnnouncement('reading');
        case 'rules':
          return 'Inputs read. Reviewing the rules.';
        case 'calculate':
          return 'Rules accepted. Calculating values.';
        case 'propose':
          return 'Preparing the proposal.';
        default:
          return '';
      }
  }
}

const STOPPED: [RegExp, string][] = [
  [/quota|rate.?limit|tokens per minute|too large|exceeded/i, 'out of quota'],
  [/high demand|overloaded|busy|unavailable|\b50[0-9]\b/i, 'models busy'],
  [
    /cannot connect|other side closed|timed? ?out|network|fetch failed|socket/i,
    'connection lost',
  ],
  [/interrupted|server stopped/i, 'interrupted'],
];

export function stoppedFlag(error: string): string {
  const reason = STOPPED.find(([pattern]) => pattern.test(error))?.[1];
  return `Stopped · ${reason ?? 'draft not usable'}`;
}

export type OrdersState = {
  hasRead: boolean;
  rules: RulesProgress | undefined;
  rulesDone: boolean;
  allAccepted: boolean;
  calculated: CalculateProgress | undefined;
  debug: boolean;
  canPropose: boolean;
  proposed: ProposeProgress | undefined;
  decided: boolean;
  canApply: boolean;
  applied: ApplyProgress | undefined;
  toWrite: number;
};

function stepStatus(
  step: ProcessStep,
  state: OrdersState,
): ProcessStep['status'] {
  const { rules, calculated, proposed, applied } = state;
  switch (step.id) {
    case 'instructions':
      return 'complete';
    case 'read':
      return state.hasRead ? 'complete' : 'attention';
    case 'rules':
      if (rules?.running) return 'running';
      if (state.rulesDone) return 'complete';
      return state.hasRead ? 'attention' : 'pending';
    case 'calculate':
      if (!state.rulesDone) return 'pending';
      if (calculated?.checked)
        return calculated.agreed === calculated.total
          ? 'complete'
          : 'attention';
      return !state.debug && calculated ? 'complete' : 'attention';
    case 'propose':
      if (!state.canPropose) return 'pending';
      if (proposed?.running) return 'running';
      return state.decided ? 'complete' : 'attention';
    case 'apply':
      if (!state.canApply) return 'pending';
      if (applied?.status === 'mismatch') return 'blocked';
      return state.toWrite === 0 || applied?.status === 'verified'
        ? 'complete'
        : 'attention';
    default:
      return 'pending';
  }
}

function stepLabel(step: ProcessStep, state: OrdersState) {
  const { rules, calculated, proposed, applied } = state;
  if (step.id === 'rules' && rules && (rules.running || rules.total)) {
    if (rules.running)
      return rules.found
        ? `${rules.written} of ${rules.total} written`
        : 'Finding the rules';
    if (rules.error && rules.written < rules.total)
      return `${rules.written} of ${rules.total} written`;
    return state.allAccepted || rules.approved === rules.total
      ? 'All rules accepted'
      : `${rules.approved} of ${rules.total} accepted`;
  }
  if (step.id === 'calculate' && state.rulesDone) {
    if (!calculated?.checked) {
      if (state.debug) return 'Not cross-checked';
      return calculated
        ? `${plural(calculated.total, 'value')} worked out`
        : step.label;
    }
    return calculated.agreed === calculated.total
      ? `All ${calculated.total} match the model`
      : `${calculated.total - calculated.agreed} don’t match the model`;
  }
  if (step.id === 'propose' && state.canPropose) {
    if (proposed?.running) return 'Proposing…';
    return proposed?.proposedAt
      ? plural(proposed.total, 'item')
      : 'Not proposed';
  }
  if (step.id === 'apply' && state.canApply) {
    if (applied?.status === 'verified') return 'Written';
    if (applied?.status === 'mismatch') return 'Check the sheet';
    if (applied?.status === 'pending') return 'Not confirmed yet';
    return state.toWrite ? `${state.toWrite} to write` : 'Nothing to write';
  }
  return step.label;
}

function stepFlag(
  step: ProcessStep,
  { rules, canPropose, proposed }: OrdersState,
) {
  if (step.id === 'rules' && !rules?.running && rules?.error)
    return stoppedFlag(rules.error);
  if (
    step.id === 'propose' &&
    canPropose &&
    !proposed?.running &&
    proposed?.proposedAt &&
    proposed.needYou > 0
  )
    return `${proposed.needYou} need you`;
  return undefined;
}

export function orderSteps(state: OrdersState): ProcessStep[] {
  const { rules } = state;
  return ORDER_STEPS.map<ProcessStep>((step) => ({
    ...step,
    status: stepStatus(step, state),
    label: stepLabel(step, state),
    labelTone:
      step.id === 'apply' && state.applied?.status === 'verified'
        ? 'ready'
        : undefined,
    flag: stepFlag(step, state),
    flagWhenClosed: step.id === 'propose',
    progress:
      step.id === 'rules' && rules?.running && rules.found
        ? { at: rules.written, of: rules.total }
        : undefined,
  }));
}
