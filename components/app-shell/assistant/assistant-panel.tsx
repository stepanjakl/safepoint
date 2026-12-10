'use client';

import { useEffect, useRef, useState, type RefObject } from 'react';
import * as m from 'motion/react-m';
import { useReducedMotion } from '@/components/ui/reduced-motion';
import ArrowUp from 'blode-icons-react/icons/arrow-up';
import X from 'blode-icons-react/icons/x';
import { Button as AriaButton } from 'react-aria-components';
import { Button } from '@/components/ui/button';
import { IconButton } from '@/components/ui/icon-button';
import { Loader } from '@/components/ui/loader';
import { useLoader } from '@/components/ui/working-mark';
import {
  DURATION_PANE,
  DURATION_STATE,
  EMPTY_STATE_ARRIVE,
  STAGGER_ARRIVE,
  EASE_OUT,
} from '@/lib/ui/motion';
import {
  ContextPicker,
  HistoryButton,
  type AssistantContextChoice,
  type ContextProcess,
} from './assistant-context';
import { AssistantMark } from './assistant-mark';
import { useAssistant, type Consultation } from './assistant-state';
import { useScrollbar } from '@/components/ui/scrollbar';

const PROMPTS = [
  'Explain this run',
  'Summarise evidence',
  'Refine instructions',
];

const UNAVAILABLE = 'Sending isn’t available yet.';

export function AssistantPanel({
  docked = false,
  processes = [],
  onScreen = null,
  consultation = null,
  draft,
  onDraftChange,
  composer,
}: {
  docked?: boolean;
  processes?: ContextProcess[];
  onScreen?: string | null;
  consultation?: Consultation | null;
  draft: string;
  onDraftChange: (draft: string) => void;
  composer: RefObject<HTMLTextAreaElement | null>;
}) {
  const assistant = useAssistant();
  const initialFocus = useRef(assistant.open);
  const [context, setContext] = useState<AssistantContextChoice>('page');
  const reduceMotion = useReducedMotion();
  const suggesting = draft === '' && !consultation;
  const asking = useLoader(consultation?.state === 'asking');
  const [notice, setNotice] = useState('');
  const scroller = useScrollbar<HTMLDivElement>();
  useEffect(() => {
    if (initialFocus.current) composer.current?.focus({ preventScroll: true });
  }, [composer]);
  const send = () => {
    setNotice('');
    requestAnimationFrame(() => setNotice(UNAVAILABLE));
  };
  const suggest = (prompt: string) => {
    onDraftChange(prompt);
    const field = composer.current;
    if (!field) return;
    field.focus();
    requestAnimationFrame(() =>
      field.setSelectionRange(prompt.length, prompt.length),
    );
  };

  return (
    <div
      className="assistant-panel"
      data-docked={docked || undefined}
      data-closed={!assistant.open || undefined}
    >
      <header className="assistant-bar flex items-center justify-between gap-3">
        {docked ? null : <h2 className="text-title font-medium">Assistant</h2>}
        <span className="ms-auto flex items-center gap-2">
          <HistoryButton hideTooltip={!assistant.open} />
          <IconButton
            label="Close assistant"
            face="quiet"
            shape="round"
            onPress={assistant.close}
          >
            <X aria-hidden size={17} strokeWidth={1.8} />
          </IconButton>
        </span>
      </header>
      <div
        ref={scroller}
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain"
      >
        {consultation ? (
          <section aria-label="Answer" className="grid gap-3">
            <p className="text-body text-muted-strong">
              {consultation.question}
            </p>
            <div aria-live="polite" className="text-body grid gap-3">
              {asking.phase ? (
                <Loader phase={asking.phase} label="Asking…" announce={false} />
              ) : consultation.state === 'failed' ? (
                <p>{consultation.message}</p>
              ) : consultation.state === 'answered' ? (
                consultation.answer
              ) : null}
            </div>
          </section>
        ) : (
          <EmptyState
            key={assistant.open ? 'open' : 'closed'}
            open={assistant.open}
          />
        )}
      </div>
      <m.ul
        aria-label="Suggestions"
        aria-hidden={!suggesting || undefined}
        inert={!suggesting}
        className="flex flex-wrap justify-center gap-1.5"
        initial={false}
        animate={{ opacity: suggesting ? 1 : 0 }}
        transition={{
          duration: reduceMotion ? 0 : DURATION_STATE,
          ease: EASE_OUT,
        }}
      >
        {PROMPTS.map((prompt) => (
          <li key={prompt}>
            <Button size="small" shape="round" onPress={() => suggest(prompt)}>
              {prompt}
            </Button>
          </li>
        ))}
      </m.ul>
      <div className="assistant-composer field">
        <textarea
          ref={composer}
          id={`${assistant.id}-message`}
          aria-label="Message"
          aria-keyshortcuts="Enter"
          value={draft}
          onChange={(event) => onDraftChange(event.target.value)}
          onKeyDown={(event) => {
            if (
              event.key === 'Enter' &&
              !event.shiftKey &&
              !event.nativeEvent.isComposing
            ) {
              event.preventDefault();
              if (draft.trim()) send();
            }
          }}
          placeholder={
            context === 'none' || (context === 'page' && !onScreen)
              ? 'Ask anything'
              : 'Ask about this process'
          }
          rows={1}
          className="text-body field-sizing-content max-h-40 w-full resize-none bg-transparent px-1.5 py-1 outline-none"
        />
        <div className="flex items-end justify-between gap-2">
          <ContextPicker
            choice={context}
            onChoiceChange={setContext}
            onClose={() =>
              requestAnimationFrame(() =>
                composer.current?.focus({ preventScroll: true }),
              )
            }
            processes={processes}
            onScreen={onScreen}
          />
          <AriaButton
            aria-label="Send"
            isDisabled={!draft.trim()}
            onPress={send}
            className={
              draft.trim()
                ? 'assistant-send control-face control-button-secondary interact:control-button-secondary-hover text-primary grid flex-none place-items-center rounded-full'
                : 'assistant-send control-face control-off text-muted grid flex-none place-items-center rounded-full'
            }
          >
            <ArrowUp aria-hidden size={16} strokeWidth={1.8} />
          </AriaButton>
        </div>
      </div>
      <span className="sr-only" aria-live="polite">
        {notice}
      </span>
    </div>
  );
}

function EmptyState({ open }: { open: boolean }) {
  const reduceMotion = useReducedMotion();
  const box = useRef<HTMLDivElement>(null);
  const [arrived, setArrived] = useState(false);
  useEffect(() => {
    if (!open) return;
    const panel = box.current?.closest('.assistant-content');
    const modal = box.current?.closest('.assistant-modal');
    const arrive = () => setArrived(true);
    const onEnd = (event: Event) => {
      if (event.target === panel || event.target === modal) arrive();
    };
    panel?.addEventListener('transitionend', onEnd);
    modal?.addEventListener('animationend', onEnd);
    const fallback = window.setTimeout(arrive, DURATION_PANE * 1000 + 80);
    return () => {
      panel?.removeEventListener('transitionend', onEnd);
      modal?.removeEventListener('animationend', onEnd);
      window.clearTimeout(fallback);
    };
  }, [open]);
  return (
    <div ref={box} className="grid h-full place-items-center">
      <m.div
        className="grid justify-items-center gap-3"
        initial={reduceMotion ? false : 'hidden'}
        animate={arrived || reduceMotion ? 'shown' : 'hidden'}
        transition={{ staggerChildren: STAGGER_ARRIVE }}
      >
        <m.span variants={EMPTY_STATE_ARRIVE} className="grid">
          <AssistantMark />
        </m.span>
        <m.p variants={EMPTY_STATE_ARRIVE} className="text-body text-muted">
          What would you like to know?
        </m.p>
      </m.div>
    </div>
  );
}
