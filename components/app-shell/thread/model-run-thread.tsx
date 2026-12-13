'use client';

import * as m from 'motion/react-m';
import { AnimatePresence } from 'motion/react';
import { useReducedMotion } from '@/components/ui/reduced-motion';
import {
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { ProcessSheetActions } from '@/components/app-shell/process/process-sheet';
import {
  Thread,
  useThreadArrivals,
} from '@/components/app-shell/thread/thread-arrivals';
import { ResponseSection } from '@/components/app-shell/thread/thread-page';
import type { ThreadLook } from '@/components/app-shell/thread/thread-step';
import { AlertBox } from '@/components/ui/alert-box';
import { Button } from '@/components/ui/button';
import { Fold } from '@/components/ui/fold';
import { MorphingText } from '@/components/ui/morphing-text';
import { HeightSwap, useHeightSwap } from '@/components/ui/height-swap';
import { SmoothHeight } from '@/components/ui/smooth-height';
import {
  DURATION_STATE,
  DURATION_LEAVE,
  EASE_OUT_EMPHASIZED,
  prefersReducedMotion,
  EASE_OUT,
} from '@/lib/ui/motion';
import { motionTime } from '@/lib/ui/motion-time';
import type {
  Application,
  CellChange,
  Proposal,
  ProposalActivity,
  StreamedPart,
} from '@/lib/engine/types';
import {
  describeEvent,
  modelRunAnnouncement,
  modelRunStepsAt,
  type ModelRunFacts,
  type ModelRunStage,
} from '@/lib/shell/model-run';
import { type HeldWriteCheck } from '@/components/engine/write-controls';
import type { DataTabs } from '@/components/engine/data-drawer';
import { SheetReadCard, type RunRead } from '@/components/engine/read-step';
import { Reveal } from '@/components/ui/reveal';
import { ScrollBox } from '@/components/ui/scrollbar';
import { useScreenSettled } from '@/components/ui/screen-settled';
import { useRunDebug } from '@/components/engine/run-parts';
import type { ModelPlan } from '@/lib/models';
import {
  InstructionsText,
  RunModelLabel,
  RunNote,
} from '@/components/engine/run-parts';
import { ProposalTable } from '@/components/engine/propose/proposal-table';
import type {
  Decision,
  ProposalField,
  CheckReply,
} from '@/components/engine/propose/types';
import { SOURCE_KINDS, type SourceKind } from '@/lib/sources/model';
import BoltFilled from 'blode-icons-react/icons/bolt-filled';
import ChevronLeft from 'blode-icons-react/icons/chevron-left';
import ChevronRight from 'blode-icons-react/icons/chevron-right';
import { plural } from '@/lib/ui/plural';
import { Approval, Fact } from './model-run-approval';

export type OutputWrite = {
  id: string;
  kind: SourceKind;
  title: string;
  key: string;
  url?: string;
  resourceIds?: Record<string, number>;
  changes: CellChange[];
};

export type ModelRunView = {
  stage: ModelRunStage;
  facts: ModelRunFacts;
  fields: ProposalField[];
  instructions: {
    version: string;
    text: string;
    note?: string | null;
    modelPlan?: ModelPlan | null;
  };
  sourceKind: SourceKind;
  read: RunRead | null;
  data?: DataTabs;
  activity: ProposalActivity | null;
  review: {
    proposal: Proposal;
    names: Record<string, string>;
    decisions: Record<string, Decision>;
  } | null;
  write: {
    outputs: OutputWrite[];
    problems: string[];
    error?: string | null;
    held?: HeldWriteCheck[];
    applicationStatus?: Application['status'];
    preview?: { tab?: string; tabExists: boolean };
    noChanges?: boolean;
    writtenAt: string | null;
  } | null;
};

export type ModelRunActions = {
  onDecide: (changes: Record<string, Decision | null>, words: string) => void;
  onConfirmDecisions?: () => void;
  onCheck: (
    key: string,
    values: Record<string, number>,
  ) => Promise<CheckReply | null>;
  onRetry?: () => void;
  onStartMock?: () => void;
  onWrite?: (acknowledged: string[]) => void;
  onUndo?: () => void;
  busy?: boolean;
  announced?: string;
};

export function ModelRunThread({
  run,
  actions,
  look = 'proposed',
  keepOpen = false,
  enterFirst = false,
}: {
  run: ModelRunView;
  actions: ModelRunActions;
  look?: ThreadLook;
  keepOpen?: boolean;
  enterFirst?: boolean;
}) {
  const { stage, facts } = run;
  const steps = modelRunStepsAt(stage, facts);
  const arrivals = useThreadArrivals(
    stage,
    steps.map((step) => step.id),
    look,
    enterFirst,
  );
  const stopped = stage === 'stopped' ? facts.stopped : null;
  const shownRead = stage === 'reading' ? null : run.read;
  const [revealingRead, setRevealingRead] = useState(false);
  const [prevReadId, setPrevReadId] = useState<string | null>(
    shownRead?.id ?? null,
  );
  const nextReadId = shownRead?.id ?? null;
  if (prevReadId !== nextReadId) {
    setPrevReadId(nextReadId);
    setRevealingRead(
      nextReadId !== null && arrivals.watched && !prefersReducedMotion(),
    );
  }

  const sheet = useContext(ProcessSheetActions);
  const sourceNoun = SOURCE_KINDS[run.sourceKind].noun;
  const version = run.instructions.version;
  const openInstructions = () =>
    sheet?.currentVersion === version
      ? sheet.showInstructions()
      : sheet?.showVersion(version);

  const boxes: Record<string, ReactNode> = {
    request:
      run.instructions.note || run.instructions.modelPlan ? (
        <div className="grid gap-3">
          {run.instructions.modelPlan ? (
            <RunModelLabel plan={run.instructions.modelPlan} />
          ) : null}
          {run.instructions.note ? (
            <RunNote text={run.instructions.note} />
          ) : null}
          <InstructionsText text={run.instructions.text} />
        </div>
      ) : (
        <InstructionsText text={run.instructions.text} />
      ),
    sources: (
      <HeightSwap contentKey={stopped?.at === 'sources' ? 'stopped' : 'read'}>
        {stopped?.at === 'sources' ? (
          <Stopped
            title={`Could not read the ${sourceNoun}`}
            reason={stopped.reason}
            again="Read again"
            {...actions}
          />
        ) : (
          <ResponseSection>
            <div className="grid gap-3">
              <Reveal
                show={facts.unfit.length > 0}
                gap="pb-3"
                className="-mb-3"
              >
                <AlertBox
                  title={`The ${sourceNoun} does not fit what this process reads. Fix it and start a new run:`}
                >
                  <ul className="list-disc pl-5">
                    {facts.unfit.map((problem) => (
                      <li key={problem}>{problem}</li>
                    ))}
                  </ul>
                </AlertBox>
              </Reveal>
              <SheetReadCard
                kind={run.sourceKind}
                read={shownRead}
                revealing={revealingRead}
                onRevealed={() => setRevealingRead(false)}
                data={run.data}
              />
            </div>
          </ResponseSection>
        )}
      </HeightSwap>
    ),
    evaluation: (
      <div className="grid gap-4">
        <Reveal
          show={stopped?.at === 'evaluation'}
          gap="pb-4"
          className="-mb-4"
        >
          {stopped?.at === 'evaluation' ? (
            <Stopped
              title="Could not finish the proposal"
              reason={stopped.reason}
              again="Propose again"
              {...actions}
            />
          ) : null}
        </Reveal>
        <ModelAt
          activity={run.activity}
          facts={facts}
          version={version}
          working={stage === 'evaluating'}
        />
      </div>
    ),
    review: run.review ? (
      <ResponseSection>
        <ProposalTable
          fields={run.fields}
          proposal={run.review.proposal}
          names={run.review.names}
          calculated={{ calculations: [], rows: {} }}
          decisions={run.review.decisions}
          readId={run.read?.id ?? ''}
          announced={actions.announced ?? ''}
          onDecide={actions.onDecide}
          onConfirm={actions.onConfirmDecisions}
          onCheck={actions.onCheck}
          icons
        />
      </ResponseSection>
    ) : null,
    commit: run.write ? (
      <ResponseSection>
        <Approval
          stage={stage}
          sourceKind={run.sourceKind}
          field={facts.subject.field}
          write={run.write}
          names={run.review?.names ?? {}}
          decisions={run.review?.decisions ?? {}}
          mismatch={facts.mismatch}
          {...actions}
        />
      </ResponseSection>
    ) : null,
  };

  return (
    <Thread
      arrivals={arrivals}
      steps={steps}
      boxes={boxes}
      look={look}
      announcement={
        arrivals.announced === 'ready_to_commit' && run.write?.noChanges
          ? 'Everything decided. Nothing to write.'
          : arrivals.announced === 'ready_to_commit' &&
              run.write?.applicationStatus === 'pending'
            ? 'Awaiting confirmation of the write.'
            : modelRunAnnouncement(arrivals.announced)
      }
      keepOpen={keepOpen}
      headingActions={{
        request: { label: version, onPress: openInstructions },
      }}
    />
  );
}

export function ModelAt({
  activity,
  facts,
  version,
  working,
  debug,
  rate = 1,
}: {
  activity: ProposalActivity | null;
  facts: ModelRunFacts;
  version: string;
  working: boolean;
  debug?: boolean;
  rate?: number;
}) {
  const runDebug = useRunDebug();
  const showDebug = debug ?? runDebug;
  const reduceMotion = useReducedMotion();
  const allLines = (activity?.events ?? []).flatMap((event) => {
    const eventLines = describeEvent(event, facts, version);
    return eventLines.map((line, index) => ({
      ...line,
      completesAnswer:
        event.kind === 'answered' && index === eventLines.length - 1,
    }));
  });
  const [shownCount, setShownCount] = useState(allLines.length);
  const [prevTotal, setPrevTotal] = useState(allLines.length);
  if (prevTotal !== allLines.length) {
    setPrevTotal(allLines.length);
    if (reduceMotion || !working || allLines.length <= shownCount) {
      setShownCount(allLines.length);
    } else if (allLines.length > shownCount) {
      setShownCount(shownCount + 1);
    }
  } else if (!working && shownCount < allLines.length) {
    setShownCount(allLines.length);
  }
  useEffect(() => {
    if (reduceMotion || !working || shownCount >= allLines.length) return;
    const timer = setTimeout(
      () => setShownCount((count) => Math.min(allLines.length, count + 1)),
      motionTime(720) / rate,
    );
    return () => clearTimeout(timer);
  }, [reduceMotion, working, shownCount, allLines.length, rate]);

  const lines = allLines.slice(0, shownCount);
  const draining = shownCount < allLines.length;
  const firstAt = lines[0]?.at;
  const tokens = activity?.tokens;
  const latest = activity?.events.at(-1);
  const waitingOn =
    !working || !latest
      ? null
      : latest.kind === 'asked'
        ? 'the answer'
        : latest.kind === 'answered' && latest.problems.length
          ? 'the corrected answer'
          : latest.kind === 'tried'
            ? 'the answer'
            : null;
  const [raw, setRaw] = useState(false);
  const rawId = useId();
  const showWaiting = Boolean(
    draining || (working && (!latest || waitingOn || activity?.writing)),
  );
  const [everWaited, setEverWaited] = useState(showWaiting);
  if (showWaiting && !everWaited) setEverWaited(true);

  const [initialKeys] = useState(
    () =>
      new Set([
        ...lines.map((line, index) => `${index}-${line.at}`),
        ...(showWaiting ? ['waiting'] : []),
      ]),
  );

  const streamThoughts = thoughtsFromActivity(activity);
  const [liveThoughts, setLiveThoughts] = useState<string[]>(() =>
    activity?.thought ? [activity.thought] : [],
  );
  const [viewedThought, setViewedThought] = useState<number | null>(null);
  const [thoughtDir, setThoughtDir] = useState<1 | -1>(1);
  if (
    activity &&
    activity.events.length === 0 &&
    !activity.thought &&
    liveThoughts.length > 0
  ) {
    setLiveThoughts([]);
    setViewedThought(null);
    setThoughtDir(1);
  } else if (activity?.thought && liveThoughts.at(-1) !== activity.thought) {
    setLiveThoughts([...liveThoughts, activity.thought]);
    if (viewedThought === null) setThoughtDir(1);
  }
  const thoughts = streamThoughts.length > 0 ? streamThoughts : liveThoughts;
  const activeThoughtIndex =
    viewedThought === null
      ? Math.max(0, thoughts.length - 1)
      : Math.min(viewedThought, Math.max(0, thoughts.length - 1));
  const activeThought = thoughts[activeThoughtIndex] ?? null;
  const parsedThought = activeThought ? thoughtParts(activeThought) : null;
  const logRef = useRef<HTMLOListElement>(null);
  const screenSettled = useScreenSettled();
  const [thoughtRevealed, setThoughtRevealed] = useState(
    () => !working && Boolean(activeThought),
  );
  const thoughtReady =
    Boolean(activeThought) &&
    (!working || lines.some((line) => line.completesAnswer));
  const thoughtOpen = thoughtReady && (reduceMotion || thoughtRevealed);

  useEffect(() => {
    const log = logRef.current;
    if (!log || !thoughtReady || thoughtOpen || !screenSettled) return;

    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const waitForLog = () => {
      if (cancelled) return;
      const transitions = log
        .getAnimations({ subtree: true })
        .filter(
          (animation) =>
            animation instanceof CSSTransition &&
            (animation.pending || animation.playState === 'running'),
        );
      if (transitions.length) {
        void Promise.allSettled(
          transitions.map((animation) => animation.finished),
        ).then(waitForLog);
      } else {
        timer = setTimeout(
          () => setThoughtRevealed(true),
          motionTime(150) / rate,
        );
      }
    };
    const frame = requestAnimationFrame(waitForLog);
    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
      clearTimeout(timer);
    };
  }, [thoughtReady, thoughtOpen, screenSettled, shownCount, showWaiting, rate]);

  const liveStatusText = activity?.writing
    ? 'Writing the answer'
    : waitingOn
      ? `Waiting for ${waitingOn}…`
      : 'Choosing a model…';
  const [statusText, setStatusText] = useState(liveStatusText);
  if (showWaiting && !draining && liveStatusText !== statusText) {
    setStatusText(liveStatusText);
  }

  const progressPct = activity?.writing
    ? Math.min(100, Math.round((activity.writing / facts.records) * 100))
    : 0;

  const arrive = {
    initial: reduceMotion ? false : { opacity: 0, y: 4 },
    animate: { opacity: 1, y: 0 },
    exit: reduceMotion ? undefined : { opacity: 0 },
    transition: {
      duration: reduceMotion ? 0 : DURATION_STATE,
      ease: EASE_OUT,
    },
  };
  const stream = activity?.stream ?? [];
  return (
    <div className="grid">
      <ol ref={logRef} aria-label="What happened" className="model-log">
        {lines.map((line, index) => {
          const key = `${index}-${line.at}`;
          const elapsed = elapsedSince(line.at, firstAt);
          return (
            <li
              key={key}
              className="model-log-item"
              data-entering={!initialKeys.has(key) || undefined}
              data-latest={
                (!showWaiting && index === lines.length - 1) || undefined
              }
              data-problem={line.problem || undefined}
              data-by={line.by}
            >
              <div className="model-log-clip">
                <div className="model-log-row">
                  <span aria-hidden className="model-log-dot" />
                  <span className="model-log-body">
                    {line.details ? (
                      <LineWithDetails
                        text={line.text}
                        details={line.details}
                      />
                    ) : (
                      <span className="text-pretty">{line.text}</span>
                    )}
                  </span>
                  {elapsed ? (
                    <time dateTime={line.at} className="model-log-time">
                      {elapsed}
                    </time>
                  ) : null}
                </div>
              </div>
            </li>
          );
        })}
        {everWaited ? (
          <li
            key="waiting"
            className="model-log-item"
            data-entering={!initialKeys.has('waiting') || undefined}
            data-pending={showWaiting || undefined}
            data-collapsed={!showWaiting || undefined}
            aria-hidden={!showWaiting || undefined}
          >
            <div className="model-log-clip">
              <div className="model-log-row">
                <span aria-hidden className="model-log-dot" />
                <span className="model-log-body flex flex-wrap items-center gap-x-2 gap-y-1">
                  <AnimatePresence mode="wait" initial={false}>
                    <m.span
                      key={statusText}
                      className="model-log-active"
                      initial={reduceMotion ? false : { opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={reduceMotion ? undefined : { opacity: 0 }}
                      transition={{
                        duration: reduceMotion ? 0 : DURATION_STATE,
                        ease: EASE_OUT,
                      }}
                    >
                      {statusText}
                    </m.span>
                  </AnimatePresence>
                  {activity?.writing ? (
                    <span className="inline-flex items-center gap-2">
                      <span className="text-micro text-muted tabular-nums">
                        <MorphingText
                          text={`${Math.min(activity.writing, facts.records)} of ${facts.records}`}
                        />
                      </span>
                      <span aria-hidden className="model-log-track">
                        <span
                          className="model-log-fill"
                          style={{ width: `${progressPct}%` }}
                        />
                      </span>
                    </span>
                  ) : null}
                </span>
              </div>
            </div>
          </li>
        ) : null}
      </ol>
      <Reveal show={Boolean(thoughtOpen)}>
        {parsedThought ? (
          <div className="pt-3">
            <AlertBox
              tone="neutral"
              title={
                parsedThought.title || thoughts.length > 1 ? (
                  <ThoughtSlide
                    slideKey={activeThoughtIndex}
                    direction={thoughtDir}
                    reduceMotion={Boolean(reduceMotion)}
                    className="model-thought-title"
                    textClassName="text-meta font-medium text-pretty"
                    text={parsedThought.title ?? ''}
                  />
                ) : undefined
              }
              trailing={
                thoughts.length > 1 ? (
                  <div
                    role="group"
                    aria-label="Thinking steps"
                    className="inline-flex items-center gap-1"
                  >
                    <span className="text-micro text-muted px-1 tabular-nums">
                      <span className="text-primary font-semibold">
                        <MorphingText text={String(activeThoughtIndex + 1)} />
                      </span>
                      {' / '}
                      <MorphingText text={String(thoughts.length)} />
                    </span>
                    <Button
                      size="xsmall"
                      shape="round"
                      className="size-6 px-0"
                      aria-label="Previous thinking step"
                      isDisabled={activeThoughtIndex <= 0}
                      onPress={() => {
                        setThoughtDir(-1);
                        setViewedThought(Math.max(0, activeThoughtIndex - 1));
                      }}
                    >
                      <ChevronLeft
                        aria-hidden
                        size={15}
                        strokeWidth={2.2}
                        className="flex-none"
                      />
                    </Button>
                    <Button
                      size="xsmall"
                      shape="round"
                      className="size-6 px-0"
                      aria-label="Next thinking step"
                      isDisabled={activeThoughtIndex >= thoughts.length - 1}
                      onPress={() => {
                        const next = activeThoughtIndex + 1;
                        setThoughtDir(1);
                        setViewedThought(
                          next >= thoughts.length - 1 ? null : next,
                        );
                      }}
                    >
                      <ChevronRight
                        aria-hidden
                        size={15}
                        strokeWidth={2.2}
                        className="flex-none"
                      />
                    </Button>
                  </div>
                ) : undefined
              }
            >
              {parsedThought.body ? (
                <ThoughtSlide
                  slideKey={activeThoughtIndex}
                  direction={thoughtDir}
                  reduceMotion={Boolean(reduceMotion)}
                  className="model-thought-body"
                  textClassName="text-meta leading-relaxed text-pretty whitespace-pre-line"
                  text={parsedThought.body}
                />
              ) : null}
            </AlertBox>
          </div>
        ) : null}
      </Reveal>
      <Fold open={Boolean(tokens && tokens.input + tokens.output > 0)}>
        {tokens && tokens.input + tokens.output > 0 ? (
          <div className="model-log-meta flex flex-wrap items-center gap-2 pt-3.5">
            <Fact text={`${thousands(tokens.input)} tokens in`} />
            <Fact text={`${thousands(tokens.output)} out`} />
            {tokens.thinking ? (
              <Fact text={`${thousands(tokens.thinking)} thinking`} />
            ) : null}
            {activity?.stepMs ? <Fact text={seconds(activity.stepMs)} /> : null}
          </div>
        ) : null}
      </Fold>
      <Fold open={showDebug && stream.length > 0}>
        {showDebug && stream.length > 0 ? (
          <div className="pt-3">
            <section
              aria-label="Debug"
              className="trial-setup rounded-shell grid gap-3 p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="readout text-muted">Debug</span>
                <Button
                  size="xsmall"
                  aria-expanded={raw}
                  aria-controls={rawId}
                  onPress={() => setRaw(!raw)}
                >
                  {raw ? 'Hide' : 'Show'} raw model output
                </Button>
              </div>
              <Fold open={raw} id={rawId}>
                <ModelOutput stream={stream} arrive={arrive} />
              </Fold>
            </section>
          </div>
        ) : null}
      </Fold>
    </div>
  );
}

function LineWithDetails({
  text,
  details,
}: {
  text: string;
  details: string[];
}) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <span className="grid justify-items-start gap-1.5">
      <span className="text-pretty">{text}</span>
      <Button
        size="xsmall"
        shape="round"
        aria-expanded={open}
        aria-controls={id}
        onPress={() => setOpen(!open)}
      >
        {open ? 'Hide' : 'Show'} each ({details.length})
      </Button>
      <Fold open={open} id={id} className="w-full">
        <ul className="text-meta text-muted grid gap-0.5 pt-0.5">
          {details.map((detail, index) => (
            <li key={index} className="text-pretty">
              {detail}
            </li>
          ))}
        </ul>
      </Fold>
    </span>
  );
}

function ModelOutput({
  stream,
  arrive,
}: {
  stream: StreamedPart[];
  arrive: Record<string, unknown>;
}) {
  return (
    <section aria-label="Model output" className="grid gap-2">
      <p className="readout text-muted">
        Model output · {plural(stream.length, 'part')}
      </p>
      <ol className="grid gap-2">
        <AnimatePresence initial={false}>
          {stream.map(({ at, from, part }, index) => {
            const { type, ...fields } = part;
            const shown = Object.keys(fields).length
              ? JSON.stringify(fields, null, 2)
              : null;
            return (
              <m.li key={index} className="grid gap-1" {...arrive}>
                <p className="text-meta flex flex-wrap items-baseline gap-x-2">
                  <span className="value font-medium">{type}</span>
                  {from === 'app' ? (
                    <span className="text-muted">sent back by the app</span>
                  ) : null}
                  <time
                    dateTime={at}
                    className="value text-muted ms-auto tabular-nums"
                  >
                    {clockMs(at)}
                  </time>
                </p>
                {shown ? (
                  <ScrollBox
                    as="pre"
                    tabIndex={0}
                    aria-label={`${type}, as it came`}
                    className="bg-surface-inset rounded-control value text-meta max-h-64 overflow-auto p-3 break-all whitespace-pre-wrap"
                  >
                    {shown}
                  </ScrollBox>
                ) : null}
              </m.li>
            );
          })}
        </AnimatePresence>
      </ol>
    </section>
  );
}

function thoughtsFromActivity(activity: ProposalActivity | null): string[] {
  if (!activity?.stream?.length) return [];
  const sections: string[] = [];
  for (const entry of activity.stream) {
    if (
      (entry.part.type === 'reasoning-start' ||
        entry.part.type === 'reasoning-delta' ||
        entry.part.type === 'reasoning') &&
      typeof entry.part.text === 'string'
    ) {
      for (const raw of entry.part.text.split(/\n(?=\*\*)/)) {
        const trimmed = raw.trim();
        if (trimmed) sections.push(trimmed);
      }
    }
  }
  return sections;
}

function thoughtParts(text: string): { title: string | null; body: string } {
  const match = /^…?\*\*(.+?)\*\*\s*([^]*)$/.exec(text);
  if (!match) return { title: null, body: text };
  return { title: match[1] ?? null, body: match[2] ?? '' };
}

function thoughtSlideVariants(reduceMotion: boolean) {
  return {
    enter: (dir: number) =>
      reduceMotion
        ? { opacity: 1, x: 0 }
        : { opacity: 0, x: dir * 18, transition: { duration: 0 } },
    center: {
      opacity: 1,
      x: 0,
      transition: {
        duration: reduceMotion ? 0 : DURATION_STATE,
        ease: EASE_OUT_EMPHASIZED,
      },
    },
    exit: (dir: number) => ({
      opacity: 0,
      x: reduceMotion ? 0 : dir * -18,
      transition: {
        duration: reduceMotion ? 0 : DURATION_LEAVE,
        ease: EASE_OUT,
      },
    }),
  };
}

function ThoughtSlide({
  slideKey,
  direction,
  reduceMotion,
  className,
  textClassName,
  text,
}: {
  slideKey: number;
  direction: 1 | -1;
  reduceMotion: boolean;
  className: string;
  textClassName: string;
  text: string;
}) {
  const { version, hold, ready, measure, onSettled } = useHeightSwap(
    slideKey,
    reduceMotion,
  );
  return (
    <SmoothHeight className={className} hold={hold} onSettled={onSettled}>
      <AnimatePresence mode="wait" initial={false} custom={direction}>
        <m.p
          key={version}
          ref={measure}
          custom={direction}
          inert={!ready}
          className={textClassName}
          variants={thoughtSlideVariants(reduceMotion)}
          initial="enter"
          animate={ready ? 'center' : 'enter'}
          exit="exit"
        >
          {text}
        </m.p>
      </AnimatePresence>
    </SmoothHeight>
  );
}

function Stopped({
  title,
  reason,
  again,
  onRetry,
  onStartMock,
  busy,
}: {
  title: string;
  reason: string;
  again: string;
  onRetry?: () => void;
  onStartMock?: () => void;
  busy?: boolean;
}) {
  return (
    <div className="grid gap-3">
      <AlertBox
        title={title}
        className="thread-stopped"
        action={
          onRetry ? (
            <Button size="small" isDisabled={busy} onPress={onRetry}>
              {again}
            </Button>
          ) : null
        }
      >
        {reason}
      </AlertBox>
      {onStartMock ? (
        <AlertBox
          tone="accent"
          className="thread-stopped"
          title={
            <span className="flex items-center gap-1.5">
              <BoltFilled
                aria-hidden
                size={14}
                className="alert-box-ink flex-none"
              />
              Try a mock run instead
            </span>
          }
          action={
            <Button size="small" variant="primary" onPress={onStartMock}>
              Start mock run
            </Button>
          }
        >
          Walk through the full flow with sample data — no live connection
          needed.
        </AlertBox>
      ) : null}
    </div>
  );
}

const elapsedSince = (iso: string, startIso: string | undefined) => {
  if (!startIso) return '';
  const delta = Math.max(0, Date.parse(iso) - Date.parse(startIso));
  const secs = Math.round(delta / 1000);
  return secs === 0 ? '0s' : `+${secs}s`;
};

const clock = (at: string) =>
  new Date(at).toLocaleTimeString('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

const seconds = (ms: number) =>
  ms < 60_000
    ? `${Math.max(1, Math.round(ms / 1000))}s`
    : `${Math.floor(ms / 60_000)}m ${Math.round((ms % 60_000) / 1000)}s`;

const clockMs = (at: string) =>
  `${clock(at)}.${String(new Date(at).getMilliseconds()).padStart(3, '0')}`;

const thousands = (count: number) =>
  count >= 1000 ? `${(count / 1000).toFixed(1)}k` : String(count);
