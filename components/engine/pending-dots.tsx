'use client';

import { useEffect, useRef, type CSSProperties } from 'react';
import { prefersReducedMotion } from '@/lib/ui/motion';

export type Pending = {
  id: string;
  name: string;
  status: string;
  severity: number;
};

function scrollerOf(element: HTMLElement | null): HTMLElement | null {
  for (let node = element?.parentElement; node; node = node.parentElement) {
    const { overflowY } = getComputedStyle(node);
    if (overflowY === 'auto' || overflowY === 'scroll') return node;
  }
  return null;
}

export function PendingDots({
  pending,
  anchorOf,
}: {
  pending: Pending[];
  anchorOf: (id: string) => string;
}) {
  const nav = useRef<HTMLElement>(null);
  const key = pending.map((p) => p.id).join(',');

  useEffect(() => {
    const list = nav.current?.parentElement;
    if (!list) return;
    const place = () => {
      const start = list
        .querySelector('.rules-status-out')
        ?.getBoundingClientRect();
      const top = start
        ? start.top + start.height / 2
        : list.getBoundingClientRect().top;
      nav.current!.style.setProperty(
        '--rules-dots-from',
        `${top - list.getBoundingClientRect().top}px`,
      );
      for (const dot of nav.current?.querySelectorAll<HTMLElement>(
        '[data-for]',
      ) ?? []) {
        const pill = document
          .getElementById(anchorOf(dot.dataset.for!))
          ?.querySelector('.rules-status-out');
        if (!pill) continue;
        const box = pill.getBoundingClientRect();
        dot.parentElement!.style.setProperty(
          '--rules-dot-at',
          `${box.top + box.height / 2 - top}px`,
        );
      }
    };
    place();
    const observer = new ResizeObserver(place);
    observer.observe(list);
    return () => observer.disconnect();
  }, [key, anchorOf]);

  useEffect(() => {
    const scroller = scrollerOf(nav.current);
    if (!scroller) return;
    const observers = [
      ...(nav.current?.querySelectorAll<HTMLElement>('[data-for]') ?? []),
    ].map((dot) => {
      const { top, bottom } = getComputedStyle(dot);
      let seen = false;
      const observer = new IntersectionObserver(
        ([entry]) => {
          if (
            seen &&
            entry?.isIntersecting &&
            dot.dataset.arrivedOnce === undefined
          ) {
            dot.dataset.arrivedOnce = '';
            dot.dataset.arrived = '';
          }
          seen = true;
        },
        { root: scroller, rootMargin: `-${top} 0px -${bottom} 0px` },
      );
      observer.observe(dot.parentElement!.querySelector('.rules-dot-mark')!);
      const ended = () => delete dot.dataset.arrived;
      dot.addEventListener('animationend', ended);
      return () => {
        observer.disconnect();
        dot.removeEventListener('animationend', ended);
      };
    });
    return () => observers.forEach((stop) => stop());
  }, [key]);

  if (!pending.length) return null;
  const reduced = typeof window !== 'undefined' && prefersReducedMotion();
  return (
    <nav
      ref={nav}
      aria-label="Definitions waiting for you"
      className="rules-dots"
    >
      {pending.map((item, index) => (
        <div
          key={item.id}
          className="rules-dot-track"
          style={
            {
              '--rules-dot-before': index,
              '--rules-dot-after': pending.length - 1 - index,
            } as CSSProperties
          }
        >
          <span aria-hidden className="rules-dot-rest" />
          <span aria-hidden className="rules-dot-mark" />
          <button
            type="button"
            data-for={item.id}
            data-severity={item.severity}
            aria-label={`${item.name}: ${item.status}`}
            title={item.name}
            className="rules-dot bg-severity-bar"
            onClick={() =>
              document.getElementById(anchorOf(item.id))?.scrollIntoView({
                behavior: reduced ? 'auto' : 'smooth',
                block: 'start',
              })
            }
          />
        </div>
      ))}
    </nav>
  );
}
