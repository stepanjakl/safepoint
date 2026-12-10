'use client';

import {
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from 'react';
import ArrowDown from 'blode-icons-react/icons/arrow-down';
import * as m from 'motion/react-m';
import { AnimatePresence } from 'motion/react';
import { useReducedMotion } from '@/components/ui/reduced-motion';
import { DURATION_STATE, EASE_OUT } from '@/lib/ui/motion';
import type { ProcessStep } from '@/lib/shell/model';
import { Button } from '@/components/ui/button';
import { MorphingText } from '@/components/ui/morphing-text';
import { motionTime } from '@/lib/ui/motion-time';
import { useFollowRun } from './follow-run';
import {
  ThreadLookContext,
  ThreadStep,
  type FlagAction,
  type StepReference,
  type ThreadLook,
} from './thread-step';

export type ThreadArrivals<S extends string> = {
  watched: boolean;
  drawn: string[];
  hurried: boolean;
  onBusy: (id: string, busy: boolean) => void;
  announced: S;
};

export function useThreadArrivals<S extends string>(
  stage: S,
  stepIds: string[],
  look: ThreadLook,
  enterFirst = false,
): ThreadArrivals<S> {
  const [firstStage] = useState(stage);
  const watched = enterFirst || stage !== firstStage;
  const [drawn, setDrawn] = useState(stepIds);
  const busy = useRef(new Set<string>());
  const [settledAt, setSettledAt] = useState(0);
  const onBusy = (id: string, isBusy: boolean) => {
    if (isBusy) busy.current.add(id);
    else if (busy.current.delete(id) && busy.current.size === 0)
      setSettledAt((count) => count + 1);
  };
  const ids = stepIds.join(' ');
  const [announced, setAnnounced] = useState(stage);
  const pending = useRef(false);
  const lastStage = useRef(stage);
  const [hurried, setHurried] = useState(false);
  useEffect(() => {
    if (lastStage.current !== stage) {
      lastStage.current = stage;
      if (pending.current && look === 'proposed') {
        busy.current.clear();
        pending.current = false;
        setHurried(true);
        setDrawn(ids.split(' '));
        setAnnounced(stage);
        return;
      }
      setHurried(false);
      pending.current = true;
    }
    if (busy.current.size > 0) return;
    pending.current = false;
    setDrawn((now) => (now.join(' ') === ids ? now : ids.split(' ')));
    setAnnounced(stage);
  }, [ids, settledAt, stage, look]);
  useEffect(() => {
    const timer = setTimeout(() => {
      busy.current.clear();
      setDrawn(ids.split(' '));
      setAnnounced(stage);
    }, motionTime(5000));
    return () => clearTimeout(timer);
  }, [ids, stage]);
  return { watched, drawn, hurried, onBusy, announced };
}

export function Thread<S extends string>({
  arrivals,
  steps,
  boxes,
  look,
  announcement,
  end = null,
  flagActions = {},
  references = {},
  headingActions = {},
  keepOpen = false,
  latestId = steps.at(-1)?.id,
  restoring = false,
  resetKey = 0,
}: {
  keepOpen?: boolean;
  arrivals?: ThreadArrivals<S>;
  latestId?: string;
  restoring?: boolean;
  resetKey?: number;
  steps: ProcessStep[];
  boxes: Record<string, ReactNode>;
  look: ThreadLook;
  announcement: string;
  end?: string | null;
  flagActions?: Record<string, FlagAction | undefined>;
  references?: Record<string, StepReference | undefined>;
  headingActions?: Record<
    string,
    { label: string; onPress: () => void } | undefined
  >;
}) {
  const { watched, drawn, hurried, onBusy } = arrivals ?? {};
  const shown =
    look === 'proposed' && drawn
      ? steps.filter((step) => drawn.includes(step.id))
      : steps;
  const thread = useRef<HTMLOListElement>(null);
  const newest = arrivals
    ? shown.at(-1)
    : shown.find((step) => step.id === latestId);
  const { behind, catchUp } = useFollowRun(
    thread,
    restoring ? undefined : newest?.id,
    newest?.status,
    Boolean(end),
    shown.length,
    restoring ? 'restoring' : resetKey,
  );
  const paused = useRestWhenUnseen(thread, !restoring);
  const reduceMotion = useReducedMotion();

  return (
    <ThreadLookContext value={look}>
      <ol
        ref={restoring ? undefined : thread}
        style={{ display: restoring ? 'none' : undefined }}
        className="thread"
        data-look={look}
        data-paused={paused || undefined}
      >
        {shown.map((step) => (
          <ThreadStep
            key={step.id}
            step={step}
            latest={step.id === latestId}
            current={step.id === newest?.id}
            enter={watched && !hurried}
            restoring={restoring}
            onBusy={onBusy}
            flagAction={flagActions[step.id]}
            reference={references[step.id]}
            headingAction={headingActions[step.id]}
            keepOpen={keepOpen}
          >
            {boxes[step.id]}
          </ThreadStep>
        ))}
      </ol>
      {end ? (
        <p className="thread-end" data-arrived={watched || undefined}>
          {end}
        </p>
      ) : null}
      <div className="thread-jump-anchor pointer-events-none sticky bottom-4 z-20 flex h-0 items-end justify-center">
        <AnimatePresence>
          {!restoring && behind && newest ? (
            <m.span
              key="catch-up"
              className="relative inline-flex max-w-full"
              initial={reduceMotion ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{
                duration: reduceMotion ? 0 : DURATION_STATE,
                ease: EASE_OUT,
              }}
            >
              <span className="thread-jump-hover-buffer" aria-hidden />
              <Button
                aria-label={`Jump to ${newest.name}`}
                className="thread-jump pointer-events-auto relative max-w-full"
                shape="round"
                size="touch"
                variant={
                  newest.status === 'pending' || newest.status === 'complete'
                    ? 'secondary'
                    : 'primary'
                }
                data-status={newest.status}
                onPress={catchUp}
              >
                <span className="thread-jump-content" aria-hidden>
                  <ArrowDown size={16} strokeWidth={2.5} />
                  <span className="thread-jump-label">
                    <MorphingText text={`Jump to ${newest.name}`} />
                  </span>
                </span>
              </Button>
            </m.span>
          ) : null}
        </AnimatePresence>
      </div>
      <p className="sr-only" role="status">
        {restoring ? '' : announcement}
      </p>
    </ThreadLookContext>
  );
}

function useRestWhenUnseen(
  list: RefObject<HTMLOListElement | null>,
  active: boolean,
) {
  const [unseen, setUnseen] = useState(false);
  useEffect(() => {
    const thread = list.current;
    if (!thread || !active) return;
    let inView = true;
    const update = () => setUnseen(!inView || document.hidden);
    const seen = new IntersectionObserver(([entry]) => {
      inView = entry?.isIntersecting ?? true;
      update();
    });
    seen.observe(thread);
    document.addEventListener('visibilitychange', update);
    return () => {
      seen.disconnect();
      document.removeEventListener('visibilitychange', update);
    };
  }, [list, active]);
  return unseen;
}
