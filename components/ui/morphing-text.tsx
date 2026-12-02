'use client';

import {
  createElement,
  useEffect,
  useState,
  useSyncExternalStore,
  type ComponentType,
  type ReactNode,
} from 'react';

type Morph = ComponentType<{
  as: 'span';
  duration: number;
  children?: ReactNode;
}>;

let morph: Morph | null = null;
let requested = false;
const listeners = new Set<() => void>();

const Unmorphed: Morph = ({ children }) => <span>{children}</span>;

function requestMorph() {
  if (requested) return;
  requested = true;
  import('torph/react')
    .then(
      ({ TextMorph }) => TextMorph as Morph,
      () => Unmorphed,
    )
    .then((loaded) => {
      morph = loaded;
      listeners.forEach((notify) => notify());
    });
}

function warmMorph() {
  if (requested) return;
  if (typeof requestIdleCallback === 'function')
    requestIdleCallback(requestMorph, { timeout: 3000 });
  else setTimeout(requestMorph, 1000);
}

function subscribe(notify: () => void) {
  listeners.add(notify);
  return () => {
    listeners.delete(notify);
  };
}

const useMorphReady = () =>
  useSyncExternalStore(
    subscribe,
    () => morph !== null,
    () => false,
  );

function Morphing({ duration, text }: { duration: number; text: string }) {
  return morph ? createElement(morph, { as: 'span', duration }, text) : text;
}

const MORPH_FIGURE_MS = 260;
export const MORPH_WORDS_MS = 360;

export function MorphingText({
  text,
  duration = MORPH_FIGURE_MS,
}: {
  text: string;
  duration?: number;
}) {
  return (
    <>
      <span aria-hidden="true">
        <MorphingLabel text={text} duration={duration} />
      </span>
      <span className="sr-only">{text}</span>
    </>
  );
}

export function MorphingLabel({
  text,
  duration = MORPH_WORDS_MS,
}: {
  text: string;
  duration?: number;
}) {
  const ready = useMorphReady();
  const [changed, setChanged] = useState(false);
  const [from, setFrom] = useState(text);
  if (!changed && text !== from) setChanged(true);
  useEffect(warmMorph, []);
  useEffect(() => {
    if (changed) requestMorph();
  }, [changed]);
  useEffect(() => {
    if (!changed || !ready || from === text) return;
    const frame = requestAnimationFrame(() => setFrom(text));
    return () => cancelAnimationFrame(frame);
  }, [changed, from, text, ready]);
  if (!changed) return text;
  return (
    <>
      <span aria-hidden="true">
        <Morphing duration={duration} text={from} />
      </span>
      <span className="sr-only">{text}</span>
    </>
  );
}

export function plainLabel(children: unknown): string | null {
  if (typeof children === 'string' || typeof children === 'number')
    return String(children);
  if (
    Array.isArray(children) &&
    children.every(
      (child) =>
        typeof child === 'string' ||
        typeof child === 'number' ||
        child === null ||
        child === false ||
        child === undefined,
    )
  )
    return children
      .filter((child) => child != null && child !== false)
      .join('');
  return null;
}
