'use client';

import {
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react';
import Pencil from 'blode-icons-react/icons/pencil-2-filled';
import { Button } from '@/components/ui/button';
import { Glyph } from '@/components/ui/glyph';
import { cx } from '@/lib/ui/cx';
import {
  DISPOSITIONS,
  DISPOSITION_LABELS,
  severityRank,
  type Disposition,
  type Effect,
  type ReleasePlan,
} from '@/lib/prototype/review/plan-contract';
import {
  evaluationCounts,
  planState,
} from '@/lib/prototype/review/plan-derivations';
import {
  reviewEffects,
  reviewPage,
  type ReviewFilter,
} from '@/lib/prototype/review/review-navigation';
import { dispositionGlyph } from './markers';
import { AttentionLine, StaleRow } from './release-card';
import { FilterTabs, type FilterTab } from '@/components/ui/filter-tabs';

const SHORT_LABELS: Record<Disposition, string> = {
  blocked: 'Blocked',
  needs_decision: 'Decision',
  deferred: 'Deferred',
  will_apply: 'Ready',
};

const GROUP_HEAD =
  'review-group-head readout text-muted border-floating-ring bg-surface-inset sticky top-0 z-3 flex h-sheet-head items-center gap-2 border-b-section px-5 [font-weight:var(--sp-mono-weight-strong)]';
const LIST = 'release-list';
const ROW =
  'release-row group/row control-wash hover:bg-row-hover focus-visible:bg-row-hover aria-expanded:bg-surface-selected grid w-full cursor-pointer grid-cols-[minmax(0,max-content)_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 px-5 py-2.5 text-left';
const ROW_SUBJECT =
  'release-row-subject text-dense col-start-1 row-start-1 truncate';
const ROW_REASON =
  'text-severity-ink group-aria-expanded/row:text-severity-strong col-start-2 row-start-1 control-wash truncate text-right text-meta [font-weight:450]';
const ROW_CHANGE =
  'review-row-count value text-muted-strong group-hover/row:text-primary group-focus-visible/row:text-primary group-aria-expanded/row:text-primary control-wash col-start-3 row-start-1 inline-flex items-center justify-end gap-1 text-meta';
const ROW_FAILURE = 'text-state-blocked col-span-full text-meta';

export function ReviewQueue({
  plan,
  filter,
  onFilterChange,
  openId,
  seen,
  onOpen,
  anchorId,
  onPage,
}: {
  plan: ReleasePlan;
  filter: ReviewFilter;
  onFilterChange: (filter: ReviewFilter) => void;
  openId: string | null;
  seen?: ReadonlySet<string>;
  onOpen: (id: string) => void;
  anchorId: string | null;
  onPage: (id: string) => void;
}) {
  const id = useId();
  const [announcement, setAnnouncement] = useState('');
  const counts = evaluationCounts(plan.effects);
  const reasonLabels = useMemo(
    () => new Map(plan.reasons.map((reason) => [reason.key, reason.label])),
    [plan.reasons],
  );
  const failures = new Map(
    plan.status.kind === 'partially_applied'
      ? plan.status.failures.map((failure) => [
          failure.effectId,
          failure.reason,
        ])
      : [],
  );
  const visible = reviewEffects(plan, filter);
  const pagination = reviewPage(visible, anchorId ?? '');

  const filters: FilterTab<ReviewFilter>[] = [
    {
      key: 'all',
      short: 'All',
      label: `All ${plan.noun.other}`,
      count: plan.effects.length,
    },
    ...DISPOSITIONS.filter((disposition) => counts[disposition] > 0).map(
      (disposition) => ({
        key: disposition as ReviewFilter,
        short: SHORT_LABELS[disposition],
        label: DISPOSITION_LABELS[disposition],
        count: counts[disposition],
        severity: severityRank(disposition),
      }),
    ),
    ...(failures.size
      ? [
          {
            key: 'failures' as ReviewFilter,
            short: 'Failures',
            label: 'Failures',
            count: failures.size,
            severity: severityRank('blocked'),
          },
        ]
      : []),
  ];

  const chooseFilter = (next: ReviewFilter) => {
    const entry = filters.find((candidate) => candidate.key === next);
    onFilterChange(next);
    setAnnouncement(
      `${reviewEffects(plan, next).length} shown. ${entry?.label ?? ''}.`,
    );
  };
  const changePage = (direction: number) => {
    const next = visible[pagination.start + direction * pagination.size];
    if (!next) return;
    onPage(next.id);
    setAnnouncement(
      `Page ${pagination.page + direction + 1} of ${pagination.totalPages}.`,
    );
  };
  const list = useRef<HTMLDivElement>(null);
  const [spied, setSpied] = useState<ReviewFilter | null>(null);
  const [scrolling, setScrolling] = useState(false);
  const scrollIdle = useRef<number | null>(null);
  useEffect(
    () => () => {
      if (scrollIdle.current !== null) window.clearTimeout(scrollIdle.current);
    },
    [],
  );
  const spy = () => {
    const scroller = list.current;
    if (!scroller || filter !== 'all' || scroller.scrollTop <= 0) {
      setSpied(null);
      return;
    }
    let current: ReviewFilter | null = null;
    for (const section of scroller.querySelectorAll<HTMLElement>(
      '[data-group]',
    )) {
      if (section.offsetTop <= scroller.scrollTop + 1)
        current =
          DISPOSITIONS.find(
            (disposition) => disposition === section.dataset.group,
          ) ?? null;
    }
    setSpied(current);
  };
  useLayoutEffect(spy);
  const onScroll = () => {
    setScrolling(true);
    if (scrollIdle.current !== null) window.clearTimeout(scrollIdle.current);
    scrollIdle.current = window.setTimeout(() => {
      setScrolling(false);
      scrollIdle.current = null;
    }, 120);
    spy();
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey)
      return;
    const target = event.target as HTMLElement;
    if (target.closest('input, textarea, [contenteditable="true"]')) return;
    const entry = filters[Number(event.key) - 1];
    if (!/^[1-9]$/.test(event.key) || !entry) return;
    event.preventDefault();
    if (entry.key !== filter) chooseFilter(entry.key);
  };

  return (
    <div className="contents" onKeyDown={onKeyDown}>
      <div className="rule-below shrink-0 px-5 pt-4 pb-5">
        <div className="contain-inline-size">
          <StaleRow plan={plan} />
          <p
            className={cx(
              'text-dense [font-weight:550] text-pretty',
              planState(plan) === 'fully_blocked' && 'text-state-blocked',
            )}
          >
            <AttentionLine counts={counts} noun={plan.noun} />
          </p>
        </div>
        <FilterTabs
          tabs={filters}
          selected={filter}
          spied={spied}
          scrolling={scrolling}
          onChange={chooseFilter}
          className="mt-3"
          numberShortcuts
        />
      </div>

      <div
        ref={list}
        onScroll={onScroll}
        className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain contain-inline-size"
      >
        {visible.length === 0 ? (
          <p className="text-muted text-dense p-5">
            No {plan.noun.other} in this group.
          </p>
        ) : null}
        {DISPOSITIONS.map((disposition) => {
          const items = pagination.items.filter(
            (effect) => effect.disposition === disposition,
          );
          if (!items.length) return null;
          const headId = `${id}-${disposition}`;
          return (
            <section
              key={disposition}
              aria-labelledby={headId}
              data-group={disposition}
            >
              <h3
                id={headId}
                className={GROUP_HEAD}
                data-severity={severityRank(disposition)}
              >
                <span className="text-severity-ink flex" aria-hidden="true">
                  <Glyph name={dispositionGlyph[disposition]} size={8} />
                </span>
                {DISPOSITION_LABELS[disposition]}
              </h3>
              <ul className={LIST} data-inset="drawer">
                {items.map((effect) => (
                  <QueueRow
                    key={effect.id}
                    effect={effect}
                    reason={
                      effect.reasonKey
                        ? (reasonLabels.get(effect.reasonKey) ??
                          effect.reasonKey)
                        : null
                    }
                    failure={failures.get(effect.id) ?? null}
                    open={openId === effect.id}
                    seen={seen?.has(effect.id) ?? false}
                    onOpen={() => onOpen(effect.id)}
                  />
                ))}
              </ul>
            </section>
          );
        })}
      </div>

      {pagination.totalPages > 1 ? (
        <nav
          className="rule-above text-muted text-meta flex shrink-0 items-center justify-between gap-2 px-5 py-3 contain-inline-size"
          aria-label="Review pages"
        >
          <Button
            isDisabled={pagination.page === 0}
            onPress={() => changePage(-1)}
          >
            Previous page
          </Button>
          <span>
            <span className="value">
              {pagination.start + 1}–
              {pagination.start + pagination.items.length}
            </span>{' '}
            of <span className="value">{visible.length}</span>
          </span>
          <Button
            isDisabled={pagination.page + 1 === pagination.totalPages}
            onPress={() => changePage(1)}
          >
            Next page
          </Button>
        </nav>
      ) : null}
      <p className="sr-only" role="status">
        {announcement}
      </p>
    </div>
  );
}

function QueueRow({
  effect,
  reason,
  failure,
  open,
  seen,
  onOpen,
}: {
  effect: Effect;
  reason: string | null;
  failure: string | null;
  open: boolean;
  seen: boolean;
  onOpen: () => void;
}) {
  const changes = effect.deltas.length;
  const why = [reason, effect.requiresApproval && 'Needs approval']
    .filter(Boolean)
    .join(' · ');
  return (
    <li>
      <button
        type="button"
        className={ROW}
        data-severity={severityRank(effect.disposition)}
        data-seen={seen || undefined}
        aria-expanded={open}
        onClick={onOpen}
      >
        <span className={ROW_SUBJECT}>{effect.subject}</span>
        {why ? <span className={ROW_REASON}>{why}</span> : null}
        <span className={ROW_CHANGE}>
          {changes ? (
            <>
              <Pencil
                aria-hidden
                size={12}
                className="text-muted-soft group-hover/row:text-muted group-focus-visible/row:text-muted group-aria-expanded/row:text-muted flex-none transition-colors duration-(--duration-state) ease-out"
              />
              {changes}
              <span className="sr-only">
                {changes === 1 ? ' change' : ' changes'}
              </span>
            </>
          ) : null}
        </span>
        {failure ? (
          <span className={ROW_FAILURE}>Application failed: {failure}</span>
        ) : null}
      </button>
    </li>
  );
}
