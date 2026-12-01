'use client';

import ArrowUpRight from 'blode-icons-react/icons/arrow-up-right';
import SparklesTwoFilled from 'blode-icons-react/icons/sparkles-two-filled';
import { useContext, useId } from 'react';
import { AssistantContext } from '@/components/app-shell/assistant/assistant-state';
import { Button } from '@/components/ui/button';
import { Glyph } from '@/components/ui/glyph';
import {
  severityRank,
  type ReleasePlan,
} from '@/lib/prototype/review/plan-contract';
import {
  appliedSummary,
  attentionLine,
  evaluationCounts,
  needingAttention,
  planState,
  totalOf,
  type DispositionCounts,
  type ReviewProgress,
} from '@/lib/prototype/review/plan-derivations';
import { cx } from '@/lib/ui/cx';
import {
  Buckets,
  CARD_HEAD,
  nounFor,
  type OpenReview,
} from './release-buckets';

const CARD =
  'control-face surface-floating @container overflow-clip rounded-shell';

const VERDICT = 'text-title [font-weight:550] text-pretty';
const RECEIPT_NOTE = 'text-muted mt-1 text-meta';

export function AttentionLine({
  counts,
  noun,
}: {
  counts: DispositionCounts;
  noun: ReleasePlan['noun'];
}) {
  const needing = needingAttention(counts);
  if (!needing) return <>{attentionLine(counts, noun)}</>;
  const total = totalOf(counts);
  const worst = counts.blocked
    ? 'blocked'
    : counts.needs_decision
      ? 'needs_decision'
      : 'deferred';
  return (
    <>
      <span className="text-severity-ink" data-severity={severityRank(worst)}>
        {needing}
      </span>{' '}
      of {total} {total === 1 ? noun.one : noun.other}{' '}
      {needing === 1 ? 'needs' : 'need'} attention.
    </>
  );
}

export function StaleRow({ plan }: { plan: ReleasePlan }) {
  if (plan.status.kind !== 'stale') return null;
  const n = plan.status.changedEffectIds.length;
  return (
    <p
      className="text-state-caution text-dense mb-3 flex items-center gap-1.5"
      role="status"
    >
      <Glyph name="triangle" size={10} />
      <span>
        {n} {nounFor(plan, n)} changed since this ran.
        {plan.mode === 'replay' ? ' Re-run is not available in replay.' : ''}
      </span>
    </p>
  );
}

const ACTION_ROW =
  'rule-above flex flex-wrap items-center gap-2 px-6 py-4 @max-card:px-4';
const ACTION_NOTE = 'text-muted text-meta ml-2 min-w-0';

const BUTTON_ICON = 'text-muted';

function ReviewButton({
  label,
  onOpen,
  variant = 'primary',
}: {
  label: string;
  onOpen: OpenReview;
  variant?: 'primary' | 'secondary';
}) {
  return (
    <Button variant={variant} size="medium" onPress={() => onOpen()}>
      {label}
      <ArrowUpRight
        aria-hidden
        size={variant === 'primary' ? 16 : 14}
        strokeWidth={2}
        className={cx('flex-none', variant !== 'primary' && BUTTON_ICON)}
      />
    </Button>
  );
}

function AskButton() {
  const assistant = useContext(AssistantContext);
  if (!assistant) return null;
  return (
    <Button
      size="medium"
      onPress={() =>
        assistant.ask('What needs my attention in this release, and why?')
      }
    >
      Ask about this release
      <SparklesTwoFilled
        aria-hidden
        size={14}
        className={cx(BUTTON_ICON, 'flex-none')}
      />
    </Button>
  );
}

function CardAction({
  plan,
  counts,
  progress,
  onOpen,
  onCommit,
}: {
  plan: ReleasePlan;
  counts: DispositionCounts;
  progress?: ReviewProgress;
  onOpen: OpenReview;
  onCommit?: () => void;
}) {
  const state = planState(plan);
  const live = plan.mode === 'live';
  const settled = state === 'applied' || state === 'partially_applied';

  if (progress?.phase === 'committing') {
    return (
      <div className={ACTION_ROW}>
        <p className={ACTION_NOTE}>
          Committing approved changes. Decisions are closed until it finishes.
        </p>
      </div>
    );
  }

  const ready =
    progress?.phase === 'ready' || (!settled && state === 'all_clear');
  if (ready) {
    const total = totalOf(counts);
    const summary =
      progress?.phase === 'ready'
        ? `${progress.approved} approved · ${progress.held} held`
        : `${total} ${nounFor(plan, total)} · nothing needs a decision`;
    return (
      <div className={ACTION_ROW}>
        {live ? (
          <>
            <Button variant="primary" size="medium" onPress={onCommit}>
              Commit approved changes
            </Button>
            <ReviewButton
              label={plan.reviewLabel}
              onOpen={onOpen}
              variant="secondary"
            />
          </>
        ) : (
          <ReviewButton label={plan.reviewLabel} onOpen={onOpen} />
        )}
        <AskButton />
        <p className={ACTION_NOTE}>
          {summary}
          {live ? '' : '. Commit is not available in replay.'}
        </p>
      </div>
    );
  }

  if (progress?.phase === 'reviewing') {
    return (
      <div className={ACTION_ROW}>
        <ReviewButton label="Continue review" onOpen={onOpen} />
        <AskButton />
        <p className={ACTION_NOTE}>
          <span className="value text-primary">{progress.decided}</span> of{' '}
          <span className="value text-primary">{needingAttention(counts)}</span>{' '}
          decisions made
        </p>
      </div>
    );
  }

  return (
    <div className={ACTION_ROW}>
      <ReviewButton
        label={
          state === 'fully_blocked' ? 'Resolve blockers' : plan.reviewLabel
        }
        onOpen={onOpen}
      />
      <AskButton />
    </div>
  );
}

export function ReleaseCard({
  plan,
  progress,
  onOpen,
  onCommit,
  seen,
}: {
  plan: ReleasePlan;
  progress?: ReviewProgress;
  onOpen: OpenReview;
  onCommit?: () => void;
  seen?: ReadonlySet<string>;
}) {
  const verdictId = useId();
  const state = planState(plan);
  const counts = evaluationCounts(plan.effects);
  const receipt = appliedSummary(plan);

  if (state === 'empty') {
    return (
      <p className="text-muted text-dense py-1">
        Rule pass produced no changes. Nothing to review.
      </p>
    );
  }

  if (state === 'incomplete' && plan.status.kind === 'incomplete') {
    return (
      <article className={CARD} aria-labelledby={verdictId}>
        <div className={CARD_HEAD}>
          <h2 id={verdictId} className={VERDICT}>
            Evaluation stopped at step {plan.status.step} of {plan.status.of}.
          </h2>
          <p className={RECEIPT_NOTE}>No release plan was produced.</p>
        </div>
      </article>
    );
  }

  if (state === 'all_clear') {
    return (
      <article className={CARD} aria-labelledby={verdictId}>
        <div className={CARD_HEAD}>
          <h2
            id={verdictId}
            className={cx(VERDICT, 'flex items-baseline gap-2.5')}
          >
            <span className="text-state-verified shrink-0 self-center">
              <Glyph name="check" size={16} />
            </span>
            <span>{attentionLine(counts, plan.noun)}</span>
          </h2>
        </div>
        <CardAction
          plan={plan}
          counts={counts}
          progress={progress}
          onOpen={onOpen}
          onCommit={onCommit}
        />
      </article>
    );
  }

  const blockedOnly = state === 'fully_blocked';

  return (
    <article className={CARD} aria-labelledby={verdictId}>
      <Buckets
        plan={plan}
        counts={counts}
        onOpen={onOpen}
        seen={seen}
        lead={
          <>
            <StaleRow plan={plan} />
            {receipt ? (
              <div>
                <h2 id={verdictId} className={VERDICT}>
                  Applied {receipt.applied} of {receipt.total}{' '}
                  {nounFor(plan, receipt.total)}.
                </h2>
                {plan.status.kind === 'partially_applied' ? (
                  <p className={RECEIPT_NOTE}>
                    {plan.status.failures[0]!.reason}
                    {plan.status.failures.length > 1
                      ? ` · ${plan.status.failures.length} failures`
                      : ''}
                  </p>
                ) : null}
                <p className={RECEIPT_NOTE}>
                  {plan.status.kind === 'applied' ||
                  plan.status.kind === 'partially_applied'
                    ? plan.status.at
                    : ''}
                  {plan.mode === 'replay'
                    ? ' · No external record changed.'
                    : ''}
                </p>
              </div>
            ) : (
              <h2
                id={verdictId}
                className={cx(VERDICT, blockedOnly && 'text-state-blocked')}
              >
                <AttentionLine counts={counts} noun={plan.noun} />
              </h2>
            )}
          </>
        }
      />
      <CardAction
        plan={plan}
        counts={counts}
        progress={progress}
        onOpen={onOpen}
        onCommit={onCommit}
      />
    </article>
  );
}
