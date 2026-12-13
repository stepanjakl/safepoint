'use client';

import { useLayoutEffect, useRef, type RefObject } from 'react';
import { prefersReducedMotion } from '@/lib/ui/motion';

const easing = new WeakMap<HTMLElement, object>();

function settle(card: HTMLElement) {
  easing.delete(card);
  delete card.dataset.draftEasing;
  card.style.gridTemplateRows = '';
  card.style.removeProperty('--draft-ease-height');
  if (card.dataset.draftHeld !== undefined) freshen(card);
}

const freshening = new WeakMap<HTMLElement, object>();

function freshen(card: HTMLElement) {
  const token = {};
  freshening.set(card, token);
  delete card.dataset.draftHeld;
  card.dataset.draftFresh = '';
  const fades = card
    .getAnimations({ subtree: true })
    .filter(
      (animation) =>
        (animation as CSSAnimation).animationName === 'draft-fresh' &&
        animation.effect?.getComputedTiming().fill === 'both',
    );
  void Promise.allSettled(fades.map((fade) => fade.finished)).then(() => {
    if (freshening.get(card) === token) delete card.dataset.draftFresh;
  });
}

function scrollerOf(element: Element): HTMLElement | null {
  for (let node = element.parentElement; node; node = node.parentElement) {
    const { overflowY } = getComputedStyle(node);
    if (overflowY === 'auto' || overflowY === 'scroll') return node;
  }
  return null;
}

function holdsThePage(list: Element) {
  const lists = [...document.querySelectorAll('[data-draft-holds-scroll]')];
  const inView = lists.find((candidate) =>
    [...candidate.children].some((card) => {
      const { top } = card.getBoundingClientRect();
      return top >= 0 && top < window.innerHeight;
    }),
  );
  return (
    (inView ??
      lists.findLast(
        (candidate) => candidate.getBoundingClientRect().top < 0,
      )) === list
  );
}

export function useEasedCards(
  list: RefObject<HTMLOListElement | null>,
  change: unknown,
  { enabled, hold }: { enabled: boolean; hold: boolean },
) {
  const heights = useRef(new WeakMap<Element, number>());
  const frame = useRef(0);

  useLayoutEffect(() => {
    const ol = list.current;
    if (!ol) return;
    const cards = [...ol.children] as HTMLElement[];
    const still = prefersReducedMotion();
    const previousHeights = new Map<HTMLElement, number | undefined>();
    for (const card of cards) {
      previousHeights.set(
        card,
        easing.has(card)
          ? card.getBoundingClientRect().height
          : heights.current.get(card),
      );
    }
    for (const card of cards) settle(card);
    const moves: { card: HTMLElement; from: number; to: number }[] = [];
    for (const card of cards) {
      const body = card.children[1] as HTMLElement | undefined;
      const was = previousHeights.get(card);
      const height = card.getBoundingClientRect().height;
      heights.current.set(card, height);
      if (
        !enabled ||
        still ||
        !body ||
        was === undefined ||
        Math.abs(height - was) < 1 ||
        getComputedStyle(body).display === 'none'
      )
        continue;
      const to = body.offsetHeight;
      moves.push({ card, from: Math.max(0, was - (height - to)), to });
    }
    if (moves.length) {
      for (const { card, from } of moves)
        card.style.gridTemplateRows = `auto ${from}px auto`;
      const scroller = scrollerOf(ol);
      const scrollY = () => (scroller ? scroller.scrollTop : window.scrollY);
      const scrollBy = (off: number) => {
        if (scroller) scroller.scrollTop += off;
        else window.scrollBy({ top: off, behavior: 'instant' });
      };
      const topLimit = () =>
        scroller ? scroller.getBoundingClientRect().top : 0;
      const findAnchor = () => {
        const limit = topLimit();
        let fallback: HTMLElement | null = null;
        for (let i = 0; i < cards.length; i++) {
          const rect = cards[i]!.getBoundingClientRect();
          if (rect.top >= limit) return cards[i]!;
          if (rect.bottom > limit) fallback = cards[i]!;
        }
        return fallback;
      };
      const measurePlace = (anchor: HTMLElement | null) =>
        (anchor
          ? anchor.getBoundingClientRect().top
          : ol.getBoundingClientRect().bottom) -
        topLimit() +
        scrollY();
      let anchor = findAnchor();
      let was = measurePlace(anchor);
      for (const { card, from, to } of moves) {
        card.style.setProperty(
          '--draft-ease-height',
          String(Math.abs(to - from)),
        );
        card.dataset.draftEasing = '';
        card.style.gridTemplateRows = `auto ${to}px auto`;
        const token = {};
        easing.set(card, token);
        freshening.delete(card);
        delete card.dataset.draftFresh;
        card.dataset.draftHeld = '';
        const rows = card
          .getAnimations()
          .filter(
            (animation) =>
              (animation as CSSTransition).transitionProperty ===
              'grid-template-rows',
          );
        void Promise.allSettled(rows.map((row) => row.finished)).then(() => {
          if (easing.get(card) !== token) return;
          settle(card);
          heights.current.set(card, card.getBoundingClientRect().height);
        });
      }
      cancelAnimationFrame(frame.current);
      if (hold && holdsThePage(ol)) {
        let owed = 0;
        const follow = () => {
          const off = measurePlace(anchor) - was + owed;
          if (Math.abs(off) >= 0.5) {
            const from = scrollY();
            scrollBy(off);
            const short = off - (scrollY() - from);
            owed = Math.abs(short) < 1 ? short : 0;
          } else owed = off;
          anchor = findAnchor();
          was = measurePlace(anchor);
          let active = false;
          for (let i = 0; i < moves.length; i++) {
            if (easing.has(moves[i]!.card)) {
              active = true;
              break;
            }
          }
          if (active) frame.current = requestAnimationFrame(follow);
        };
        frame.current = requestAnimationFrame(follow);
      }
    }
    const observer = new ResizeObserver(() => {
      for (const card of cards)
        if (!easing.has(card))
          heights.current.set(card, card.getBoundingClientRect().height);
    });
    observer.observe(ol);
    return () => observer.disconnect();
  }, [list, change, enabled, hold]);

  useLayoutEffect(() => () => cancelAnimationFrame(frame.current), []);
}
