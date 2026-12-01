'use client';

import ArrowUpRight from 'blode-icons-react/icons/arrow-up-right';
import { motion } from 'motion/react';
import {
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
  type RefObject,
} from 'react';
import { Tab, TabList, TabPanel, Tabs } from 'react-aria-components';
import {
  DISPOSITION_LABELS,
  severityRank,
  type Disposition,
  type Effect,
  type ReleasePlan,
} from '@/lib/prototype/review/plan-contract';
import {
  barSegments,
  bucketRows,
  effectsByDisposition,
  evaluationCounts,
  nonEmptyDispositions,
  totalOf,
  type ReasonRollUp,
} from '@/lib/prototype/review/plan-derivations';
import { Glyph } from '@/components/ui/glyph';
import { cx } from '@/lib/ui/cx';
import { useSwap } from '@/components/ui/swap';
import { formatScalar } from './delta';
import { dispositionGlyph } from './markers';

const PILL_SHAPE =
  'control-wash inline-flex cursor-pointer items-center gap-1.5 rounded-full px-2.5 py-1 text-dense font-medium whitespace-nowrap [&_.value]:[font-weight:550]';
const PILL = cx(
  PILL_SHAPE,
  'bg-severity-pill text-severity-pill-ink data-[hovered]:not-data-[selected]:bg-severity-pill-hover data-[hovered]:not-data-[selected]:text-severity-pill-strong data-[focus-visible]:not-data-[selected]:bg-severity-pill-hover data-[focus-visible]:not-data-[selected]:text-severity-pill-strong data-[selected]:bg-severity-solid data-[selected]:text-severity-on-solid',
);

export const CARD_HEAD = 'rule-below p-6 @max-card:p-4';

const LIST =
  'release-list grid grid-cols-[minmax(0,1fr)_auto_auto] gap-x-3 @max-card:grid-cols-[minmax(0,1fr)_auto]';
const ROW = 'col-span-full grid grid-cols-subgrid';
const ROW_BUTTON =
  'release-row group/row control-wash hover:bg-row-hover focus-visible:bg-row-hover col-span-full grid w-full cursor-pointer grid-cols-subgrid items-center gap-y-1 px-6 py-3 text-left text-dense @max-card:px-4';
const ROW_SUBJECT = 'release-row-subject col-start-1 row-start-1 truncate';
const ROW_REASON =
  'release-row-trail-wide text-severity-ink col-start-2 row-start-1 justify-self-end text-meta data-[alone]:col-span-2 @max-card:col-start-1 @max-card:row-start-2 @max-card:justify-self-start @max-card:data-[alone]:col-span-1';
const ROW_COUNT =
  'release-row-pill release-row-trail col-start-3 row-start-1 @max-card:col-start-2';
const PILL_LEAD = 'release-row-pill-lead value';
const QUIET = 'text-muted-strong';
const MORE_ROW =
  'release-row group/row control-wash hover:bg-row-hover focus-visible:bg-row-hover border-floating-ring shadow-separator-bottom-solid grid w-full cursor-pointer items-center border-b px-6 py-3 text-left text-dense @max-card:px-4';
const ARROW = 'release-row-arrow';
const rowStyle = (
  index: number,
): CSSProperties & { '--release-bucket-row-index': number } => ({
  '--release-bucket-row-index': index,
});

export type OpenReview = (disposition?: Disposition, itemId?: string) => void;

export function nounFor(plan: ReleasePlan, count: number) {
  return count === 1 ? plan.noun.one : plan.noun.other;
}

export function Buckets({
  plan,
  counts,
  onOpen,
  lead,
  seen,
}: {
  plan: ReleasePlan;
  counts: ReturnType<typeof evaluationCounts>;
  onOpen: OpenReview;
  seen?: ReadonlySet<string>;
  lead: ReactNode;
}) {
  const order = nonEmptyDispositions(counts);
  const total = totalOf(counts);
  const [selected, setSelected] = useState<Disposition>(order[0]!);
  const { shown, layer, entering } = useSwap(selected, () => 'fade');
  const rows = useRef<HTMLDivElement>(null);
  const height = useMeasuredHeight(rows);

  return (
    <Tabs
      selectedKey={selected}
      onSelectionChange={(key) => setSelected(key as Disposition)}
    >
      <div className={CARD_HEAD}>
        {lead}
        <BucketBar counts={counts} selected={selected} className="mt-5" />
        <TabList
          className="mt-4 flex flex-wrap gap-1.5"
          aria-label="Filter by disposition"
        >
          {order.map((disposition) => (
            <Tab
              key={disposition}
              id={disposition}
              className={PILL}
              data-severity={severityRank(disposition)}
            >
              <Glyph name={dispositionGlyph[disposition]} size={8} />
              <span className="value">{counts[disposition]}</span>
              {DISPOSITION_LABELS[disposition].toLowerCase()}
            </Tab>
          ))}
        </TabList>
      </div>
      <div
        className="overflow-clip transition-[height] duration-(--duration-pane) ease-out"
        style={{ height }}
      >
        <div ref={rows}>
          {order.map((disposition) => (
            <TabPanel
              key={disposition}
              id={disposition}
              className="outline-none"
            >
              <motion.div
                key={shown}
                {...layer}
                className="release-bucket-swap"
                data-swap-entering={entering || undefined}
              >
                <BucketPanel
                  plan={plan}
                  disposition={shown}
                  onOpen={onOpen}
                  seen={seen}
                />
              </motion.div>
            </TabPanel>
          ))}
        </div>
      </div>
      <p className="sr-only">
        {total} {nounFor(plan, total)} evaluated.
      </p>
    </Tabs>
  );
}

function BucketBar({
  counts,
  selected,
  className,
}: {
  counts: ReturnType<typeof evaluationCounts>;
  selected: Disposition;
  className?: string;
}) {
  return (
    <div
      className={cx('flex h-2.5 items-center gap-0.5', className)}
      aria-hidden="true"
    >
      {barSegments(counts).map((segment) => (
        <span
          key={segment.disposition}
          className="release-bucket-bar h-1.5 min-w-2 transition-[flex-grow,height,background-color] duration-(--duration-row) ease-out first:rounded-l-full last:rounded-r-full data-[active]:h-2.5"
          data-severity={severityRank(segment.disposition)}
          data-active={segment.disposition === selected || undefined}
          style={{
            flexGrow:
              segment.disposition === selected
                ? segment.count * 1.2
                : segment.count,
          }}
        />
      ))}
    </div>
  );
}

function useMeasuredHeight(ref: RefObject<HTMLElement | null>) {
  const [height, setHeight] = useState<number>();
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) =>
      setHeight(entry!.borderBoxSize[0]!.blockSize),
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref]);
  return height;
}

function BucketPanel({
  plan,
  disposition,
  onOpen,
  seen,
}: {
  plan: ReleasePlan;
  disposition: Disposition;
  onOpen: OpenReview;
  seen?: ReadonlySet<string>;
}) {
  const effects = effectsByDisposition(plan.effects, disposition);
  const rows = bucketRows(effects, plan.reasons);
  const reasonLabels = new Map(
    plan.reasons.map((reason) => [reason.key, reason.label]),
  );

  return (
    <>
      <ul className={LIST}>
        {rows.kind === 'items'
          ? rows.items.map((effect, index) => (
              <EffectRow
                key={effect.id}
                effect={effect}
                index={index}
                seen={seen?.has(effect.id) ?? false}
                reasonLabel={
                  effect.reasonKey
                    ? (reasonLabels.get(effect.reasonKey) ?? null)
                    : null
                }
                onOpen={() => onOpen(disposition, effect.id)}
              />
            ))
          : rows.reasons.map((row, index) => (
              <ReasonRow
                key={row.key}
                plan={plan}
                row={row}
                index={index}
                onOpen={() => onOpen(disposition)}
              />
            ))}
      </ul>
      {rows.hidden > 0 ? (
        <button
          type="button"
          className={cx(MORE_ROW, 'text-muted hover:text-primary')}
          style={rowStyle(
            rows.kind === 'items' ? rows.items.length : rows.reasons.length,
          )}
          onClick={() => onOpen(disposition)}
        >
          <span>and {rows.hidden} more</span>
          <span aria-hidden="true" className={ARROW}>
            <ArrowUpRight size={14} strokeWidth={2} />
          </span>
          <span className="sr-only">
            {' '}
            — open the review filtered to{' '}
            {DISPOSITION_LABELS[disposition].toLowerCase()}
          </span>
        </button>
      ) : null}
    </>
  );
}

function EffectRow({
  effect,
  index,
  seen,
  reasonLabel,
  onOpen,
}: {
  effect: Effect;
  index: number;
  seen: boolean;
  reasonLabel: string | null;
  onOpen: () => void;
}) {
  const changes = effect.deltas.length;
  const reason = [reasonLabel, effect.requiresApproval && 'Needs approval']
    .filter(Boolean)
    .join(' · ');
  return (
    <li
      className={ROW}
      data-severity={severityRank(effect.disposition)}
      style={rowStyle(index)}
    >
      <button
        type="button"
        className={ROW_BUTTON}
        data-seen={seen || undefined}
        onClick={onOpen}
      >
        <span className={ROW_SUBJECT}>{effect.subject}</span>
        {reason ? (
          <span
            className={ROW_REASON}
            data-alone={changes > 0 ? undefined : ''}
          >
            {reason}
          </span>
        ) : null}
        {changes > 0 ? <ChangePill deltas={effect.deltas} /> : null}
        <span aria-hidden="true" className={ARROW}>
          <ArrowUpRight size={14} strokeWidth={2} />
        </span>
        <span className="sr-only">Open in review</span>
      </button>
    </li>
  );
}

function ChangePill({ deltas }: { deltas: Effect['deltas'] }) {
  const only = deltas.length === 1 ? deltas[0]! : null;
  const pair =
    only?.kind === 'scalar'
      ? {
          before:
            only.before === null
              ? null
              : formatScalar(only.before, only.display),
          after: formatScalar(only.after, only.display),
        }
      : only?.kind === 'categorical'
        ? { before: only.before, after: only.after }
        : null;
  if (!only || !pair) {
    return (
      <span className={ROW_COUNT}>
        <span className={PILL_LEAD}>{deltas.length}</span>
        <span className={QUIET}>
          {deltas.length === 1 ? 'change' : 'changes'}
        </span>
      </span>
    );
  }
  const figure = only.kind === 'scalar';
  return (
    <span className={ROW_COUNT}>
      <span className={cx(QUIET, figure && 'value', 'text-right')}>
        <span className="sr-only">{only.label}: </span>
        {pair.before === null ? (
          <>
            <span aria-hidden="true">—</span>
            <span className="sr-only">not observed</span>
          </>
        ) : (
          pair.before
        )}
        <span aria-hidden="true"> →</span>
        <span className="sr-only"> changes to </span>
      </span>
      <span className={cx('release-row-pill-lead', figure && 'value')}>
        {pair.after}
      </span>
    </span>
  );
}

function ReasonRow({
  plan,
  row,
  index,
  onOpen,
}: {
  plan: ReleasePlan;
  row: ReasonRollUp;
  index: number;
  onOpen: () => void;
}) {
  return (
    <li className={ROW} style={rowStyle(index)}>
      <button type="button" className={ROW_BUTTON} onClick={onOpen}>
        <span className={cx(ROW_SUBJECT, 'text-muted-strong')}>
          {row.label}
        </span>
        <span className={ROW_COUNT}>
          <span className={PILL_LEAD}>{row.count}</span>
          <span className={QUIET}>{nounFor(plan, row.count)}</span>
        </span>
        <span aria-hidden="true" className={ARROW}>
          <ArrowUpRight size={14} strokeWidth={2} />
        </span>
        <span className="sr-only">Open in review</span>
      </button>
    </li>
  );
}
