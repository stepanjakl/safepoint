import type { ReviewedReplay } from '../../promotion-release';
import type { ReleasePlan } from '../../review/plan-contract';
import {
  evaluationCounts,
  needingAttention,
  type ReviewProgress,
} from '../../review/plan-derivations';
import {
  RUN_TRIGGER_LABELS,
  type ProcessStep,
  type RunTrigger,
} from '@/lib/shell/model';
import { needsAttention, type SystemLink } from '../system-links';

export const RUN_STAGES = [
  'waiting',
  'starting',
  'reading',
  'evaluating',
  'checking',
  'awaiting_review',
  'reviewing',
  'ready_to_commit',
  'committing',
  'intervention',
  'committed',
  'stopped',
] as const;

export type RunStage = (typeof RUN_STAGES)[number];

export const RUN_STAGE_LABELS: Record<RunStage, string> = {
  waiting: 'Waiting for a request',
  starting: 'Starting',
  reading: 'Reading sources',
  evaluating: 'Evaluating',
  checking: 'Policy check',
  awaiting_review: 'Awaiting review',
  reviewing: 'In review',
  ready_to_commit: 'Ready to commit',
  committing: 'Committing',
  intervention: 'Needs intervention',
  committed: 'Committed',
  stopped: 'Stopped',
};

export type RunFacts = {
  sources: { total: number; needing: number };
  candidates: number;
  overruled: { id: string; subject: string; reason: string }[];
  destinations: number;
};

export function presentRunFacts(
  replay: ReviewedReplay,
  plan: ReleasePlan,
  inputs: SystemLink[],
  destinations: number,
): RunFacts {
  const effects = new Map(plan.effects.map((effect) => [effect.id, effect]));
  const reasons = new Map(plan.reasons.map((reason) => [reason.key, reason]));
  const overruled = replay.lines
    .filter(
      (line) =>
        line.agentAssessment.agentRecommendation === 'release' &&
        (line.outcome === 'held' || line.outcome === 'unverifiable'),
    )
    .flatMap((line) => {
      const effect = effects.get(line.sku);
      if (!effect) return [];
      const reason = effect.reasonKey ? reasons.get(effect.reasonKey) : null;
      return [
        {
          id: effect.id,
          subject: effect.subject,
          reason: reason?.label ?? 'Held by policy',
        },
      ];
    });
  return {
    sources: {
      total: inputs.length,
      needing: inputs.filter(needsAttention).length,
    },
    candidates: plan.effects.length,
    overruled,
    destinations,
  };
}

export type StageProgress = { sourcesRead: number; evaluated: number };

export function stageProgress(stage: RunStage, facts: RunFacts): StageProgress {
  return {
    sourcesRead:
      stage === 'waiting' || stage === 'starting'
        ? 0
        : stage === 'reading'
          ? Math.ceil(facts.sources.total * 0.6)
          : facts.sources.total,
    evaluated:
      stage === 'waiting' || stage === 'starting' || stage === 'reading'
        ? 0
        : stage === 'evaluating' || stage === 'stopped'
          ? Math.round(facts.candidates * 0.52)
          : facts.candidates,
  };
}

const ORDER = RUN_STAGES.indexOf.bind(RUN_STAGES);
const reached = (stage: RunStage, from: RunStage) =>
  stage !== 'stopped' && ORDER(stage) >= ORDER(from);

const TIMING = {
  sources: { duration: '4s', window: { from: '09:00:02', to: '09:00:06' } },
  evaluation: {
    duration: '1m 48s',
    window: { from: '09:00:06', to: '09:01:54' },
  },
  stopped: { duration: '52s', window: { from: '09:00:06', to: '09:00:58' } },
  policy: { duration: '2s', window: { from: '09:01:54', to: '09:01:56' } },
  review: { duration: '1h 12m', window: { from: '09:02:14', to: '10:14:31' } },
  commit: { duration: '38s', window: { from: '11:42:05', to: '11:42:43' } },
};

export const RUN_TOOK = '2h 42m';

const plural = (count: number, one: string, other: string) =>
  `${count} ${count === 1 ? one : other}`;

export function stepsAt(
  stage: RunStage,
  facts: RunFacts,
  requestLabel: string,
  trigger: RunTrigger = 'schedule',
  progress: StageProgress = stageProgress(stage, facts),
): ProcessStep[] {
  if (stage === 'waiting') return [];
  const { total, needing } = facts.sources;
  const steps: ProcessStep[] = [
    {
      id: 'request',
      name: 'Request',
      label: requestLabel,
      status: 'complete',
      origin: trigger,
      note:
        trigger === 'schedule'
          ? 'Raised by the weekly schedule, not by a person.'
          : `${RUN_TRIGGER_LABELS[trigger]}.`,
    },
  ];
  if (stage === 'starting') return steps;

  steps.push(
    stage === 'reading'
      ? {
          id: 'sources',
          name: 'Reading sources',
          label: `${progress.sourcesRead} of ${total}`,
          status: 'running',
          progress: { at: progress.sourcesRead, of: total },
        }
      : {
          id: 'sources',
          name: 'Sources',
          label: `${total} read`,
          flag: needing ? `${needing} not current` : undefined,
          status: needing ? 'attention' : 'complete',
          ...TIMING.sources,
          note: needing
            ? 'Candidates that relied on them are held rather than priced.'
            : undefined,
        },
  );
  if (stage === 'reading') return steps;

  if (stage === 'evaluating' || stage === 'stopped') {
    const stopped = stage === 'stopped';
    steps.push({
      id: 'evaluation',
      name: 'Evaluating candidates',
      label: `${progress.evaluated} of ${facts.candidates}`,
      flag: stopped ? 'Stopped' : undefined,
      status: stopped ? 'blocked' : 'running',
      ...(stopped ? TIMING.stopped : {}),
      progress: stopped
        ? undefined
        : { at: progress.evaluated, of: facts.candidates },
      note: stopped
        ? 'The supply position could not be read, so no plan was produced.'
        : undefined,
    });
    return steps;
  }
  steps.push({
    id: 'evaluation',
    name: 'Evaluation',
    label: plural(facts.candidates, 'candidate', 'candidates'),
    status: 'complete',
    ...TIMING.evaluation,
  });

  const overruled = facts.overruled.length;
  steps.push(
    stage === 'checking'
      ? {
          id: 'policy',
          name: 'Checking policy',
          label: `${facts.candidates} proposals`,
          status: 'running',
        }
      : {
          id: 'policy',
          name: 'Policy check',
          label: `${facts.candidates} checked`,
          flag: overruled ? `${overruled} overruled` : undefined,
          status: overruled ? 'attention' : 'complete',
          ...TIMING.policy,
          note: overruled
            ? 'Policy held lines the agent recommended releasing.'
            : undefined,
        },
  );
  if (stage === 'checking') return steps;

  const decided = reached(stage, 'committing');
  steps.push({
    id: 'review',
    name: 'Release review',
    label: decided
      ? 'Approved by Maya'
      : stage === 'ready_to_commit'
        ? 'Ready to commit'
        : stage === 'reviewing'
          ? 'In review'
          : 'Awaiting a reviewer',
    status: decided ? 'complete' : 'attention',
    ...(decided ? TIMING.review : {}),
    note: decided
      ? undefined
      : 'Nothing is applied until a person approves it.',
  });
  if (!decided) return steps;

  const destinations = plural(
    facts.destinations,
    'destination',
    'destinations',
  );
  steps.push({
    id: 'commit',
    name: stage === 'committing' ? 'Committing' : 'Commit',
    label: stage === 'committed' ? `${destinations} verified` : destinations,
    flag: stage === 'intervention' ? '1 conflict withheld' : undefined,
    status:
      stage === 'committed'
        ? 'complete'
        : stage === 'intervention'
          ? 'blocked'
          : 'running',
    ...(stage === 'committing' ? {} : TIMING.commit),
    progress:
      stage === 'committing' ? { at: 1, of: facts.destinations } : undefined,
    note:
      stage === 'intervention'
        ? 'A value changed after review, so that change was not applied.'
        : undefined,
  });
  return steps;
}

const COMMITTED_AT = 'Thu 4 Sep · 11:42';

export function reviewAt(
  stage: RunStage,
  plan: ReleasePlan,
): { plan: ReleasePlan; progress?: ReviewProgress } {
  const counts = evaluationCounts(plan.effects);
  const approvedIds = plan.effects
    .filter(
      (effect) =>
        effect.disposition === 'will_apply' ||
        effect.disposition === 'needs_decision',
    )
    .map((effect) => effect.id);
  const held = plan.effects.length - approvedIds.length;

  switch (stage) {
    case 'reviewing':
      return {
        plan,
        progress: {
          phase: 'reviewing',
          decided: Math.floor(needingAttention(counts) * 0.4),
        },
      };
    case 'ready_to_commit':
      return {
        plan,
        progress: { phase: 'ready', approved: approvedIds.length, held },
      };
    case 'committing':
      return { plan, progress: { phase: 'committing' } };
    case 'intervention': {
      const [conflict, ...applied] = approvedIds;
      if (!conflict) return { plan };
      return {
        plan: {
          ...plan,
          status: {
            kind: 'partially_applied',
            at: COMMITTED_AT,
            appliedIds: applied,
            failures: [
              {
                effectId: conflict,
                reason: 'Changed on the storefront after review, so withheld.',
              },
            ],
          },
        },
      };
    }
    case 'committed':
      return {
        plan: {
          ...plan,
          status: {
            kind: 'applied',
            at: COMMITTED_AT,
            appliedIds: approvedIds,
            undoAvailableUntil: null,
          },
        },
      };
    default:
      return { plan };
  }
}

export const STAGE_ANNOUNCEMENTS: Record<RunStage, string> = {
  waiting: 'Waiting for a request.',
  starting: 'Run requested. Starting.',
  reading: 'Reading sources.',
  evaluating: 'Sources read. Evaluating candidates.',
  checking: 'Candidates evaluated. Checking policy.',
  awaiting_review: 'Release plan ready for review.',
  reviewing: 'Review in progress.',
  ready_to_commit: 'All required decisions made. Ready to commit.',
  committing: 'Committing approved changes.',
  intervention: 'Commit paused. One conflict needs a decision.',
  committed: 'Approved changes committed and verified.',
  stopped: 'Run stopped before a plan was produced.',
};
