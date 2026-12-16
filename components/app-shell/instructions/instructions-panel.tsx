'use client';

import * as m from 'motion/react-m';
import { AnimatePresence } from 'motion/react';
import { useReducedMotion } from '@/components/ui/reduced-motion';
import { Dialog, DialogTrigger, Heading, Popover } from 'react-aria-components';
import { useEffect, useEffectEvent, useState, type ReactNode } from 'react';
import {
  DURATION_PANE,
  DURATION_STATE,
  EASE_OUT_EMPHASIZED,
  EASE_OUT,
} from '@/lib/ui/motion';
import CircleHalfFill from 'blode-icons-react/icons/circle-half-fill';
import Check from 'blode-icons-react/icons/checkmark-1-filled';
import { RunStatusIcon } from '@/components/ui/run-status-icon';
import { AlertBox } from '@/components/ui/alert-box';
import { useEdgeScroll } from '@/components/ui/edge-scroll';
import { Button } from '@/components/ui/button';
import { FilterTabs } from '@/components/ui/filter-tabs';
import { KeyHint } from '@/components/ui/key-hint';
import { MORPH_WORDS_MS, MorphingText } from '@/components/ui/morphing-text';
import { TabSwap, useSwap } from '@/components/ui/swap';
import { Tooltip } from '@/components/ui/tooltip';
import { cx } from '@/lib/ui/cx';
import { diffText, paragraphsOf } from '@/lib/shell/instruction-diff';
import type { ProcessSummary } from '@/lib/shell/model';
import type { AsideView } from '@/components/app-shell/drawer-aside';
import { SECTION } from '@/components/app-shell/process/panel-parts';
import { useRunSelection } from '@/components/app-shell/runs/run-selection';
import { liveRange, useInstructions } from './instructions-store';
import { TextDiff } from './text-diff';
import { plural } from '@/lib/ui/plural';

const pad = (n: number) => String(n).padStart(2, '0');

const FIELD =
  'field text-body text-primary field-sizing-content w-full resize-none leading-relaxed';

function Clauses({ text }: { text: string }) {
  return (
    <ol className="text-body grid gap-1 leading-relaxed">
      {paragraphsOf(text).map((paragraph, index) => (
        <li key={index} className="clause-row whitespace-pre-line">
          <span aria-hidden="true" className="clause-number value text-micro">
            {pad(index + 1)}
          </span>
          <span>{paragraph}</span>
        </li>
      ))}
    </ol>
  );
}

export function InstructionsPanel({
  process,
  aside,
  onShowVersion,
  onEdit,
}: {
  process: ProcessSummary;
  aside: AsideView | null;
  onShowVersion: (version: string) => void;
  onEdit: () => void;
}) {
  const store = useInstructions(process.id, process.instructions);
  const strip = useEdgeScroll<HTMLOListElement>();
  const { current, versions, next, draft } = store;
  const editing = aside?.kind === 'edit';
  const showing = aside?.kind === 'version' ? aside.version : null;
  const runs = useRunSelection()?.runs ?? process.runs;
  const ranUnder = (version: string) =>
    runs.filter((run) => run.instructionsVersion === version).length;

  return (
    <>
      {store.earlier.length ? (
        <div role="note" className="text-meta text-muted grid gap-2 px-4 py-3">
          <p>
            Versions published in this browser were kept only here. Publish one
            again to keep it.
          </p>
          <ul className="grid gap-2">
            {store.earlier.map((one, index) => (
              <li key={index} className="flex items-center gap-3">
                <span className="value text-micro">{one.label}</span>
                <Button
                  size="small"
                  aria-label={`Draft from the version ${one.label.toLowerCase()}`}
                  onPress={() => {
                    store.saveDraft(one.text);
                    onEdit();
                  }}
                >
                  Draft from it
                </Button>
              </li>
            ))}
          </ul>
          <div>
            <Button size="small" onPress={store.dismissEarlier}>
              Dismiss
            </Button>
          </div>
        </div>
      ) : null}
      <ol
        ref={strip}
        className="sheet-list edge-scroll"
        aria-labelledby={SECTION.instructions.id}
      >
        {draft !== null ? (
          <li>
            <VersionRow
              version={next}
              state="draft"
              when="Not published"
              open={editing}
              onPress={onEdit}
            />
          </li>
        ) : null}
        {[...versions].reverse().map((version, reversed) => {
          const index = versions.length - 1 - reversed;
          const count = ranUnder(version.version);
          return (
            <li key={version.version}>
              <VersionRow
                version={version.version}
                state={version === current ? 'current' : null}
                when={liveRange(versions, index)}
                runs={count === 0 ? 'No runs' : plural(count, 'run')}
                open={showing === version.version}
                onPress={() => onShowVersion(version.version)}
              />
            </li>
          );
        })}
      </ol>
    </>
  );
}

const STATE = {
  current: {
    label: 'Live',
    Icon: () => <RunStatusIcon status="completed" size={14} />,
  },
  draft: {
    label: 'Draft',
    Icon: () => <CircleHalfFill size={14} aria-hidden />,
  },
} as const;

function VersionRow({
  version,
  state,
  when,
  runs,
  open,
  onPress,
}: {
  version: string;
  state: keyof typeof STATE | null;
  when: string;
  runs?: string;
  open: boolean;
  onPress: () => void;
}) {
  const shown = state ? STATE[state] : null;
  return (
    <button
      type="button"
      className="sheet-row instruction-row"
      data-state={state ?? undefined}
      aria-label={[shown ? `${version} · ${shown.label}` : version, when, runs]
        .filter(Boolean)
        .join(', ')}
      aria-expanded={open}
      data-current={open ? '' : undefined}
      onClick={onPress}
    >
      <span
        aria-hidden="true"
        className="sheet-row-day instruction-row-version value"
      >
        {version}
      </span>
      <span aria-hidden="true" className="instruction-row-state text-micro">
        {shown ? (
          <>
            {shown.label}
            <shown.Icon />
          </>
        ) : null}
      </span>
      <span
        aria-hidden="true"
        className="sheet-row-when value text-micro tracking-wider"
      >
        {when}
      </span>
      <span aria-hidden="true" className="instruction-row-runs text-meta">
        {runs}
      </span>
    </button>
  );
}

type InstructionsAsideView = Extract<AsideView, { kind: 'version' | 'edit' }>;

export function InstructionDetail({
  process,
  view,
  swapping,
  crossing = false,
  onEdit,
  onDone,
  renderPanel,
}: {
  process: ProcessSummary;
  view: InstructionsAsideView;
  swapping: boolean;
  crossing?: boolean;
  onEdit: () => void;
  onDone: (version?: string) => void;
  renderPanel: (band: ReactNode, body: ReactNode) => ReactNode;
}) {
  const store = useInstructions(process.id, process.instructions);
  const { versions, current, next, draft } = store;

  const isEdit = view.kind === 'edit';
  const index = isEdit
    ? -1
    : versions.findIndex((entry) => entry.version === view.version);
  const to = isEdit ? undefined : versions[index];
  const from = !isEdit && index > 0 ? versions[index - 1] : undefined;

  const [shown, setShown] = useState<'text' | 'changes'>(
    !isEdit && from ? view.face : 'text',
  );
  const [step, setStep] = useState<'write' | 'review'>('write');
  const [confirming, setConfirming] = useState(false);
  const [note, setNote] = useState('');
  const [publishing, setPublishing] = useState(false);
  const [already, setAlready] = useState<string | null>(null);
  const [edited, setEdited] = useState(false);

  const viewSignature = isEdit
    ? 'edit'
    : `version:${view.version}:${view.face}`;
  const [prevSignature, setPrevSignature] = useState(viewSignature);
  if (prevSignature !== viewSignature) {
    setPrevSignature(viewSignature);
    if (isEdit) {
      setStep('write');
      setConfirming(false);
      setNote('');
      setPublishing(false);
      setAlready(null);
      setEdited(false);
    } else {
      setShown(from ? view.face : 'text');
    }
  }

  const normalised = paragraphsOf(draft ?? current.text).join('\n\n');
  const pending = diffText(current.text, normalised);
  const changed = pending.paragraphsChanged > 0 && normalised !== '';

  const body = useSwap(
    isEdit ? step : 'write',
    (_, nextStep) => (nextStep === 'review' ? 'up' : 'down'),
    isEdit,
  );
  const mode: EditorActions =
    step === 'review' ? 'review' : confirming ? 'confirm-discard' : 'write';

  const review = () => {
    if (!isEdit || !changed) return;
    setConfirming(false);
    setAlready(null);
    setStep('review');
  };
  const publish = () => {
    if (store.publishing) return;
    store.publish(normalised, note.trim() || null).then(
      ({ version, created }) => {
        setPublishing(false);
        if (created) onDone();
        else setAlready(version.version);
      },
      () => undefined,
    );
  };
  const advance = useEffectEvent(() => {
    if (mode === 'write') review();
    else if (mode === 'review') setPublishing(true);
  });
  useEffect(() => {
    if (!isEdit || swapping) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== 'Enter' || !(event.metaKey || event.ctrlKey)) return;
      if (event.altKey || event.shiftKey || event.defaultPrevented) return;
      event.preventDefault();
      advance();
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [isEdit, swapping]);

  if (!isEdit && !to) return null;

  const isCurrent = !isEdit && to === current;
  const changesLabel = from ? `Changes from ${from.version}` : '';

  const LABELS = {
    write: { secondary: 'Discard draft', primary: 'Review changes' },
    'confirm-discard': { secondary: 'Keep writing', primary: 'Discard' },
    review: { secondary: 'Back to writing', primary: `Publish ${next}` },
  }[mode];
  const blocked = mode === 'write' && !changed;
  const pressSecondary = () => {
    if (mode === 'write') setConfirming(true);
    else if (mode === 'confirm-discard') setConfirming(false);
    else setStep('write');
  };
  const pressPrimary = () => {
    if (mode === 'write') review();
    else if (mode === 'confirm-discard') {
      store.discardDraft();
      onDone();
    }
  };

  const editActions = (
    <div className="swap-band-fade flex items-center gap-1.5">
      <Button size="small" onPress={pressSecondary}>
        <MorphingText text={LABELS.secondary} duration={MORPH_WORDS_MS} />
      </Button>
      <PublishNote
        version={next}
        note={note}
        onNote={setNote}
        isOpen={publishing}
        onOpenChange={(open) => {
          setPublishing(open && mode === 'review');
          if (open) store.resetPublish();
        }}
        onPublish={publish}
        working={store.publishing}
        failure={store.publishError}
      >
        <Tooltip
          label="No changes yet"
          placement="bottom"
          isDisabled={!blocked}
        >
          <Button
            size="small"
            variant={mode === 'confirm-discard' ? 'danger' : 'primary'}
            aria-disabled={blocked || undefined}
            aria-keyshortcuts={
              mode === 'confirm-discard'
                ? undefined
                : 'Meta+Enter Control+Enter'
            }
            onPress={pressPrimary}
          >
            <span className="inline-flex items-center">
              <span className="relative flex-none overflow-clip">
                <MorphingText text={LABELS.primary} duration={MORPH_WORDS_MS} />
              </span>
              <span
                className="band-collapse draft-key"
                data-open={
                  (mode !== 'confirm-discard' && !blocked) || undefined
                }
                aria-hidden="true"
              >
                <span className="flex justify-end">
                  <KeyHint
                    keys={['mod', 'enter']}
                    on="button-primary"
                    className="ps-2 pointer-coarse:hidden"
                  />
                </span>
              </span>
            </span>
          </Button>
        </Tooltip>
      </PublishNote>
    </div>
  );

  return renderPanel(
    <div className="sheet-head instruction-band swap-band" inert={swapping}>
      <div className="flex min-w-0 items-center gap-2">
        <DraftSummary
          version={isEdit ? next : to!.version}
          stateLabel={
            isEdit ? STATE.draft.label : isCurrent ? STATE.current.label : null
          }
          saved={isEdit && edited && step === 'write'}
          summary={
            isEdit
              ? { from: current.version, diff: pending, changed }
              : undefined
          }
        />
        {!isEdit && to ? (
          <span
            className={cx(
              'instruction-tabs min-w-0',
              crossing && 'swap-band-fade',
            )}
          >
            <FilterTabs
              size="small"
              tabs={[
                {
                  key: 'text',
                  short: 'Text',
                  label: `Text of ${to.version}`,
                },
                {
                  key: 'changes',
                  short: 'Changes',
                  label: from
                    ? changesLabel
                    : `No changes: ${to.version} is the first version`,
                  disabled: !from,
                },
              ]}
              selected={from ? shown : 'text'}
              onChange={setShown}
              leadKey={null}
              collapseToMenu={false}
              ariaLabel={`Instructions ${to.version}`}
              menuLabel="Other views"
            />
          </span>
        ) : null}
      </div>
      {isEdit ? (
        editActions
      ) : isCurrent ? null : (
        <Button
          size="small"
          className="swap-band-fade shrink-0"
          onPress={() => {
            store.saveDraft(to!.text);
            onEdit();
          }}
        >
          {`Draft from ${to!.version}`}
        </Button>
      )}
    </div>,
    isEdit ? (
      <m.div key={body.shown} {...body.layer}>
        {body.shown === 'review' ? (
          <div
            className="grid gap-4 p-5 outline-none"
            tabIndex={-1}
            ref={focusInPlace}
            aria-label={`Changes from ${current.version}, review`}
          >
            {already ? (
              <div className="flex flex-wrap items-center gap-3">
                <p role="status" className="text-dense">
                  That is {already}. These instructions are already published,
                  so no new version was made.
                </p>
                <Button
                  size="small"
                  onPress={() => {
                    store.discardDraft();
                    onDone(already);
                  }}
                >
                  Open {already}
                </Button>
              </div>
            ) : null}
            <TextDiff
              before={current.text}
              after={normalised}
              label={`Changes from ${current.version}`}
            />
          </div>
        ) : (
          <div className="relative p-5">
            <textarea
              value={draft ?? current.text}
              onChange={(event) => {
                store.saveDraft(event.target.value);
                setEdited(true);
              }}
              onFocus={() => setEdited(false)}
              onBlur={() => setEdited(false)}
              aria-label={`Instructions, draft of ${next}`}
              ref={focusInPlace}
              className={cx(FIELD, 'draft-field min-h-80')}
            />
            <DraftNumbers text={draft ?? current.text} />
          </div>
        )}
      </m.div>
    ) : (
      <TabSwap selected={shown} className="p-5">
        {(face) =>
          face === 'changes' && from ? (
            <TextDiff
              before={from.text}
              after={to!.text}
              label={changesLabel}
            />
          ) : (
            <Clauses text={to!.text} />
          )
        }
      </TabSwap>
    ),
  );
}

type EditorActions = 'write' | 'confirm-discard' | 'review';

function PublishNote({
  version,
  note,
  onNote,
  isOpen,
  onOpenChange,
  onPublish,
  working,
  failure,
  children,
}: {
  version: string;
  note: string;
  onNote: (note: string) => void;
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  onPublish: () => void;
  working: boolean;
  failure: string | null;
  children: ReactNode;
}) {
  return (
    <DialogTrigger isOpen={isOpen} onOpenChange={onOpenChange}>
      {children}
      <Popover
        placement="bottom end"
        offset={6}
        className="popover-motion control-face surface-popover rounded-shell w-[min(20rem,calc(100vw-2rem))]"
      >
        <Dialog className="outline-none">
          <div
            className="grid gap-3 p-3"
            onKeyDown={(event) => {
              if (event.key !== 'Enter' || !(event.metaKey || event.ctrlKey))
                return;
              event.preventDefault();
              onPublish();
            }}
          >
            <Heading
              slot="title"
              className="rule-below text-dense -mx-4 -mt-4 px-4 py-3 font-medium"
            >
              Publish {version}
            </Heading>
            <label className="text-meta text-muted grid gap-1.5">
              Why this change (optional)
              <textarea
                value={note}
                onChange={(event) => onNote(event.target.value)}
                placeholder="What went wrong, or what the process should do differently"
                autoFocus
                className={cx(FIELD, 'text-dense min-h-20 px-3 py-2.5')}
              />
            </label>
            {failure ? <AlertBox size="compact">{failure}</AlertBox> : null}
            <div className="rule-above -mx-4 -mb-4 flex justify-end px-4 py-3">
              <Button
                size="small"
                variant="primary"
                aria-disabled={working || undefined}
                onPress={onPublish}
              >
                <MorphingText
                  text={working ? 'Publishing…' : `Publish ${version}`}
                  duration={MORPH_WORDS_MS}
                />
                <KeyHint
                  keys={['mod', 'enter']}
                  on="button-primary"
                  className="-me-1 pointer-coarse:hidden"
                />
              </Button>
            </div>
          </div>
        </Dialog>
      </Popover>
    </DialogTrigger>
  );
}

function DraftNumbers({ text }: { text: string }) {
  const parts = numberedParts(text);
  return (
    <div aria-hidden="true" className="draft-numbers text-body leading-relaxed">
      {parts.map((part, index) =>
        part.number === null ? (
          part.text
        ) : (
          <span key={index}>
            {part.lead}
            <span className="draft-number">
              <span className="clause-number value text-micro">
                {pad(part.number)}
              </span>
            </span>
            {part.text}
          </span>
        ),
      )}
      {'\u200b'}
    </div>
  );
}

function numberedParts(text: string) {
  const pieces = text.split(/(\n\s*\n)/);
  const numbers = pieces.map((piece, index): number =>
    index % 2 === 0 && piece.trim() ? 1 : 0,
  );
  return pieces.map((piece, index) => {
    if (!numbers[index]) return { number: null, lead: '', text: piece };
    const line = piece.lastIndexOf('\n', piece.search(/\S/)) + 1;
    return {
      number: numbers.slice(0, index + 1).reduce((sum, n) => sum + n, 0),
      lead: piece.slice(0, line),
      text: piece.slice(line),
    };
  });
}

function focusInPlace(element: HTMLElement | null) {
  element?.focus({ preventScroll: true });
}

const SAVED_WORD_MS = 2000;

function useFirstSave(saved: boolean) {
  const [was, setWas] = useState(saved);
  const [announcing, setAnnouncing] = useState(false);
  if (saved !== was) {
    setWas(saved);
    if (saved) setAnnouncing(true);
  }
  useEffect(() => {
    if (!announcing) return;
    const timer = window.setTimeout(() => setAnnouncing(false), SAVED_WORD_MS);
    return () => window.clearTimeout(timer);
  }, [announcing]);
  return announcing;
}

function DraftSummary({
  version,
  stateLabel,
  saved,
  summary,
}: {
  version: string;
  stateLabel: string | null;
  saved: boolean;
  summary?: {
    from: string;
    diff: ReturnType<typeof diffText>;
    changed: boolean;
  };
}) {
  const paragraphs = summary?.diff.paragraphs.length ?? 0;
  const touched = summary?.diff.paragraphsChanged ?? 0;
  const strip = `${touched} of ${plural(paragraphs, 'paragraph')} changed`;
  return (
    <div className="flex min-w-0 items-center gap-5">
      <span
        className="draft-pill text-meta text-primary shrink-0 whitespace-nowrap"
        data-saved={saved || undefined}
      >
        <MorphingText
          text={stateLabel ? `${version} ${stateLabel}` : version}
          duration={MORPH_WORDS_MS}
        />
        {summary ? <DraftSaved saved={saved} /> : null}
      </span>
      {summary ? (
        <span className="swap-band-fade text-meta flex min-w-0 items-center gap-3 whitespace-nowrap">
          <Tooltip
            label={
              summary.changed ? strip : `No changes from ${summary.from} yet`
            }
            placement="bottom"
          >
            <span
              role="img"
              aria-label={
                summary.changed ? strip : `No changes from ${summary.from} yet`
              }
              tabIndex={0}
              className="draft-glance"
            >
              <DraftMap diff={summary.diff} />
            </span>
          </Tooltip>
          {summary.changed ? (
            <span className="flex items-center gap-1">
              <AnimatePresence initial={false}>
                {summary.diff.wordsAdded > 0 ? (
                  <DraftCount
                    key="added"
                    kind="added"
                    value={summary.diff.wordsAdded}
                  />
                ) : null}
                {summary.diff.wordsRemoved > 0 ? (
                  <DraftCount
                    key="removed"
                    kind="removed"
                    value={summary.diff.wordsRemoved}
                  />
                ) : null}
              </AnimatePresence>
            </span>
          ) : (
            <span className="text-muted">
              No changes from {summary.from} yet
            </span>
          )}
        </span>
      ) : null}
    </div>
  );
}

function DraftSaved({ saved }: { saved: boolean }) {
  const announcing = useFirstSave(saved);
  return (
    <>
      <span
        className="band-collapse"
        data-open={saved || undefined}
        aria-hidden="true"
      >
        <span>
          <span className="draft-saved-face text-micro">
            <Check aria-hidden className="draft-saved-check" />
            <span
              className="band-collapse draft-saved-word"
              data-open={announcing || undefined}
            >
              <span>Saved</span>
            </span>
          </span>
        </span>
      </span>
      <span className="sr-only" role="status">
        {announcing ? 'Draft saved' : ''}
      </span>
    </>
  );
}

function DraftCount({
  kind,
  value,
}: {
  kind: 'added' | 'removed';
  value: number;
}) {
  const reduceMotion = useReducedMotion();
  const label = `${plural(value, 'word')} ${kind}`;
  return (
    <Tooltip label={label} placement="bottom">
      <m.span
        role="img"
        aria-label={label}
        tabIndex={0}
        className="draft-count draft-glance value"
        data-kind={kind}
        initial={reduceMotion ? false : { opacity: 0, scale: 0.8 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={reduceMotion ? undefined : { opacity: 0, scale: 0.8 }}
        transition={{
          duration: reduceMotion ? 0 : DURATION_STATE,
          ease: EASE_OUT,
        }}
      >
        <span aria-hidden="true">{kind === 'added' ? '+' : '−'}</span>
        <RollingFigure value={value} />
      </m.span>
    </Tooltip>
  );
}

function RollingFigure({ value }: { value: number }) {
  const reduceMotion = useReducedMotion();
  const [last, setLast] = useState(value);
  const [rising, setRising] = useState(true);
  if (value !== last) {
    setRising(value > last);
    setLast(value);
  }
  const digits = String(value).split('');
  const from = rising ? '100%' : '-100%';
  const to = rising ? '-100%' : '100%';
  return (
    <span className="draft-figure">
      <AnimatePresence initial={false}>
        {digits.map((digit, index) => {
          const place = digits.length - 1 - index;
          return (
            <m.span
              key={place}
              className="draft-figure-place"
              initial={reduceMotion ? false : { width: 0, opacity: 0 }}
              animate={{ width: 'auto', opacity: 1 }}
              exit={reduceMotion ? undefined : { width: 0, opacity: 0 }}
              transition={{
                duration: reduceMotion ? 0 : DURATION_STATE,
                ease: EASE_OUT,
              }}
            >
              <AnimatePresence initial={false}>
                <m.span
                  key={digit}
                  initial={reduceMotion ? false : { y: from, opacity: 0 }}
                  animate={{ y: '0%', opacity: 1 }}
                  exit={reduceMotion ? undefined : { y: to, opacity: 0 }}
                  transition={{
                    duration: reduceMotion ? 0 : DURATION_PANE,
                    ease: EASE_OUT_EMPHASIZED,
                  }}
                >
                  {digit}
                </m.span>
              </AnimatePresence>
            </m.span>
          );
        })}
      </AnimatePresence>
    </span>
  );
}

const MAX_MARKS = 16;
const MARK = { width: '0.25rem', marginInlineEnd: '0.125rem', opacity: 1 };
const NO_MARK = { width: '0rem', marginInlineEnd: '0rem', opacity: 0 };

function DraftMap({ diff }: { diff: ReturnType<typeof diffText> }) {
  const reduceMotion = useReducedMotion();
  const kinds = diff.paragraphs.map(markKind);
  const keys = paragraphKeys(diff.paragraphs);
  const per = Math.ceil(kinds.length / MAX_MARKS) || 1;
  const marks = Array.from(
    { length: Math.ceil(kinds.length / per) },
    (_, at) => ({
      key: per === 1 ? keys[at]! : `run-${at}`,
      kind: strongest(kinds.slice(at * per, at * per + per)),
    }),
  );
  return (
    <span aria-hidden="true" className="draft-map">
      <AnimatePresence initial={false}>
        {marks.map(({ key, kind }) => (
          <m.span
            key={key}
            data-kind={kind}
            initial={reduceMotion ? false : NO_MARK}
            animate={MARK}
            exit={reduceMotion ? undefined : NO_MARK}
            transition={{
              duration: reduceMotion ? 0 : DURATION_PANE,
              ease: EASE_OUT_EMPHASIZED,
            }}
          />
        ))}
      </AnimatePresence>
    </span>
  );
}

function paragraphKeys(
  paragraphs: ReturnType<typeof diffText>['paragraphs'],
): string[] {
  let before = 0;
  let added = 0;
  return paragraphs.map((paragraph) => {
    if (paragraph.kind === 'added') return `new-${before}-${added++}`;
    added = 0;
    return `was-${before++}`;
  });
}

type MarkKind = 'same' | 'added' | 'removed' | 'both';

function markKind(
  paragraph: ReturnType<typeof diffText>['paragraphs'][number],
): MarkKind {
  if (paragraph.kind !== 'changed') return paragraph.kind;
  const added = paragraph.segments.some((segment) => segment.kind === 'added');
  const removed = paragraph.segments.some(
    (segment) => segment.kind === 'removed',
  );
  return added && removed ? 'both' : added ? 'added' : 'removed';
}

function strongest(kinds: MarkKind[]): MarkKind {
  const added = kinds.some((kind) => kind === 'added' || kind === 'both');
  const removed = kinds.some((kind) => kind === 'removed' || kind === 'both');
  return added && removed
    ? 'both'
    : added
      ? 'added'
      : removed
        ? 'removed'
        : 'same';
}
