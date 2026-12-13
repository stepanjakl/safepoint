'use client';

import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';

import { Button } from '@/components/ui/button';
import { Pill } from '@/components/ui/pill';
import { scrollerOf } from './follow-run';

type RevealMetrics = {
  closed: number;
  open: number;
  fade: number;
  overflows: boolean;
};

const EMPTY_METRICS: RevealMetrics = {
  closed: 0,
  open: 0,
  fade: 0,
  overflows: false,
};

function measureLineMetrics(
  inner: HTMLElement,
  peekLines: number,
): RevealMetrics {
  const innerTop = inner.getBoundingClientRect().top;
  const walker = document.createTreeWalker(inner, NodeFilter.SHOW_TEXT);
  const lines: { top: number; bottom: number }[] = [];
  let textNode: Node | null;
  while ((textNode = walker.nextNode())) {
    if (!textNode.textContent?.trim()) continue;
    const range = document.createRange();
    range.selectNodeContents(textNode);
    for (const rect of range.getClientRects()) {
      if (rect.height <= 0 || rect.width <= 0) continue;
      const top = rect.top - innerTop;
      const bottom = rect.bottom - innerTop;
      const last = lines.at(-1);
      if (!last || Math.abs(bottom - last.bottom) > 4) {
        lines.push({ top, bottom });
      } else {
        last.top = Math.min(last.top, top);
        last.bottom = Math.max(last.bottom, bottom);
      }
    }
  }
  const open = Math.ceil(inner.offsetHeight);
  if (lines.length <= peekLines) {
    return { closed: open, open, fade: 0, overflows: false };
  }
  const lastVisible = lines[peekLines - 1]!;
  const nextHidden = lines[peekLines]!;
  const closed = Math.min(
    open,
    Math.ceil(
      lastVisible.bottom + Math.max(0, nextHidden.top - lastVisible.bottom) / 2,
    ),
  );
  const lineHeight = parseFloat(getComputedStyle(inner).lineHeight) || 20;
  const fade = Math.min(closed, Math.round(lineHeight * 2.25));
  return {
    closed,
    open,
    fade,
    overflows: open > closed + 2,
  };
}

export function RequestBubble({
  label,
  peekLines = 5,
  children,
}: {
  label?: string;
  peekLines?: number;
  children: ReactNode;
}) {
  const bubbleRef = useRef<HTMLDivElement>(null);
  const revealRef = useRef<HTMLDivElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);
  const contentId = useId();
  const [all, setAll] = useState(false);
  const [ready, setReady] = useState(false);
  const [metrics, setMetrics] = useState<RevealMetrics>(EMPTY_METRICS);

  const [measured, setMeasured] = useState(false);
  useLayoutEffect(() => {
    const inner = innerRef.current;
    if (!inner) return;
    let lastInlineSize = -1;
    let lastBlockSize = -1;
    let frame = 0;
    const measure = () => {
      if (inner.getClientRects().length === 0) return;
      setMeasured(true);
      const next = measureLineMetrics(inner, peekLines);
      setMetrics((prev) =>
        prev.closed === next.closed &&
        prev.open === next.open &&
        prev.fade === next.fade &&
        prev.overflows === next.overflows
          ? prev
          : next,
      );
    };
    measure();
    const observer = new ResizeObserver(([entry]) => {
      const box = entry?.contentBoxSize[0];
      const inlineSize = box?.inlineSize ?? -1;
      const blockSize = box?.blockSize ?? -1;
      if (
        inlineSize >= 0 &&
        blockSize >= 0 &&
        Math.abs(inlineSize - lastInlineSize) < 0.5 &&
        Math.abs(blockSize - lastBlockSize) < 0.5
      )
        return;
      lastInlineSize = inlineSize;
      lastBlockSize = blockSize;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
    });
    observer.observe(inner);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [peekLines]);
  useEffect(() => {
    if (!measured || ready) return;
    const frame = requestAnimationFrame(() => setReady(true));
    return () => cancelAnimationFrame(frame);
  }, [measured, ready]);

  useEffect(() => {
    if (!all) return;
    const bubble = bubbleRef.current;
    const reveal = revealRef.current;
    if (!bubble || !reveal) return;
    const scroller = scrollerOf(bubble);
    const margin = 16;
    let active = true;

    const adjust = () => {
      if (!active) return;
      const bubbleRect = bubble.getBoundingClientRect();
      const viewportBottom = scroller
        ? scroller.getBoundingClientRect().bottom
        : window.innerHeight;
      const delta = bubbleRect.bottom - (viewportBottom - margin);
      if (delta <= 0.5) return;
      if (scroller) scroller.scrollTop += delta;
      else window.scrollBy(0, delta);
    };

    const stop = () => {
      active = false;
      observer.disconnect();
    };
    const onTransitionEnd = (event: TransitionEvent) => {
      if (
        event.target === reveal &&
        event.propertyName === 'grid-template-rows'
      ) {
        adjust();
        stop();
      }
    };

    const observer = new ResizeObserver(adjust);
    observer.observe(bubble);
    reveal.addEventListener('transitionend', onTransitionEnd);
    window.addEventListener('wheel', stop, { passive: true, once: true });
    window.addEventListener('touchmove', stop, { passive: true, once: true });
    const fallback = setTimeout(stop, 650);

    return () => {
      active = false;
      clearTimeout(fallback);
      observer.disconnect();
      reveal.removeEventListener('transitionend', onTransitionEnd);
      window.removeEventListener('wheel', stop);
      window.removeEventListener('touchmove', stop);
    };
  }, [all]);

  const revealStyle = {
    '--reveal-closed': `${metrics.closed}px`,
    '--reveal-open': `${metrics.open}px`,
    '--reveal-fade-size': `${metrics.fade}px`,
    '--fold-height': String(Math.max(0, metrics.open - metrics.closed)),
  };

  return (
    <div
      ref={bubbleRef}
      className="request-bubble-card border-rule-faint bg-surface-primary rounded-shell rounded-br-region ml-auto grid max-w-[84%] justify-items-start gap-2.5 border px-4.5 py-3.5 max-sm:max-w-[94%]"
    >
      {label ? <Pill tone="neutral">{label}</Pill> : null}
      <div
        ref={revealRef}
        id={contentId}
        className="text-reveal w-full"
        data-overflows={metrics.overflows || undefined}
        data-open={all || undefined}
        data-ready={ready || undefined}
        style={metrics.overflows ? revealStyle : undefined}
      >
        <div className="text-reveal-clip">
          <div ref={innerRef}>{children}</div>
        </div>
      </div>
      {metrics.overflows ? (
        <Button
          size="xsmall"
          shape="round"
          aria-expanded={all}
          aria-controls={contentId}
          onPress={() => setAll((was) => !was)}
        >
          {all ? 'Show less' : 'Show all'}
        </Button>
      ) : null}
    </div>
  );
}
