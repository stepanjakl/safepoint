'use client';

import { OverlayScrollbars, type PartialOptions } from 'overlayscrollbars';
import {
  type ComponentPropsWithRef,
  type Ref,
  type RefCallback,
  useCallback,
} from 'react';

const OPTIONS: PartialOptions = {
  scrollbars: {
    theme: 'scrollbar',
    autoHide: 'move',
    autoHideDelay: 800,
    clickScroll: 'instant',
  },
};

const WIDE_FROM_REM = 32;
const USER_SCROLL_WINDOW_MS = 250;
const SETTLE_MS = 250;
const USER_INPUT = [
  'wheel',
  'keydown',
  'pointerdown',
  'pointermove',
  'touchstart',
  'touchmove',
] as const;

function keepingFocus<R>(run: () => R): R {
  const active = document.activeElement;
  if (!(active instanceof HTMLElement)) return run();
  Object.defineProperty(active, 'focus', {
    configurable: true,
    value: (options?: FocusOptions) => {
      if (document.activeElement !== active)
        HTMLElement.prototype.focus.call(active, options);
    },
  });
  try {
    return run();
  } finally {
    delete (active as { focus?: unknown }).focus;
  }
}

function assign<T>(ref: Ref<T> | undefined, element: T | null) {
  if (typeof ref === 'function') {
    const cleanup = ref(element);
    return typeof cleanup === 'function' ? cleanup : undefined;
  }
  if (ref) ref.current = element;
  return undefined;
}

function visibleBox(element: HTMLElement) {
  const box = element.getBoundingClientRect();
  let { top, right, bottom, left } = box;
  for (let node = element.parentElement; node; node = node.parentElement) {
    const style = getComputedStyle(node);
    if (style.overflowX === 'visible' && style.overflowY === 'visible')
      continue;
    const clip = node.getBoundingClientRect();
    top = Math.max(top, clip.top);
    right = Math.min(right, clip.right);
    bottom = Math.min(bottom, clip.bottom);
    left = Math.max(left, clip.left);
  }
  return { top, right, bottom, left };
}

function cornerAt(element: HTMLElement, x: number, y: number) {
  const corner = y > element.getBoundingClientRect().top ? 'bottom' : 'top';
  for (
    let node: HTMLElement | null = element;
    node && node !== document.body;
    node = node.parentElement
  ) {
    const box = node.getBoundingClientRect();
    if (Math.abs(box.right - x) > 1.5) continue;
    if (Math.abs((corner === 'bottom' ? box.bottom : box.top) - y) > 1.5)
      continue;
    const radius = parseFloat(
      getComputedStyle(node)[
        corner === 'bottom' ? 'borderBottomRightRadius' : 'borderTopRightRadius'
      ],
    );
    if (radius > 0) return radius;
  }
  return 0;
}

function stickyHead(element: HTMLElement) {
  let height = 0;
  for (const child of element.children) {
    if (!(child instanceof HTMLElement)) continue;
    if (child.classList.contains('os-scrollbar')) continue;
    const style = getComputedStyle(child);
    if (style.position !== 'sticky' || parseFloat(style.top) > 0.5) break;
    height += child.offsetHeight;
  }
  return height;
}

function placeScrollbars(element: HTMLElement, bars: HTMLElement[]) {
  const frame = bars[0]?.offsetParent;
  if (!(frame instanceof HTMLElement)) return;
  const origin = frame.getBoundingClientRect();
  const x = origin.left + frame.clientLeft - frame.scrollLeft;
  const y = origin.top + frame.clientTop - frame.scrollTop;
  const box = visibleBox(element);
  const head = stickyHead(element);
  const start = head ? head : cornerAt(element, box.right, box.top);
  const end = cornerAt(element, box.right, box.bottom);
  const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
  const wide = box.right - box.left >= WIDE_FROM_REM * rem;
  for (const bar of bars) {
    bar.toggleAttribute('data-wide', wide);
    bar.style.setProperty('--scrollbar-box-top', `${box.top - y}px`);
    bar.style.setProperty('--scrollbar-box-right', `${box.right - x}px`);
    bar.style.setProperty('--scrollbar-box-bottom', `${box.bottom - y}px`);
    bar.style.setProperty('--scrollbar-box-left', `${box.left - x}px`);
    bar.style.setProperty('--scrollbar-start', `${start}px`);
    bar.style.setProperty('--scrollbar-end', `${end}px`);
  }
}

function animating(element: HTMLElement) {
  return element
    .getAnimations({ subtree: true })
    .some(
      (animation) =>
        !(animation instanceof CSSTransition) &&
        animation.timeline === document.timeline &&
        animation.playState === 'running' &&
        animation.effect?.getTiming().iterations !== Infinity,
    );
}

function attach(element: HTMLElement) {
  const slot = element.parentElement;
  if (!slot) return undefined;
  const instance = keepingFocus(() =>
    OverlayScrollbars(
      {
        target: element,
        elements: { viewport: element },
        scrollbars: { slot },
      },
      OPTIONS,
    ),
  );
  const { scrollbarVertical, scrollbarHorizontal } = instance.elements();
  const bars = [scrollbarVertical.scrollbar, scrollbarHorizontal.scrollbar];
  const mark = (name: string, on: boolean) => {
    for (const bar of bars) bar.toggleAttribute(name, on);
  };
  let inputAt = -Infinity;
  let pressAt = -Infinity;
  let contentHeight = element.scrollHeight;
  let settleTimer = 0;
  const release = () => {
    settleTimer = window.setTimeout(
      animating(element) ? release : () => mark('data-settling', false),
      SETTLE_MS,
    );
  };
  const followContent = () => {
    const height = element.scrollHeight;
    if (Math.abs(height - contentHeight) < 1) return;
    contentHeight = height;
    if (performance.now() - pressAt <= USER_SCROLL_WINDOW_MS) return;
    mark('data-settling', true);
    mark('data-quiet', true);
    window.clearTimeout(settleTimer);
    release();
  };
  let frame = 0;
  const place = () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      placeScrollbars(element, bars);
      followContent();
    });
  };
  const resize = new ResizeObserver(place);
  const watch = () => {
    resize.disconnect();
    resize.observe(element);
    resize.observe(slot);
    for (const child of element.children) resize.observe(child);
  };
  const children = new MutationObserver(() => {
    watch();
    place();
  });
  children.observe(element, { childList: true });
  watch();
  window.addEventListener('resize', place);
  placeScrollbars(element, bars);
  const onInput = (event: Event) => {
    inputAt = performance.now();
    if (event.type !== 'pointermove') pressAt = inputAt;
    mark('data-quiet', false);
  };
  const onScroll = () => {
    if (performance.now() - inputAt <= USER_SCROLL_WINDOW_MS) return;
    mark('data-quiet', true);
  };
  const listening = [element, ...bars];
  for (const target of listening)
    for (const type of USER_INPUT)
      target.addEventListener(type, onInput, { passive: true });
  element.addEventListener('scroll', onScroll, { passive: true });
  return () => {
    for (const target of listening)
      for (const type of USER_INPUT) target.removeEventListener(type, onInput);
    element.removeEventListener('scroll', onScroll);
    window.clearTimeout(settleTimer);
    cancelAnimationFrame(frame);
    resize.disconnect();
    children.disconnect();
    window.removeEventListener('resize', place);
    keepingFocus(() => instance.destroy());
  };
}

export function useScrollbar<T extends HTMLElement>(
  ref?: Ref<T>,
): RefCallback<T> {
  return useCallback(
    (element: T | null) => {
      const release = assign(ref, element);
      const detach =
        element && matchMedia('(any-pointer: fine)').matches
          ? attach(element)
          : undefined;
      return () => {
        detach?.();
        if (release) release();
        else assign(ref, null);
      };
    },
    [ref],
  );
}

export function ScrollBox({
  as = 'div',
  ref,
  ...props
}: ComponentPropsWithRef<'article'> & { as?: 'div' | 'article' | 'pre' }) {
  const scroller = useScrollbar(ref);
  const Element = as as 'article';
  return <Element ref={scroller} {...props} />;
}
