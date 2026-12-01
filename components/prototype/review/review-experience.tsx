'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  DrawerAside,
  type AsideLayer,
} from '@/components/app-shell/drawer-aside';
import {
  DRAWER_ASIDE_WIDTH,
  DrawerOverlay,
  DrawerPanels,
} from '@/components/app-shell/drawer-overlay';
import { useAsidePanel } from '@/components/app-shell/use-aside-panel';
import type { LoadReviewDetail } from '@/lib/prototype/review/contracts';
import type {
  Disposition,
  ReleasePlan,
} from '@/lib/prototype/review/plan-contract';
import type { ReviewProgress } from '@/lib/prototype/review/plan-derivations';
import {
  reviewEffects,
  type ReviewFilter,
} from '@/lib/prototype/review/review-navigation';
import { ReleaseCard } from './release-card';
import { reviewItemLayer } from './review-item-aside';
import { ReviewQueue } from './review-queue';
import { useReviewDetailCache } from './use-review-detail';

export type ReviewOpenRequest = {
  key: number;
  filter: Disposition | 'all';
  itemId?: string;
};

type Opening = { key: number; filter?: ReviewFilter; itemId?: string };

const filterKey = (plan: ReleasePlan) =>
  `safepoint.review-filter.v1.${plan.id}.${plan.revision}`;
function rememberedFilter(plan: ReleasePlan): ReviewFilter | null {
  try {
    const value = localStorage.getItem(filterKey(plan));
    return value && reviewEffects(plan, value as ReviewFilter).length
      ? (value as ReviewFilter)
      : null;
  } catch {
    return null;
  }
}
function rememberFilter(plan: ReleasePlan, filter: ReviewFilter) {
  try {
    localStorage.setItem(filterKey(plan), filter);
  } catch {}
}

export function ReviewExperience({
  plan,
  progress,
  loadDetail,
  initialItemId,
  onCommit,
  openRequest,
}: {
  plan: ReleasePlan;
  progress?: ReviewProgress;
  loadDetail: LoadReviewDetail;
  initialItemId?: string;
  onCommit?: () => void;
  openRequest?: ReviewOpenRequest | null;
}) {
  const [opening, setOpening] = useState<Opening | null>(null);
  const [isOpen, setOpen] = useState(false);
  const open = (filter?: ReviewFilter, itemId?: string) => {
    setOpening({ key: (opening?.key ?? 0) + 1, filter, itemId });
    setOpen(true);
  };
  const [answered, setAnswered] = useState(openRequest?.key);
  if (openRequest && openRequest.key !== answered) {
    setAnswered(openRequest.key);
    open(openRequest.filter, openRequest.itemId);
  }
  const cache = useReviewDetailCache();
  const [seen, setSeen] = useState<ReadonlySet<string>>(() => new Set());
  const markSeen = useCallback(
    (id: string) =>
      setSeen((was) => (was.has(id) ? was : new Set(was).add(id))),
    [],
  );

  return (
    <>
      <ReleaseCard
        plan={plan}
        progress={progress}
        onCommit={onCommit}
        seen={seen}
        onOpen={(disposition, itemId) => open(disposition, itemId)}
      />
      {opening ? (
        <DrawerOverlay isOpen={isOpen} onOpenChange={setOpen}>
          <ReviewSession
            key={JSON.stringify([opening.key, plan.id, plan.revision])}
            plan={plan}
            loadDetail={loadDetail}
            cache={cache}
            seen={seen}
            onSeen={markSeen}
            initialFilter={opening.filter}
            initialItemId={opening.itemId ?? initialItemId}
          />
        </DrawerOverlay>
      ) : null}
    </>
  );
}

function ReviewSession({
  plan,
  loadDetail,
  cache,
  seen,
  onSeen,
  initialFilter,
  initialItemId,
}: {
  plan: ReleasePlan;
  loadDetail: LoadReviewDetail;
  cache: ReturnType<typeof useReviewDetailCache>;
  seen: ReadonlySet<string>;
  onSeen: (id: string) => void;
  initialFilter?: ReviewFilter;
  initialItemId?: string;
}) {
  const [filter, setFilter] = useState<ReviewFilter>(() => {
    if (initialFilter) return initialFilter;
    const last = rememberedFilter(plan);
    return last &&
      (!initialItemId ||
        reviewEffects(plan, last).some((effect) => effect.id === initialItemId))
      ? last
      : 'all';
  });
  const visible = reviewEffects(plan, filter);
  const [start] = useState(() =>
    visible.some((effect) => effect.id === initialItemId)
      ? initialItemId!
      : null,
  );
  const [anchor, setAnchor] = useState<string | null>(start);
  const {
    aside,
    exiting,
    leaving,
    direction,
    openAside,
    closeAside,
    finishExit,
    onKeyDownCapture,
    settleLeaving,
  } = useAsidePanel<string>({
    initial: start,
    viewKey: (id) => id,
    place: (id) => visible.findIndex((effect) => effect.id === id),
    scope: '.review-queue',
  });
  const failures = new Map(
    plan.status.kind === 'partially_applied'
      ? plan.status.failures.map((failure) => [
          failure.effectId,
          failure.reason,
        ])
      : [],
  );

  const layer = (id: string | null): AsideLayer | null => {
    const effect = id ? plan.effects.find((entry) => entry.id === id) : null;
    return effect
      ? reviewItemLayer({
          plan,
          effect,
          failure: failures.get(effect.id) ?? null,
          loadDetail,
          cache,
          onBack: () => closeAside(),
        })
      : null;
  };
  useEffect(() => {
    if (aside) onSeen(aside);
  }, [aside, onSeen]);
  const current = layer(aside);
  const leavingLayer = leaving && leaving !== aside ? layer(leaving) : null;
  const openId = exiting ? null : aside;

  return (
    <DrawerPanels
      title="Release review"
      closeLabel="Close review"
      className="review-queue"
      onKeyDownCapture={onKeyDownCapture}
      aside={
        current ? (
          <DrawerAside
            current={current}
            leaving={leavingLayer}
            direction={direction}
            exiting={exiting}
            onExited={finishExit}
            onLeft={settleLeaving}
            className={DRAWER_ASIDE_WIDTH}
          />
        ) : null
      }
    >
      <ReviewQueue
        plan={plan}
        filter={filter}
        onFilterChange={(next) => {
          setFilter(next);
          rememberFilter(plan, next);
          if (
            openId &&
            !reviewEffects(plan, next).some((effect) => effect.id === openId)
          )
            closeAside();
        }}
        openId={openId}
        seen={seen}
        onOpen={(id) => {
          setAnchor(id);
          openAside(id);
        }}
        anchorId={anchor}
        onPage={setAnchor}
      />
    </DrawerPanels>
  );
}
