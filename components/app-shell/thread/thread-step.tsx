'use client';

import { pacedDuration } from '@/lib/ui/motion';
import { SEVERITY } from '@/components/ui/pill';
import {
  createContext,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { MORPH_WORDS_MS, MorphingText } from '@/components/ui/morphing-text';
import ArrowUpRight from 'blode-icons-react/icons/arrow-up-right';
import ChevronTriangleDown from 'blode-icons-react/icons/chevron-triangle-down-small-filled';
import ArrowsRepeatCircleFilled from 'blode-icons-react/icons/arrows-repeat-circle-filled';
import CircleCheckFilled from 'blode-icons-react/icons/circle-check-filled';
import CircleMinusFilled from 'blode-icons-react/icons/circle-minus-filled';
import CirclePersonFilled from 'blode-icons-react/icons/circle-person-filled';
import ClockFilled from 'blode-icons-react/icons/clock-filled';
import CircleXFilled from 'blode-icons-react/icons/circle-x-filled';
import ExclamationCircleFilled from 'blode-icons-react/icons/exclamation-circle-filled';
import { Glyph } from '@/components/ui/glyph';
import { SMOOTH_HEIGHT_ANIMATION_ID } from '@/components/ui/smooth-height';
import { Tooltip } from '@/components/ui/tooltip';
import { stepMarker, toneText } from '@/components/app-shell/markers';
import {
  STEP_STATUS_LABELS,
  type ProcessStep,
  type RunTrigger,
} from '@/lib/shell/model';
import { cx } from '@/lib/ui/cx';

export type ThreadLook = 'current' | 'proposed';
export const ThreadLookContext = createContext<ThreadLook>('proposed');
export const ThreadStepOpenContext = createContext(true);

const FILLED = {
  complete: CircleCheckFilled,
  attention: ExclamationCircleFilled,
  blocked: CircleXFilled,
} as const;

const ORIGIN = {
  manual: CirclePersonFilled,
  schedule: ClockFilled,
  rerun: ArrowsRepeatCircleFilled,
} satisfies Record<RunTrigger, typeof CircleCheckFilled>;

function ProposedMark({
  step,
  arrived,
  travelled,
  leaving,
  onLeft,
}: {
  step: ProcessStep;
  arrived: boolean;
  travelled: boolean;
  leaving: boolean;
  onLeft: () => void;
}) {
  const { status } = step;
  if (step.origin) {
    const Origin = ORIGIN[step.origin];
    return <Origin aria-hidden className="thread-icon" />;
  }
  if (status === 'pending')
    return <CircleMinusFilled aria-hidden className="thread-icon" />;
  if (status === 'running' || leaving)
    return (
      <SegmentedRing
        count={3}
        enter={arrived}
        travelled={travelled}
        leaving={leaving}
        into={status === 'running' ? undefined : FILLED[status]}
        onLeft={onLeft}
      />
    );
  const Icon = FILLED[status];
  return <Icon aria-hidden className="thread-icon" />;
}

export function RunningRing() {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      viewBox="0 0 20 20"
      className="thread-ring"
    >
      <circle className="thread-ring-track" cx="10" cy="10" r="9" />
      <circle
        className="thread-ring-arc"
        cx="10"
        cy="10"
        r="9"
        pathLength={100}
      />
      <circle className="thread-ring-dot" cx="10" cy="10" r="4.25" />
    </svg>
  );
}

const prefersReducedMotion = () =>
  matchMedia('(prefers-reduced-motion: reduce)').matches;

export function SegmentedRing({
  count,
  enter = false,
  travelled = false,
  leaving = false,
  into: Into = CircleCheckFilled,
  onLeft,
}: {
  count: 3 | 4;
  enter?: boolean;
  travelled?: boolean;
  leaving?: boolean;
  into?: typeof CircleCheckFilled;
  onLeft?: () => void;
}) {
  const start = count === 3 ? -126 : -90;
  const latestOnLeft = useRef(onLeft);
  useLayoutEffect(() => {
    latestOnLeft.current = onLeft;
  });
  useEffect(() => {
    if (leaving && prefersReducedMotion()) latestOnLeft.current?.();
  }, [leaving]);

  return (
    <>
      <svg
        aria-hidden="true"
        focusable="false"
        viewBox="0 0 20 20"
        className="thread-ring thread-segmented-ring"
        data-count={count}
        data-enter={enter || undefined}
        data-travelled={travelled || undefined}
        data-leaving={leaving || undefined}
      >
        <g className="thread-segmented-outer">
          {Array.from({ length: count }, (_, index) => (
            <g
              key={index}
              transform={`rotate(${start + (index * 360) / count} 10 10)`}
            >
              <circle
                className="thread-segmented-arc"
                cx="10"
                cy="10"
                r="9"
                pathLength={100}
                strokeDasharray={count === 4 ? '15 85' : '20 80'}
              />
            </g>
          ))}
        </g>
        <circle
          className="thread-ring-dot thread-segmented-dot"
          cx="10"
          cy="10"
          r="4.25"
        />
      </svg>
      {leaving && (
        <Into
          aria-hidden
          className="thread-icon"
          data-arriving
          onAnimationEnd={onLeft}
        />
      )}
    </>
  );
}

function Marker({
  step,
  arrived,
  travelled,
  settling,
  onSettled,
  inButton = false,
}: {
  step: ProcessStep;
  arrived: boolean;
  travelled: boolean;
  settling: boolean;
  onSettled: () => void;
  inButton?: boolean;
}) {
  const look = useContext(ThreadLookContext);
  const marker = stepMarker[step.status];
  const status = step.origin ? 'Requested' : STEP_STATUS_LABELS[step.status];
  const progress = step.progress
    ? ` ${step.progress.at} of ${step.progress.of}.`
    : '';
  const mark = (
    <span
      className={cx(
        'thread-dot',
        look === 'current' ? toneText[marker.tone] : undefined,
      )}
      data-status={step.status}
      data-settling={(look === 'current' && settling) || undefined}
      tabIndex={inButton ? undefined : 0}
      role={inButton ? undefined : 'img'}
      aria-hidden={inButton || undefined}
      aria-label={
        inButton
          ? undefined
          : `${step.name}. ${status}.${progress}${step.note ? ` ${step.note}` : ''}`
      }
    >
      {look === 'proposed' ? (
        <ProposedMark
          step={step}
          arrived={arrived}
          travelled={travelled}
          leaving={settling}
          onLeft={onSettled}
        />
      ) : (
        <Glyph name={marker.glyph} />
      )}
    </span>
  );
  return inButton ? (
    mark
  ) : (
    <Tooltip label={status} description={step.note}>
      {mark}
    </Tooltip>
  );
}

export type FlagAction = { label: string; onPress: () => void };

export type StepReference = {
  label: string;
  action?: FlagAction;
};

export function StepLink({
  label,
  action,
  inHeading = false,
  revealArrow = inHeading,
  size,
}: {
  label: string;
  action?: FlagAction;
  inHeading?: boolean;
  revealArrow?: boolean;
  size?: 'compact';
}) {
  const content = (
    <>
      <MorphingText text={label} duration={MORPH_WORDS_MS} />
      <ArrowUpRight
        aria-hidden
        size={12}
        strokeWidth={2.5}
        className={revealArrow ? 'thread-step-heading-arrow' : 'flex-none'}
      />
      {action ? <span className="sr-only"> — {action.label}</span> : null}
    </>
  );
  return action ? (
    <button
      type="button"
      className="thread-step-link"
      data-size={size}
      onClick={action.onPress}
    >
      {content}
    </button>
  ) : (
    <span
      className="thread-step-link thread-step-heading-pill"
      data-size={size}
    >
      {content}
    </span>
  );
}

function earnsOpen(step: ProcessStep, latest: boolean) {
  return (
    step.origin !== undefined ||
    step.status === 'running' ||
    step.status === 'blocked' ||
    latest
  );
}

function Elapsed({ reveal }: { reveal: boolean }) {
  const [seconds, setSeconds] = useState(0);
  const [since, setSince] = useState<string>();
  useEffect(() => {
    const start = performance.now();
    const at = new Date().toLocaleTimeString('en-GB');
    const first = setTimeout(() => setSince(at));
    const timer = setInterval(
      () => setSeconds(Math.floor((performance.now() - start) / 1000)),
      1000,
    );
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, []);
  const minutes = Math.floor(seconds / 60);
  return (
    <>
      <span
        className="thread-step-time-face"
        data-shown={!reveal || !since || undefined}
        aria-hidden="true"
      >
        {minutes ? (
          <>
            <MorphingText text={String(minutes)} />m{' '}
          </>
        ) : null}
        <MorphingText text={String(minutes ? seconds % 60 : seconds)} />s
      </span>
      {since ? (
        <span
          className="thread-step-time-face"
          data-shown={reveal || undefined}
          aria-hidden="true"
        >
          since {since}
        </span>
      ) : null}
    </>
  );
}

export function ThreadStep({
  step,
  latest = false,
  current = latest,
  enter = false,
  restoring = false,
  flagAction,
  reference,
  headingAction,
  onBusy,
  keepOpen = false,
  children,
}: {
  step: ProcessStep;
  latest?: boolean;
  keepOpen?: boolean;
  current?: boolean;
  enter?: boolean;
  restoring?: boolean;
  onBusy?: (id: string, busy: boolean) => void;
  flagAction?: FlagAction;
  reference?: StepReference;
  headingAction?: { label: string; onPress: () => void };
  children: ReactNode;
}) {
  const bodyId = useId();
  const stepRef = useRef<HTMLLIElement>(null);
  const foldRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const fold = foldRef.current;
    const body = bodyRef.current;
    if (!fold || !body || restoring) return;
    let last: number | undefined;
    const observer = new ResizeObserver(([entry]) => {
      const height = entry?.borderBoxSize[0]?.blockSize ?? body.offsetHeight;
      fold.style.setProperty(
        '--thread-fold-height',
        String(Math.round(height)),
      );
      const from = last;
      last = height;
      const clip = body.parentElement;
      const step = fold.parentElement;
      if (
        from === undefined ||
        Math.abs(height - from) < 1 ||
        !clip ||
        step?.dataset.open === undefined ||
        step.dataset.entering !== undefined ||
        !fold.checkVisibility({
          opacityProperty: true,
          visibilityProperty: true,
        }) ||
        fold.getAnimations().length > 0 ||
        body
          .getAnimations({ subtree: true })
          .some(
            (animation) =>
              animation.id === SMOOTH_HEIGHT_ANIMATION_ID ||
              (animation instanceof CSSTransition &&
                (animation.transitionProperty === 'grid-template-rows' ||
                  animation.transitionProperty === 'height')),
          ) ||
        prefersReducedMotion()
      )
        return;
      const easing = clip.getAnimations();
      const start = easing.length ? clip.getBoundingClientRect().height : from;
      easing.forEach((animation) => animation.cancel());
      clip.animate(
        { height: [`${start}px`, `${height}px`] },
        {
          duration: pacedDuration(fold, 'thread-fold', height - start),
          easing: getComputedStyle(fold).getPropertyValue('--ease-fold').trim(),
        },
      );
    });
    observer.observe(body);
    return () => observer.disconnect();
  }, [restoring]);
  const earned = keepOpen || earnsOpen(step, latest);
  const [open, setOpen] = useState(earned);
  useLayoutEffect(() => {
    const fold = foldRef.current;
    const body = bodyRef.current;
    if (!fold || !body || !open || restoring) return;
    fold.style.setProperty(
      '--thread-fold-height',
      String(Math.round(body.offsetHeight)),
    );
  }, [open, restoring]);
  const [settled, setSettled] = useState(earned);
  const [kept, setKept] = useState(false);
  const [closing, setClosing] = useState(false);
  let closingNow = closing;
  if (settled !== earned) {
    setSettled(earned);
    if (earned || !kept) {
      if (!restoring && open && !earned && !prefersReducedMotion()) {
        setClosing(true);
        closingNow = true;
      }
      setOpen(earned);
    }
  }
  const [heldBody, setHeldBody] = useState(children);
  if (!closingNow && heldBody !== children) setHeldBody(children);
  const body = closingNow ? heldBody : children;
  const [status, setStatus] = useState(step.status);
  const [settling, setSettling] = useState(false);
  const [arrived, setArrived] = useState(enter && step.status === 'running');
  const [travelled] = useState(enter && step.status === 'running');
  let settlingNow = settling;
  if (status !== step.status) {
    settlingNow = !restoring && status === 'running';
    setSettling(settlingNow);
    if (!restoring && step.status === 'running') setArrived(true);
    setStatus(step.status);
  }
  const proposed = useContext(ThreadLookContext) === 'proposed';
  const [heldRow, setHeldRow] = useState(step);
  const holdingRow = settlingNow && proposed;
  if (!holdingRow && heldRow !== step) setHeldRow(step);
  const row = holdingRow ? heldRow : step;
  const flagText = row.flagWhenClosed ? undefined : row.flag;
  const [flag, setFlag] = useState<{
    text: string;
    motion?: 'in' | 'out';
  } | null>(flagText ? { text: flagText } : null);
  if (flagText) {
    if (flag?.text !== flagText || flag.motion === 'out')
      setFlag(
        restoring ? { text: flagText } : { text: flagText, motion: 'in' },
      );
  } else if (flag && flag.motion !== 'out') {
    setFlag(
      restoring || prefersReducedMotion() ? null : { ...flag, motion: 'out' },
    );
  }
  const [entering, setEntering] = useState(enter);
  useLayoutEffect(() => {
    const item = stepRef.current;
    const before = item?.previousElementSibling;
    if (!entering || !item || !before) return;
    const gap = parseFloat(getComputedStyle(item.parentElement!).rowGap) || 0;
    item.style.setProperty(
      '--thread-travel',
      `${before.getBoundingClientRect().height + gap}px`,
    );
  }, [entering]);

  const leaving = settling && proposed;
  const [filling, setFilling] = useState(false);
  useEffect(() => {
    const above = stepRef.current?.previousElementSibling;
    if (!filling || !above) return;
    const filled = (event: Event) => {
      const { pseudoElement, propertyName } = event as TransitionEvent;
      if (pseudoElement === '::before' && propertyName === '--thread-fill')
        setFilling(false);
    };
    above.addEventListener('transitionend', filled);
    return () => above.removeEventListener('transitionend', filled);
  }, [filling]);
  const busy = leaving || closing || filling;
  const trailed = travelled || arrived;
  const fixed =
    step.origin !== undefined || step.status === 'running' || leaving;
  const [flourish, setFlourish] = useState(false);
  const latestOnBusy = useRef(onBusy);
  useLayoutEffect(() => {
    latestOnBusy.current = onBusy;
  });
  useEffect(() => {
    latestOnBusy.current?.(step.id, busy);
  }, [busy, step.id]);
  useEffect(() => () => latestOnBusy.current?.(step.id, false), [step.id]);
  const [reveal, setReveal] = useState(false);

  const showWindow = reveal && row.window !== undefined;
  const factText = (text: string) =>
    restoring ? text : <MorphingText text={text} duration={MORPH_WORDS_MS} />;
  const marker = (inButton: boolean) => (
    <Marker
      step={step}
      arrived={arrived}
      settling={settling}
      travelled={travelled}
      inButton={inButton}
      onSettled={() => {
        setSettling(false);
        if (prefersReducedMotion()) return;
        setFlourish(true);
        if (stepRef.current?.previousElementSibling) setFilling(true);
      }}
    />
  );

  return (
    <li
      ref={stepRef}
      className="thread-step"
      tabIndex={-1}
      data-status={step.status}
      data-latest={latest || undefined}
      data-current={current || undefined}
      data-open={open || undefined}
      data-flag-when-closed={row.flagWhenClosed || undefined}
      data-entering={entering || undefined}
      data-settling={leaving || undefined}
      data-flourish={flourish || undefined}
      data-filling={filling || undefined}
      data-trailed={trailed || undefined}
      data-fixed={fixed || undefined}
      data-heading-action={(fixed && headingAction) || undefined}
      data-mark={travelled ? 'travelled' : arrived ? 'arrived' : undefined}
      onAnimationEnd={(event) => {
        if (
          event.animationName === 'thread-row-in' &&
          event.target instanceof HTMLElement &&
          event.target.parentElement === event.currentTarget
        ) {
          const transitions = [
            ...(foldRef.current?.getAnimations() ?? []),
            ...(bodyRef.current?.getAnimations() ?? []),
          ].filter((animation) => animation instanceof CSSTransition);
          void Promise.allSettled(
            transitions.map((transition) => transition.finished),
          ).then(() => setEntering(false));
        }
        if (event.animationName === 'thread-name-done') setFlourish(false);
      }}
      onPointerEnter={() => setReveal(true)}
      onPointerLeave={() => setReveal(false)}
    >
      {fixed && headingAction ? (
        <button
          type="button"
          className="thread-step-heading-action"
          aria-label={`${row.name} ${headingAction.label}${row.label ? `, ${row.label}` : ''}. ${step.origin ? 'Requested' : STEP_STATUS_LABELS[step.status]}.`}
          onClick={headingAction.onPress}
        >
          <span className="thread-marker">{marker(true)}</span>
          <span className="thread-step-heading-content">
            <span className="thread-step-heading-name">{row.name}</span>
            <StepLink label={headingAction.label} inHeading />
            {row.label ? (
              <span
                className="thread-step-fact"
                data-severity={row.labelTone && SEVERITY[row.labelTone]}
              >
                {factText(row.label)}
              </span>
            ) : null}
          </span>
        </button>
      ) : (
        <span className="thread-marker">{marker(false)}</span>
      )}
      {fixed && headingAction ? null : (
        <div className="thread-step-row">
          {fixed ? (
            <span className="thread-step-toggle">{row.name}</span>
          ) : (
            <button
              type="button"
              className="thread-step-toggle"
              aria-expanded={open}
              aria-controls={bodyId}
              onClick={() => {
                setClosing(false);
                setKept(!open);
                setOpen(!open);
              }}
              onFocus={() => setReveal(true)}
              onBlur={() => setReveal(false)}
            >
              {row.name}
            </button>
          )}
          {row.label || row.flag || flag || reference ? (
            <span className="thread-step-facts">
              {row.label ? (
                <span
                  className="thread-step-fact"
                  data-severity={row.labelTone && SEVERITY[row.labelTone]}
                >
                  {factText(row.label)}
                </span>
              ) : null}
              {row.flagWhenClosed && row.flag ? (
                <span
                  className="thread-step-flag"
                  aria-hidden={open || undefined}
                >
                  {factText(row.flag)}
                </span>
              ) : flag ? (
                flagAction && flag.motion !== 'out' ? (
                  <button
                    type="button"
                    className="thread-step-flag"
                    data-motion={flag.motion}
                    onClick={flagAction.onPress}
                  >
                    {factText(flag.text)}
                    <ArrowUpRight
                      aria-hidden
                      size={12}
                      strokeWidth={2.5}
                      className="flex-none"
                    />
                    <span className="sr-only"> — {flagAction.label}</span>
                  </button>
                ) : (
                  <span
                    className="thread-step-flag"
                    data-motion={flag.motion}
                    aria-hidden={flag.motion === 'out' || undefined}
                    onAnimationEnd={(event) => {
                      if (event.animationName === 'thread-fact-out')
                        setFlag(null);
                    }}
                  >
                    {factText(flag.text)}
                  </span>
                )
              ) : null}
              {reference ? (
                reference.action ? (
                  <StepLink label={reference.label} action={reference.action} />
                ) : (
                  <span className="thread-step-fact">
                    {factText(reference.label)}
                  </span>
                )
              ) : null}
            </span>
          ) : null}
          {row.status === 'running' && arrived ? (
            <span className="thread-step-time" data-elapsed>
              <Elapsed reveal={reveal} />
            </span>
          ) : row.duration ? (
            <span className="thread-step-time">
              <span
                className="thread-step-time-face"
                data-shown={!showWindow || undefined}
                aria-hidden="true"
              >
                {row.duration}
              </span>
              {row.window ? (
                <span
                  className="thread-step-time-face"
                  data-shown={showWindow || undefined}
                  aria-hidden="true"
                >
                  {row.window.from} – {row.window.to}
                </span>
              ) : null}
              <span className="sr-only">
                Took {row.duration}
                {row.window
                  ? `, from ${row.window.from} to ${row.window.to}`
                  : ''}
                .
              </span>
            </span>
          ) : null}
          {fixed ? null : (
            <ChevronTriangleDown aria-hidden className="thread-step-chevron" />
          )}
        </div>
      )}
      <div
        id={bodyId}
        ref={foldRef}
        className="thread-step-fold"
        inert={!open}
        onTransitionEnd={(event) => {
          if (
            event.target === event.currentTarget &&
            event.propertyName === 'grid-template-rows'
          )
            setClosing(false);
        }}
      >
        <div className="thread-step-clip">
          <div ref={bodyRef} className="thread-step-body">
            <ThreadStepOpenContext value={open}>{body}</ThreadStepOpenContext>
          </div>
        </div>
      </div>
    </li>
  );
}
