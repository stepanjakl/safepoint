'use client';

import { useEffect, useId, useRef, useState, type Ref } from 'react';

import { DecisionButton } from '@/components/engine/decision-button';
import { Code, dateTime } from '@/components/engine/trial-parts';
import { Button } from '@/components/ui/button';
import { ChoiceGroup } from '@/components/ui/choice-group';
import {
  DATA_TABLE_BODY,
  DATA_TABLE_HEAD,
  DATA_TABLE_HEADING,
  DATA_TABLE_RULE,
  DATA_TABLE_RULE_ON,
  DataTable,
} from '@/components/ui/data-table';
import { Fold } from '@/components/ui/fold';
import { MORPH_WORDS_MS, MorphingText } from '@/components/ui/morphing-text';
import { Pill } from '@/components/ui/pill';
import { Select } from '@/components/ui/select';
import { cx } from '@/lib/ui/cx';
import type {
  DataProfile,
  ProfileColumn,
  ProfileState,
} from '@/lib/engine/types';
import { plural } from '@/lib/ui/plural';

const CHOOSABLE = ['whole_number', 'decimal', 'yes_no', 'text'] as const;
type Choosable = (typeof CHOOSABLE)[number];

const TYPE_WORDS: Record<string, string> = {
  key: 'Key',
  text: 'Text',
  whole_number: 'Whole number',
  decimal: 'Decimal',
  percent: 'Percentage',
  money: 'Money',
  date: 'Date',
  datetime: 'Date and time',
  weekday: 'Day of the week',
  time_of_day: 'Time of day',
  yes_no: 'Yes or no',
  one_of: 'One of a list',
};

const BLANK_CHOICES = [
  { value: 'skip', label: 'The rule doesn’t apply' },
  { value: 'fail', label: 'The rule fails' },
] as const;

const unanswered = (column: ProfileColumn) =>
  column.blanksSeen && column.blank === null;

export type ProfileChange =
  | { action: 'profile' }
  | { action: 'confirmProfile' }
  | {
      action: 'profileColumn';
      column: string;
      label?: string;
      type?: Choosable;
      blank?: 'skip' | 'fail';
    };

export function DataProfilePanel({
  state,
  busy,
  canRead,
  drafted,
  headingRef,
  className,
  onChange,
}: {
  state: ProfileState | null;
  className?: string;
  busy: boolean;
  canRead: boolean;
  drafted: boolean;
  headingRef?: Ref<HTMLHeadingElement>;
  onChange: (change: ProfileChange) => void;
}) {
  const headingId = useId();
  const confirmed = state?.state === 'confirmed';
  const [said, setSaid] = useState('');
  const [seen, setSeen] = useState(state?.state ?? null);
  if ((state?.state ?? null) !== seen) {
    setSeen(state?.state ?? null);
    setSaid(
      state?.state === 'confirmed'
        ? 'The data is confirmed.'
        : seen === 'confirmed' && state?.state === 'review'
          ? 'Changed: confirm the data again before it is used.'
          : '',
    );
  }
  return (
    <section
      aria-labelledby={headingId}
      className={cx(className, 'grid gap-3 p-4')}
    >
      <div className="flex flex-wrap items-center gap-2">
        <h4
          id={headingId}
          ref={headingRef}
          tabIndex={-1}
          className="text-dense font-semibold"
        >
          The data’s columns
        </h4>
        {state && state.state !== 'none' ? (
          <span className="ml-auto">
            <Pill tone={confirmed ? 'ready' : 'decision'}>
              {confirmed ? 'Confirmed' : 'Not confirmed'}
            </Pill>
          </span>
        ) : null}
      </div>
      <p className="text-dense text-muted max-w-prose">
        What each column holds, and what a blank cell means. Every rule is
        checked against this, so confirm it before the rules are drafted.
      </p>
      <p role="status" className="sr-only">
        {said}
      </p>
      {!state || state.state === 'none' ? (
        <Proposal
          proposed={state?.proposed ?? null}
          canRead={canRead}
          busy={busy}
          onKeep={() => onChange({ action: 'profile' })}
        />
      ) : (
        <Columns
          profile={state.profile}
          confirmed={confirmed}
          drafted={drafted}
          busy={busy}
          onChange={onChange}
        />
      )}
    </section>
  );
}

function Proposal({
  proposed,
  canRead,
  busy,
  onKeep,
}: {
  proposed: DataProfile | null;
  canRead: boolean;
  busy: boolean;
  onKeep: () => void;
}) {
  if (!proposed)
    return (
      <p className="text-dense text-muted">
        {canRead
          ? 'This read does not fit what the process reads, so its columns cannot be worked out. The Read step says why.'
          : 'Read the data first: the columns are worked out from it.'}
      </p>
    );
  const blanks = proposed.columns.filter((c) => c.blanksSeen).length;
  return (
    <div className="flex flex-wrap items-center gap-3">
      <p className="text-dense">
        {plural(proposed.columns.length, 'column')} in this read
        {blanks
          ? `, ${plural(blanks, 'column')} with blank cells to say the meaning of.`
          : '.'}
      </p>
      <Button
        size="medium"
        variant="primary"
        isDisabled={busy}
        onPress={onKeep}
      >
        Review the columns
      </Button>
    </div>
  );
}

function Columns({
  profile,
  confirmed,
  drafted,
  busy,
  onChange,
}: {
  profile: DataProfile;
  confirmed: boolean;
  drafted: boolean;
  busy: boolean;
  onChange: (change: ProfileChange) => void;
}) {
  const open = profile.columns.filter(unanswered);
  const rest = profile.columns.filter((c) => !unanswered(c));
  const restId = useId();
  const [showRest, setShowRest] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const answering = useRef(false);
  useEffect(() => {
    if (!answering.current) return;
    answering.current = false;
    const next =
      panel.current?.querySelector<HTMLElement>(
        '[data-unanswered] [role="group"] button',
      ) ?? panel.current?.querySelector<HTMLElement>('[data-confirm]');
    next?.focus();
  }, [profile.id]);
  const change = (request: ProfileChange) => {
    if (busy) return;
    if (request.action === 'profileColumn' && request.blank)
      answering.current = unanswered(
        profile.columns.find((c) => c.column === request.column)!,
      );
    onChange(request);
  };
  const card = (column: ProfileColumn) => (
    <ColumnRow key={column.column} column={column} onChange={change} />
  );
  return (
    <div ref={panel} className="grid gap-3">
      <p className="text-dense">
        <MorphingText
          text={
            confirmed
              ? `Confirmed ${dateTime(profile.confirmedAt!)}.${drafted ? '' : ' The rules can be drafted.'}`
              : open.length
                ? `${plural(open.length, 'column has', 'columns have')} blank cells with no meaning yet. Not confirmed.`
                : 'Every blank has a meaning. Not confirmed: confirm it to draft the rules.'
          }
          duration={MORPH_WORDS_MS}
        />
      </p>
      {open.length ? (
        <ul
          className="grid gap-2"
          aria-label="Columns that need an answer"
          data-unanswered=""
        >
          {open.map(card)}
        </ul>
      ) : null}
      <div className="grid gap-2">
        <div>
          <Button
            size="medium"
            aria-expanded={showRest}
            aria-controls={restId}
            onPress={() => setShowRest(!showRest)}
          >
            {showRest
              ? `Hide the ${open.length ? 'other ' : ''}columns`
              : `Show the ${open.length ? 'other ' : ''}${plural(rest.length, 'column')}`}
          </Button>
        </div>
        <Fold open={showRest} id={restId}>
          <ColumnTable
            name={open.length ? 'Other columns' : 'Columns'}
            columns={rest}
            onChange={change}
          />
        </Fold>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <DecisionButton
          decision="accept"
          data-confirm=""
          className="decision-morph-control"
          aria-disabled={confirmed || busy}
          onPress={() => {
            if (!confirmed) change({ action: 'confirmProfile' });
          }}
        >
          {confirmed ? 'Confirmed' : 'Confirm the data'}
        </DecisionButton>
        {!confirmed && open.length ? (
          <span className="text-meta text-muted">
            A rule reading an unanswered column can’t be accepted until it has
            an answer.
          </span>
        ) : null}
      </div>
    </div>
  );
}

function WordsField({
  column,
  id,
  ariaLabel,
  onChange,
}: {
  column: ProfileColumn;
  id?: string;
  ariaLabel?: string;
  onChange: (change: ProfileChange) => void;
}) {
  const [label, setLabel] = useState(column.label);
  const [kept, setKept] = useState(column.label);
  if (column.label !== kept) {
    setKept(column.label);
    setLabel(column.label);
  }
  const save = () => {
    const words = label.trim();
    if (words && words !== column.label)
      onChange({
        action: 'profileColumn',
        column: column.column,
        label: words,
      });
    else setLabel(column.label);
  };
  return (
    <input
      id={id}
      aria-label={ariaLabel}
      value={label}
      onChange={(event) => setLabel(event.target.value)}
      onBlur={save}
      onKeyDown={(event) => {
        if (event.key === 'Enter') event.currentTarget.blur();
        if (event.key === 'Escape') setLabel(column.label);
      }}
      className="field text-dense min-h-8 w-full px-3"
    />
  );
}

const typeWordsOf = (column: ProfileColumn) =>
  column.type
    ? (TYPE_WORDS[column.type.kind] ?? column.type.kind)
    : 'Not known: blank throughout';

function TypeSelect({
  column,
  id,
  ariaLabel,
  onChange,
}: {
  column: ProfileColumn;
  id?: string;
  ariaLabel?: string;
  onChange: (change: ProfileChange) => void;
}) {
  return (
    <Select
      id={id}
      aria-label={ariaLabel}
      size="medium"
      className="w-full"
      value={column.type?.kind ?? ''}
      onChange={(event) =>
        onChange({
          action: 'profileColumn',
          column: column.column,
          type: event.target.value as Choosable,
        })
      }
    >
      {column.type &&
      CHOOSABLE.includes(column.type.kind as Choosable) ? null : (
        <option value={column.type?.kind ?? ''} disabled>
          {typeWordsOf(column)}
        </option>
      )}
      {CHOOSABLE.map((kind) => (
        <option key={kind} value={kind}>
          {TYPE_WORDS[kind]}
        </option>
      ))}
    </Select>
  );
}

function ColumnRow({
  column,
  onChange,
}: {
  column: ProfileColumn;
  onChange: (change: ProfileChange) => void;
}) {
  const labelId = useId();
  const typeId = useId();
  return (
    <li className="bg-surface-inset rounded-control grid gap-2 p-3">
      <div className="flex flex-wrap items-end gap-3">
        <label htmlFor={labelId} className="grid min-w-48 flex-1 gap-1">
          <span className="text-meta text-muted">
            Called <Code>{column.column}</Code> in the data
          </span>
          <WordsField column={column} id={labelId} onChange={onChange} />
        </label>
        {column.origin === 'declared' ? (
          <p className="grid gap-1">
            <span className="text-meta text-muted">Type</span>
            <span className="text-dense">
              {typeWordsOf(column)}, set by the process
            </span>
          </p>
        ) : (
          <label htmlFor={typeId} className="grid gap-1">
            <span className="text-meta text-muted">Type</span>
            <TypeSelect column={column} id={typeId} onChange={onChange} />
          </label>
        )}
      </div>
      {column.blanksSeen ? (
        <div className="grid gap-1">
          <span className="text-meta text-muted">
            Where a cell is blank
            {column.blank === null ? ', which needs an answer' : ''}
          </span>
          <ChoiceGroup
            label={`Where ${column.label} is blank`}
            options={BLANK_CHOICES}
            value={column.blank}
            onChange={(blank) =>
              onChange({
                action: 'profileColumn',
                column: column.column,
                blank,
              })
            }
          />
        </div>
      ) : null}
    </li>
  );
}

const lookupOf = (column: ProfileColumn) => {
  const dot = column.column.indexOf('.');
  return dot > 0 ? column.column.slice(0, dot) : null;
};

function groupsOf(columns: ProfileColumn[]) {
  const groups: { lookup: string | null; columns: ProfileColumn[] }[] = [];
  for (const column of columns) {
    const lookup = lookupOf(column);
    const last = groups.at(-1);
    if (last && last.lookup === lookup) last.columns.push(column);
    else groups.push({ lookup, columns: [column] });
  }
  return groups;
}

const COLUMN_SPAN = 3;

function ColumnTable({
  name,
  columns,
  onChange,
}: {
  name: string;
  columns: ProfileColumn[];
  onChange: (change: ProfileChange) => void;
}) {
  return (
    <DataTable>
      <div className="min-w-0 overflow-x-auto">
        <table className={DATA_TABLE_BODY}>
          <caption className="sr-only">{name}</caption>
          <thead>
            <tr>
              <th
                scope="col"
                className={cx(DATA_TABLE_HEAD, 'pr-3 pl-4 text-left')}
              >
                In the data
              </th>
              <th scope="col" className={cx(DATA_TABLE_HEAD, 'pr-3 text-left')}>
                Words
              </th>
              <th
                scope="col"
                className={cx(DATA_TABLE_HEAD, 'w-56 pr-4 text-left')}
              >
                Type
              </th>
            </tr>
          </thead>
          {groupsOf(columns).map((group) => (
            <tbody key={group.lookup ?? ''}>
              {group.lookup ? (
                <tr>
                  <th
                    scope="rowgroup"
                    colSpan={COLUMN_SPAN}
                    className={cx(
                      DATA_TABLE_HEADING,
                      'border-raised-ring border-b-section px-4 py-2 text-left',
                    )}
                  >
                    {group.lookup}
                  </th>
                </tr>
              ) : null}
              {group.columns.map((column, index) => (
                <TableRow
                  key={column.column}
                  column={column}
                  shown={
                    group.lookup
                      ? column.column.slice(group.lookup.length + 1)
                      : column.column
                  }
                  ruled={index > 0}
                  onChange={onChange}
                />
              ))}
            </tbody>
          ))}
        </table>
      </div>
    </DataTable>
  );
}

function TableRow({
  column,
  shown,
  ruled,
  onChange,
}: {
  column: ProfileColumn;
  shown: string;
  ruled: boolean;
  onChange: (change: ProfileChange) => void;
}) {
  const edge = cx(column.blanksSeen ? 'pt-1.5' : 'py-1.5');
  return (
    <>
      <tr>
        <th
          scope="row"
          className={cx(
            edge,
            'pr-3 pl-4 text-left font-normal whitespace-nowrap',
            ruled && DATA_TABLE_RULE,
          )}
        >
          <Code>{shown}</Code>
        </th>
        <td className={cx(edge, 'pr-3', ruled && DATA_TABLE_RULE_ON)}>
          <WordsField
            column={column}
            ariaLabel={`Words for ${column.column}`}
            onChange={onChange}
          />
        </td>
        <td className={cx(edge, 'pr-4', ruled && DATA_TABLE_RULE_ON)}>
          {column.origin === 'declared' ? (
            <span className="text-meta">
              {typeWordsOf(column)}, set by the process
            </span>
          ) : (
            <TypeSelect
              column={column}
              ariaLabel={`Type of ${column.column}`}
              onChange={onChange}
            />
          )}
        </td>
      </tr>
      {column.blanksSeen ? (
        <tr>
          <td />
          <td colSpan={COLUMN_SPAN - 1} className="pr-4 pb-1.5">
            <label className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="text-meta text-muted">
                Where a cell is blank
              </span>
              <Select
                aria-label={`Where ${column.column} is blank`}
                size="medium"
                value={column.blank ?? ''}
                onChange={(event) =>
                  onChange({
                    action: 'profileColumn',
                    column: column.column,
                    blank: event.target.value as 'skip' | 'fail',
                  })
                }
              >
                {BLANK_CHOICES.map((choice) => (
                  <option key={choice.value} value={choice.value}>
                    {choice.label}
                  </option>
                ))}
              </Select>
            </label>
          </td>
        </tr>
      ) : null}
    </>
  );
}
