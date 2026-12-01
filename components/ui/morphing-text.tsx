'use client';

import { useEffect, useState } from 'react';
import { TextMorph } from 'torph/react';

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
  const [changed, setChanged] = useState(false);
  const [from, setFrom] = useState(text);
  if (!changed && text !== from) setChanged(true);
  useEffect(() => {
    if (!changed || from === text) return;
    const frame = requestAnimationFrame(() => setFrom(text));
    return () => cancelAnimationFrame(frame);
  }, [changed, from, text]);
  if (!changed) return text;
  return (
    <>
      <span aria-hidden="true">
        <TextMorph as="span" duration={duration}>
          {from}
        </TextMorph>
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
