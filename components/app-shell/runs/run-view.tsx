'use client';

import * as m from 'motion/react-m';
import {
  useCallback,
  useContext,
  useDeferredValue,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { ProcessSheetActions } from '@/components/app-shell/process/process-sheet';
import { ThreadOffscreen } from '@/components/app-shell/thread/follow-run';
import { ThreadPage } from '@/components/app-shell/thread/thread-page';
import { AlertBox } from '@/components/ui/alert-box';
import { Button } from '@/components/ui/button';
import { useSwap } from '@/components/ui/swap';
import { Loader } from '@/components/ui/loader';
import { useLoader } from '@/components/ui/working-mark';
import { KeyHint } from '@/components/ui/key-hint';
import { useReducedMotion } from '@/components/ui/reduced-motion';
import {
  useScreenArriving,
  useScreenSettled,
} from '@/components/ui/screen-settled';
import { StateIllustration } from '@/components/ui/state-illustration';
import { EMPTY_STATE_ARRIVE, STAGGER_ARRIVE } from '@/lib/ui/motion';
import type { ProcessSummary } from '@/lib/shell/model';
import { runDay, runTime } from '@/lib/shell/run-time';
import {
  RunSelectionProvider,
  useRunSelection,
  type RunSelection,
} from './run-selection';
import { RunReadiness } from './run-readiness';

const RUN_LOADER_DELAY_MS = 600;
const STILL_FRAMES = 2;
const STILL_PATIENCE_MS = 400;

const NONE = '';
const places = new Map<string, number>();
const PENDING = '\u0000pending';

export function RunView({
  process,
  recorded,
  liveThread,
}: {
  process: ProcessSummary;
  recorded: ReactNode;
  liveThread?: ReactNode;
}) {
  const selection = useRunSelection();
  const view = useRef<HTMLDivElement>(null);
  const keyOf = (id: string) =>
    id &&
    (id === process.runs.find((run) => run.current)?.id ||
      (liveThread &&
        (id === selection?.live?.run.id ||
          (id === selection?.instructionLoad?.runId &&
            selection.instructionLoad.failed))))
      ? id
      : NONE;
  const instructions = selection?.instructionLoad;
  const target =
    selection?.pending ||
    (instructions &&
      !instructions.failed &&
      instructions.runId === selection?.selected)
      ? PENDING
      : keyOf(selection?.selected ?? NONE);
  const [readiness, setReadiness] = useState<Record<string, boolean>>({});
  const pages = useRef(new Map<string, HTMLElement>());
  const pageOf = useCallback((id: string) => pages.current.get(id), []);
  const [drawn, setDrawn] = useState<Record<string, true>>({});
  const failure = instructions?.runId === target ? instructions : null;
  const waitForThread = restoresThread(selection);
  const preparing =
    target === PENDING || (waitForThread && readiness[target] !== true);
  const { shown, layer } = useSwap(
    target,
    () => 'fade',
    true,
    undefined,
    (current) =>
      readiness[current] !== false && (current === PENDING || !!drawn[current]),
    (current) => current === PENDING,
  );
  const reportReady = useCallback((id: string, ready: boolean | undefined) => {
    setReadiness((previous) => {
      if (previous[id] === ready) return previous;
      const next = { ...previous };
      if (ready === undefined) delete next[id];
      else next[id] = ready;
      return next;
    });
  }, []);
  const reportDrawn = useCallback((id: string, drawn: boolean) => {
    setDrawn((previous) => {
      if (Boolean(previous[id]) === drawn) return previous;
      const next = { ...previous };
      if (drawn) next[id] = true;
      else delete next[id];
      return next;
    });
  }, []);
  const [shownSelection, setShownSelection] = useState(selection);
  if (shown === target && shownSelection !== selection)
    setShownSelection(selection);
  const pageSelection = shown === target ? selection : shownSelection;
  const building = useDeferredValue(target);
  const staged =
    shown !== NONE &&
    shown !== PENDING &&
    shown !== target &&
    waitForThread &&
    building === target;
  const loading = useLoader(preparing, RUN_LOADER_DELAY_MS);
  const waitShown = loading.phase === 'shown' || loading.phase === 'slow';
  const activeAnimate = waitShown ? { opacity: 0 } : layer.animate;
  const pageShowing = activeAnimate.opacity === 1;
  const [pageGone, setPageGone] = useState(false);
  if (pageShowing && pageGone) setPageGone(false);
  useLayoutEffect(() => {
    if (!waitShown || pageGone) return;
    const activePage = pages.current.get(shown);
    if (activePage && Number(getComputedStyle(activePage).opacity) <= 0.001)
      setPageGone(true);
  }, [waitShown, pageGone, shown]);
  const settling = target !== shown || preparing || waitShown || !pageShowing;
  const pageCollapsed = waitShown && pageGone;

  const run = pageSelection?.selected ?? shown;
  const placedFor = useRef<string | null>(null);
  useLayoutEffect(() => {
    if (!view.current) return;
    if (waitShown) {
      placedFor.current = null;
      placeRun(view.current, 0);
      return;
    }
    if (placedFor.current === run) return;
    placedFor.current = run;
    placeRun(view.current, places.get(run) ?? 0);
  }, [run, waitShown, pageCollapsed]);

  const keeping = useRef<string | null>(null);
  const scrollerRef = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    keeping.current = settling ? null : run;
    scrollerRef.current = view.current ? scrollerOf(view.current) : null;
  });
  useEffect(() => {
    const keep = (event: Event) => {
      if (!keeping.current || !view.current) return;
      const scroller = scrollerRef.current ?? scrollerOf(view.current);
      scrollerRef.current = scroller;
      if (
        !scroller ||
        (event.target !== scroller &&
          !(
            scroller === document.scrollingElement && event.target === document
          ))
      )
        return;
      const into = scrolledInto(view.current, scroller);
      if (into !== undefined) places.set(keeping.current, into);
    };
    document.addEventListener('scroll', keep, { capture: true, passive: true });
    return () =>
      document.removeEventListener('scroll', keep, { capture: true });
  }, []);

  const page = (
    id: string,
    pageSelection: RunSelection | null,
    active: boolean,
  ): ReactNode => {
    if (id === PENDING) return null;
    if (id && id === process.runs.find((run) => run.current)?.id)
      return recorded;
    const instructions = pageSelection?.instructionLoad;
    if (instructions?.runId === id && instructions.failed)
      return (
        <ThreadPage label="Run instructions">
          <AlertBox role="note" title={instructionFailure(instructions)}>
            Reopen this run to try again.
          </AlertBox>
        </ThreadPage>
      );
    const live = pageSelection?.live;
    if (live && liveThread && id === live.run.id) {
      const at = live.run.startedAt;
      return (
        <ThreadPage
          primary={active}
          label={`Run, ${runDay(at)} · ${runTime(at)}`}
        >
          {liveThread}
        </ThreadPage>
      );
    }
    const chosen = pageSelection?.selected;
    const runs = pageSelection?.runs ?? process.runs;
    const run = chosen ? runs.find((entry) => entry.id === chosen) : undefined;
    return (
      <RunEmptyState
        note={
          run
            ? `${runDay(run.startedAt)} · ${runTime(run.startedAt)} has no recorded thread.`
            : null
        }
      />
    );
  };

  return (
    <div
      ref={view}
      className="run-view"
      data-scrollbar-hold={settling || undefined}
    >
      {(staged ? [shown, target] : [shown]).map((id) => {
        const active = id === shown;
        const context = active ? pageSelection : selection;
        return (
          <m.div
            key={id}
            ref={(element: HTMLDivElement | null) => {
              if (element) pages.current.set(id, element);
              else pages.current.delete(id);
            }}
            {...(active
              ? {
                  ...layer,
                  animate: activeAnimate,
                  onAnimationComplete: (definition: unknown) => {
                    layer.onAnimationComplete(definition);
                    if (
                      typeof definition === 'object' &&
                      definition !== null &&
                      'opacity' in definition &&
                      definition.opacity === 0
                    )
                      setPageGone(true);
                  },
                }
              : { initial: false, animate: { opacity: 0 } })}
            inert={!active || (shown !== target && preparing) || layer.inert}
            className={
              active && !pageCollapsed
                ? undefined
                : 'invisible absolute inset-x-0 top-0 h-0 overflow-clip'
            }
          >
            <ThreadOffscreen value={!active || settling}>
              <RunPage
                id={id}
                selection={context}
                onReady={reportReady}
                onDrawn={reportDrawn}
                pageOf={pageOf}
                shown={active}
              >
                {page(id, context, active)}
              </RunPage>
            </ThreadOffscreen>
          </m.div>
        );
      })}
      {waitShown && loading.phase ? (
        <div className="absolute inset-x-0 top-0 grid h-full place-items-center">
          <Loader
            phase={loading.phase}
            size="page"
            label="Loading run…"
            announce={false}
          />
        </div>
      ) : null}
      <p role="status" className="sr-only">
        {failure
          ? instructionFailure(failure)
          : preparing
            ? 'Loading run…'
            : null}
      </p>
    </div>
  );
}

function restoresThread(selection: RunSelection | null) {
  return Boolean(selection?.live?.kept.readId && !selection.live.mock);
}

function whenStill(element: Element | null, done: () => void) {
  if (!element) {
    done();
    return () => {};
  }
  const started = performance.now();
  let still = 0;
  let frame = 0;
  const observer = new ResizeObserver(() => {
    still = 0;
  });
  observer.observe(element);
  const tick = () => {
    still += 1;
    if (
      still > STILL_FRAMES ||
      performance.now() - started > STILL_PATIENCE_MS
    ) {
      observer.disconnect();
      done();
      return;
    }
    frame = requestAnimationFrame(tick);
  };
  frame = requestAnimationFrame(tick);
  return () => {
    cancelAnimationFrame(frame);
    observer.disconnect();
  };
}

function scrollerOf(element: HTMLElement) {
  for (let at = element.parentElement; at; at = at.parentElement) {
    const { overflowY } = getComputedStyle(at);
    const scrolls = overflowY === 'auto' || overflowY === 'scroll';
    if (scrolls && at.scrollHeight > at.clientHeight) return at;
  }
  return document.scrollingElement as HTMLElement | null;
}

function scrolledInto(
  element: HTMLElement,
  scroller: HTMLElement | null = scrollerOf(element),
) {
  if (!scroller) return 0;
  const into = edgeOf(scroller) - element.getBoundingClientRect().top;
  if (into < 0 && scroller === document.scrollingElement) return undefined;
  return Math.max(0, into);
}

function placeRun(element: HTMLElement, into: number) {
  const scroller = scrollerOf(element);
  if (!scroller) return;
  const by = element.getBoundingClientRect().top - edgeOf(scroller) + into;
  if (into > 0 || by < 0) scroller.scrollTop += by;
}

function edgeOf(scroller: HTMLElement) {
  return scroller === document.scrollingElement
    ? 0
    : scroller.getBoundingClientRect().top;
}

function instructionFailure({
  version,
}: NonNullable<RunSelection['instructionLoad']>) {
  return `Couldn’t load instructions ${version} for this run.`;
}

function RunPage({
  id,
  selection,
  onReady,
  onDrawn,
  pageOf,
  shown,
  children,
}: {
  id: string;
  selection: RunSelection | null;
  onReady: (id: string, ready: boolean | undefined) => void;
  onDrawn: (id: string, drawn: boolean) => void;
  pageOf: (id: string) => HTMLElement | undefined;
  shown: boolean;
  children: ReactNode;
}) {
  useLayoutEffect(() => {
    let second = 0;
    const first = requestAnimationFrame(() => {
      second = requestAnimationFrame(() => onDrawn(id, true));
    });
    return () => {
      cancelAnimationFrame(first);
      cancelAnimationFrame(second);
      onDrawn(id, false);
    };
  }, [id, onDrawn]);
  const restores = restoresThread(selection);
  const stopWaiting = useRef<(() => void) | null>(null);
  const report = useCallback(
    (ready: boolean) => {
      stopWaiting.current?.();
      stopWaiting.current = null;
      if (!ready || !restores) {
        onReady(id, ready);
        return;
      }
      stopWaiting.current = whenStill(
        pageOf(id)?.firstElementChild ?? null,
        () => {
          stopWaiting.current = null;
          onReady(id, true);
        },
      );
    },
    [id, onReady, pageOf, restores],
  );
  useLayoutEffect(
    () => () => {
      stopWaiting.current?.();
      stopWaiting.current = null;
      onReady(id, undefined);
    },
    [id, onReady],
  );
  return (
    <RunSelectionProvider value={selection}>
      <RunReadiness value={{ report, shown }}>{children}</RunReadiness>
    </RunSelectionProvider>
  );
}

const ARRIVE = EMPTY_STATE_ARRIVE;

function RunEmptyState({ note }: { note: string | null }) {
  const selection = useRunSelection();
  const start = selection?.start;
  const actions = useContext(ProcessSheetActions);
  const reduceMotion = useReducedMotion();
  const settled = useScreenSettled();
  const arriving = useScreenArriving();
  const [entrancePending, setEntrancePending] = useState(arriving);
  useEffect(() => {
    if (!start) return;
    function begin(event: KeyboardEvent) {
      if (event.key !== 'Enter' || event.altKey || event.shiftKey) return;
      if (!(event.metaKey || event.ctrlKey) || event.defaultPrevented) return;
      const target = event.target;
      if (
        target instanceof HTMLElement &&
        target.closest('input, textarea, select, [contenteditable]')
      )
        return;
      event.preventDefault();
      void start?.();
    }
    document.addEventListener('keydown', begin);
    return () => document.removeEventListener('keydown', begin);
  }, [start]);
  return (
    <main
      id="main"
      tabIndex={-1}
      className="grid min-h-full place-items-center px-6 py-16 max-sm:px-4"
    >
      <m.div
        className="grid max-w-88 justify-items-center gap-7 text-center"
        initial={entrancePending && !reduceMotion ? 'hidden' : false}
        animate={
          entrancePending && !settled && !reduceMotion ? 'hidden' : 'shown'
        }
        onAnimationStart={(variant) => {
          if (variant === 'shown') setEntrancePending(false);
        }}
        transition={{ staggerChildren: reduceMotion ? 0 : STAGGER_ARRIVE }}
      >
        <h1 className="sr-only">{note ?? 'No run selected'}</h1>
        <m.div variants={ARRIVE} className="mb-1">
          <StateIllustration name="isometric" className="text-muted" />
        </m.div>
        <div className="grid gap-3">
          <m.p
            variants={ARRIVE}
            className="text-title text-primary font-medium text-balance"
          >
            Choose a run, or start a new one.
          </m.p>
          <m.p
            variants={ARRIVE}
            className="text-dense text-muted-strong grid gap-0.5 font-medium text-balance"
          >
            <span>
              The agent <b className="text-emphasis font-semibold">checks</b>{' '}
              the work.
            </span>
            <span>
              Nothing ships until you{' '}
              <b className="text-emphasis font-semibold">approve</b> it.
            </span>
          </m.p>
        </div>
        <m.div
          variants={ARRIVE}
          className="flex flex-wrap justify-center gap-2"
        >
          <Button
            variant="primary"
            size="medium"
            aria-disabled={start ? undefined : 'true'}
            aria-keyshortcuts={start ? 'Meta+Enter Control+Enter' : undefined}
            onPress={start ? () => void start() : undefined}
          >
            Start run
            <KeyHint
              keys={['mod', 'enter']}
              on="button-primary"
              className="-me-1 pointer-coarse:hidden"
            />
          </Button>
          {actions ? (
            <Button size="medium" onPress={actions.showInstructions}>
              Review instructions
            </Button>
          ) : null}
        </m.div>
      </m.div>
    </main>
  );
}
