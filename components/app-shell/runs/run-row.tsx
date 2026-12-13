'use client';

import ArrowRotateClockwise from 'blode-icons-react/icons/arrow-rotate-clockwise-filled';
import BoltFilled from 'blode-icons-react/icons/bolt-filled';
import Clock from 'blode-icons-react/icons/clock-filled';
import Cursor from 'blode-icons-react/icons/cursor-1-filled';
import * as m from 'motion/react-m';
import { AnimatePresence } from 'motion/react';
import { useReducedMotion } from '@/components/ui/reduced-motion';
import { Glyph } from '@/components/ui/glyph';
import { MorphingText } from '@/components/ui/morphing-text';
import { RunStatusIcon } from '@/components/ui/run-status-icon';
import { DURATION_STATE, EASE_OUT } from '@/lib/ui/motion';
import {
  outcomeMarker,
  runTone,
  toneVar,
} from '@/components/app-shell/markers';
import { isMockRunId } from './run-selection';
import {
  RUN_STATUS_LABELS,
  RUN_TRIGGER_LABELS,
  type ProcessRun,
  type RunStatus,
  type RunTrigger,
} from '@/lib/shell/model';
import { runDay, runStamp, runTime } from '@/lib/shell/run-time';

export function RunRow({
  run,
  noun,
  selected = run.current === true,
  onSelect,
  onIntent,
  stepName = (id) => id,
}: {
  run: ProcessRun;
  noun: string;
  selected?: boolean;
  onSelect?: () => void;
  onIntent?: () => void;
  stepName?: (id: string) => string;
}) {
  const tone = runTone[run.status];
  const activity = run.status === 'running' ? run.activity : undefined;
  const waitingAt = activity && !activity.working ? activity.at : null;
  const status = activity?.working
    ? 'Working'
    : waitingAt !== null
      ? `Your turn · ${stepName(waitingAt)}`
      : RUN_STATUS_LABELS[run.status];
  const mark: RunStatus = waitingAt !== null ? 'awaiting_review' : run.status;
  const mock = isMockRunId(run.id);
  const TriggerIcon = TRIGGER_ICON[run.trigger];
  const trigger = RUN_TRIGGER_LABELS[run.trigger];
  const stamp = runStamp(run.startedAt);
  const reduceMotion = useReducedMotion();

  return (
    <button
      type="button"
      className="sheet-row"
      onClick={onSelect}
      onPointerEnter={onIntent}
      onFocus={onIntent}
      aria-label={announce(run, noun, status, trigger, stamp, mock)}
      aria-pressed={onSelect ? selected : undefined}
      data-current={selected ? '' : undefined}
      data-run-id={run.id}
      data-run-status={run.status}
      aria-current={onSelect ? undefined : selected ? 'true' : undefined}
    >
      <span
        aria-hidden="true"
        className="sheet-row-day font-medium tabular-nums"
      >
        {runDay(run.startedAt)}
      </span>
      <span
        aria-hidden="true"
        className="sheet-row-status text-meta"
        style={{
          '--sheet-status': toneVar[tone],
        }}
      >
        <MorphingText text={status} />
        <span className="relative inline-flex size-4 flex-none items-center justify-center">
          <AnimatePresence mode="popLayout" initial={false}>
            <m.span
              key={mark}
              className="inline-flex items-center justify-center"
              initial={reduceMotion ? false : { opacity: 0, scale: 0.75 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={reduceMotion ? undefined : { opacity: 0, scale: 0.75 }}
              transition={{
                duration: reduceMotion ? 0 : DURATION_STATE,
                ease: EASE_OUT,
              }}
            >
              <RunStatusIcon status={mark} size={16} />
            </m.span>
          </AnimatePresence>
        </span>
      </span>
      <span aria-hidden="true" className="sheet-row-when">
        <TriggerIcon size={11} className="flex-none" />
        <span className="text-micro font-medium tracking-wider tabular-nums">
          {runTime(run.startedAt)}
        </span>
      </span>
      {mock && !run.counts.items ? (
        <span aria-hidden="true" className="sheet-mock-pill text-micro">
          <BoltFilled size={10} className="flex-none" />
          <span>Mock</span>
        </span>
      ) : (
        <Tally
          counts={run.counts}
          settled={SETTLED_WELL.has(run.status)}
          noun={noun}
        />
      )}
      {run.models ? (
        <span aria-hidden="true" className="sheet-row-models text-micro">
          {run.models.label}
          {run.models.ownRulebook ? ' · own rules' : ''}
        </span>
      ) : null}
    </button>
  );
}

const TRIGGER_ICON: Record<RunTrigger, typeof Clock> = {
  schedule: Clock,
  manual: Cursor,
  rerun: ArrowRotateClockwise,
};

const BLOCKING = [
  { key: 'blocked', outcome: 'held', severity: '0', label: 'blocked' },
  {
    key: 'needsDecision',
    outcome: 'needs_attention',
    severity: '1',
    label: 'need a decision',
  },
  { key: 'deferred', outcome: 'excluded', severity: '2', label: 'deferred' },
] as const;

const SETTLED_WELL = new Set<RunStatus>(['approved', 'completed']);

function Tally({
  counts,
  settled,
  noun,
}: {
  counts: ProcessRun['counts'];
  settled: boolean;
  noun: string;
}) {
  const segments = settled
    ? []
    : BLOCKING.map((entry) => ({ ...entry, value: counts[entry.key] })).filter(
        (entry): entry is (typeof BLOCKING)[number] & { value: number } =>
          Boolean(entry.value),
      );
  if (!counts.items) return null;

  return (
    <span aria-hidden="true" className="sheet-tally text-micro">
      {segments.map((entry) => {
        const marker = outcomeMarker[entry.outcome];
        return (
          <span
            key={entry.key}
            className="sheet-seg"
            data-severity={entry.severity}
          >
            <Glyph name={marker.glyph} size={8} />
            <span className="value">{entry.value}</span>
          </span>
        );
      })}
      <span className="sheet-seg sheet-seg-total font-semibold">
        {segments.length > 0 ? (
          <span className="sheet-total-label">of</span>
        ) : null}
        <span className="value sheet-total-lead">{counts.items}</span>
        {segments.length === 0 ? (
          <span className="sheet-total-label">
            {noun}
            {counts.items === 1 ? '' : 's'}
          </span>
        ) : null}
      </span>
    </span>
  );
}

function announce(
  run: ProcessRun,
  noun: string,
  status: string,
  trigger: string,
  stamp: string,
  mock: boolean,
): string {
  const parts = [
    `${run.counts.items} ${noun}${run.counts.items === 1 ? '' : 's'}`,
  ];
  for (const entry of BLOCKING) {
    const value = run.counts[entry.key];
    if (value) parts.push(`${value} ${entry.label}`);
  }
  if (run.progress) {
    parts.push(`step ${run.progress.at} of ${run.progress.of}`);
  }
  if (run.duration) parts.push(`took ${run.duration}`);
  if (run.decidedBy) parts.push(`decided by ${run.decidedBy}`);
  const prefix = mock ? 'Mock run. ' : '';
  const models = run.models
    ? ` ${run.models.label}${run.models.ownRulebook ? ', with its own rules' : ''}.`
    : '';
  return `${prefix}${status}. ${stamp}. ${trigger}.${models} ${parts.join(', ')}.`;
}
