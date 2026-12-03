'use client';

import {
  labelDate,
  useInstructions,
} from '@/components/app-shell/instructions/instructions-store';
import ArrowUpRight from 'blode-icons-react/icons/arrow-up-right';
import ShieldCheck from 'blode-icons-react/icons/shield-check-3-filled';
import Lab from 'blode-icons-react/icons/lab-filled';
import { RunRow } from './run-row';
import { AlertBox } from '@/components/ui/alert-box';
import { Button } from '@/components/ui/button';
import { Reveal } from '@/components/ui/reveal';
import { Tooltip } from '@/components/ui/tooltip';
import { useEdgeScroll } from '@/components/ui/edge-scroll';
import { useRunSelection } from './run-selection';
import type { ProcessSummary } from '@/lib/shell/model';

export function RunsList({
  process,
  onShowVersion,
  onShowRules,
}: {
  process: ProcessSummary;
  onShowVersion?: (version: string) => void;
  onShowRules?: () => void;
}) {
  const { versions } = useInstructions(process.id, process.instructions);
  const selection = useRunSelection();
  const strip = useEdgeScroll<HTMLOListElement>();
  const runs = selection?.runs ?? process.runs;
  const published = new Map(
    versions.map((entry) => [entry.version, labelDate(entry.updatedLabel)]),
  );
  const revised = new Map(
    (process.rulebookRevisions ?? []).map((entry) => [
      entry.revision,
      labelDate(entry.updatedAt),
    ]),
  );

  return (
    <>
      {selection?.startError ? (
        <div className="px-3 pt-2">
          <AlertBox size="compact">{selection.startError}</AlertBox>
        </div>
      ) : null}
      <Reveal show={Boolean(selection?.listError)}>
        {selection?.listError ? (
          <div className="px-3 pt-2">
            <AlertBox
              size="compact"
              title="Could not load the runs"
              action={
                <Button size="small" onPress={selection.reloadList}>
                  Try again
                </Button>
              }
            >
              {selection.listError}
            </AlertBox>
          </div>
        ) : null}
      </Reveal>
      <ol ref={strip} className="sheet-list edge-scroll">
        {runs.map((run, index) => {
          const older = runs[index + 1];
          const changes: Change[] = [];
          if (older && older.instructionsVersion !== run.instructionsVersion)
            changes.push({
              kind: 'instructions',
              from: older.instructionsVersion,
              to: run.instructionsVersion,
              on: published.get(run.instructionsVersion),
              open:
                onShowVersion && (() => onShowVersion(run.instructionsVersion)),
            });
          if (
            older?.rulebookRevision &&
            run.rulebookRevision &&
            older.rulebookRevision !== run.rulebookRevision
          )
            changes.push({
              kind: 'rules',
              from: older.rulebookRevision,
              to: run.rulebookRevision,
              on: revised.get(run.rulebookRevision),
              open: onShowRules,
            });
          const arriving = run.id === selection?.arriving;
          return (
            <Reveal
              key={run.id}
              as="li"
              show
              className={arriving ? 'transition-none' : undefined}
              enterOnMount={arriving}
              onEntered={
                arriving ? () => selection?.finishArrival(run.id) : undefined
              }
            >
              <RunRow
                run={run}
                noun={process.itemNoun}
                selected={run.id === selection?.selected}
                onSelect={
                  selection ? () => selection.select(run.id) : undefined
                }
                onIntent={() => selection?.prefetch?.(run.id)}
                stepName={(id) =>
                  process.steps?.find((step) => step.id === id)?.name ?? id
                }
              />
              {changes.length ? (
                <Boundary
                  changes={changes}
                  year={new Date(run.startedAt).getFullYear()}
                />
              ) : null}
            </Reveal>
          );
        })}
      </ol>
    </>
  );
}

type Change = {
  kind: 'instructions' | 'rules';
  from: string;
  to: string;
  on: string | undefined;
  open?: () => void;
};

const KINDS = {
  instructions: { Icon: Lab, noun: 'Instructions' },
  rules: { Icon: ShieldCheck, noun: 'Rules' },
} as const;

const name = (value: string) => value.toUpperCase();

function dated(changes: Change[], year: number) {
  const latest = changes
    .filter((change) => change.on)
    .sort((a, b) => Date.parse(b.on!) - Date.parse(a.on!))[0]?.on;
  const parts = latest?.split(' ');
  if (!parts || parts.length < 2) return latest;
  const [day, month, label] = parts;
  return label && Number(label) !== year
    ? `${month} ${day} ${label}`
    : `${month} ${day}`;
}

function Boundary({ changes, year }: { changes: Change[]; year: number }) {
  const on = dated(changes, year);
  return (
    <div className="sheet-break">
      {on ? <span className="sheet-break-date value">{on}</span> : null}
      <div className="sheet-break-pills">
        {changes.map((change) => (
          <ChangePill key={change.kind} change={change} />
        ))}
      </div>
    </div>
  );
}

function ChangePill({ change }: { change: Change }) {
  const { Icon, noun } = KINDS[change.kind];
  const label = `${noun} changed from ${name(change.from)} to ${name(change.to)}${change.on ? `, ${change.on}` : ''}`;
  const content = (
    <>
      <Icon aria-hidden size={14} className="flex-none" />
      <span className="sheet-break-chip">
        {name(change.to)}
        {change.open ? (
          <ArrowUpRight
            aria-hidden
            size={10}
            strokeWidth={2.5}
            className="sheet-break-arrow"
          />
        ) : null}
      </span>
    </>
  );
  return (
    <Tooltip
      label={`${noun} changed`}
      description={`${name(change.from)} → ${name(change.to)}`}
    >
      {change.open ? (
        <button
          type="button"
          className="sheet-break-pill"
          onClick={change.open}
          aria-label={label}
        >
          {content}
        </button>
      ) : (
        <span role="img" className="sheet-break-pill" aria-label={label}>
          {content}
        </span>
      )}
    </Tooltip>
  );
}
