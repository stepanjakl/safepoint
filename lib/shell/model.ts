import type { ProcessSchedule } from './schedule';
import type { SystemLink } from './system-links';

export type StepStatus =
  'complete' | 'attention' | 'blocked' | 'running' | 'pending';

export const STEP_STATUS_LABELS: Record<StepStatus, string> = {
  complete: 'Complete',
  attention: 'Needs attention',
  blocked: 'Blocked',
  running: 'Running',
  pending: 'Not started',
};

export type ProcessStep = {
  id: string;
  name: string;
  label?: string;
  labelTone?: 'ready';
  flag?: string;
  flagWhenClosed?: boolean;
  duration?: string;
  window?: { from: string; to: string };
  progress?: { at: number; of: number };
  status: StepStatus;
  note?: string;
  origin?: RunTrigger;
};

export type ProcessAnalysis = {
  summary: string;
  observations: string[];
};

export type RunStatus =
  | 'queued'
  | 'running'
  | 'awaiting_review'
  | 'approved'
  | 'completed'
  | 'held'
  | 'failed'
  | 'superseded'
  | 'cancelled';

export const RUN_STATUS_LABELS: Record<RunStatus, string> = {
  queued: 'Queued',
  running: 'Running',
  awaiting_review: 'Awaiting review',
  approved: 'Approved',
  completed: 'Completed',
  held: 'Held',
  failed: 'Failed',
  superseded: 'Superseded',
  cancelled: 'Cancelled',
};

export type RunTrigger = 'schedule' | 'manual' | 'rerun';

export const RUN_TRIGGER_LABELS: Record<RunTrigger, string> = {
  schedule: 'Started by the schedule',
  manual: 'Started by a person',
  rerun: 'Re-run of an earlier run',
};

export type RunCounts = {
  items: number;
  blocked?: number;
  needsDecision?: number;
  deferred?: number;
};

export type ProcessRun = {
  id: string;
  startedAt: string;
  status: RunStatus;
  trigger: RunTrigger;
  counts: RunCounts;
  duration?: string;
  progress?: { at: number; of: number };
  activity?: { working: true } | { working: false; at: string; stopped?: true };
  decidedBy?: string;
  instructionsVersion: string;
  rulebookRevision?: string;
  models?: { label: string; ownRulebook: boolean };
  current?: boolean;
};

export type InstructionsVersion = {
  version: string;
  updatedAt: string;
  author: string;
  note: string | null;
  promptedBy: string | null;
  changes: string[];
  text: string;
};

export type RulebookRevisionInfo = {
  revision: string;
  updatedAt: string;
  note: string | null;
};

export type ProcessEvaluation = 'rules' | 'model';

export const EVALUATION_LABELS: Record<ProcessEvaluation, string> = {
  rules: 'Checked by rules (Deterministic)',
  model: 'Model’s judgement (Non-deterministic)',
};

export const EVALUATION_DESCRIPTIONS: Record<ProcessEvaluation, string> = {
  rules:
    'AI turns your instructions into formulas. A person approves each formula before use. Every run uses the approved formulas, so the same data gives the same result.',
  model:
    'AI reads your instructions and data each time it runs. A person reviews the result. The same data can give different results.',
};

export type ProcessSummary = {
  id: string;
  name: string;
  evaluation: ProcessEvaluation;
  schedule: ProcessSchedule;
  outputs: SystemLink[];
  instructions: InstructionsVersion & {
    previous: InstructionsVersion[];
  };
  steps?: ProcessStep[];
  analysis: ProcessAnalysis;
  itemNoun: string;
  rulebookRevisions?: RulebookRevisionInfo[];
  runs: ProcessRun[];
};
