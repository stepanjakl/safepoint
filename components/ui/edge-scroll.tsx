'use client';

import { useCallback } from 'react';

const MAX_SPEED = 1.2;
const MIN_SHARE = 0.12;

function pullSpeed(distance: number, zone: number) {
  return MAX_SPEED * (MIN_SHARE + (1 - MIN_SHARE) * (1 - distance / zone) ** 2);
}

export function watchScrollBox(element: HTMLElement, update: () => void) {
  const resize = new ResizeObserver(update);
  const watch = () => {
    resize.disconnect();
    resize.observe(element);
    for (const child of element.children) resize.observe(child);
  };
  const children = new MutationObserver(() => {
    watch();
    update();
  });
  children.observe(element, { childList: true });
  watch();
  update();
  element.addEventListener('scroll', update, { passive: true });
  return () => {
    resize.disconnect();
    children.disconnect();
    element.removeEventListener('scroll', update);
  };
}

export function useEdgeScroll<T extends HTMLElement>() {
  return useCallback((element: T | null) => {
    if (!element) return;
    let frame = 0;
    let speed = 0;
    let last = 0;
    let zone = 0;
    let boxLeft = 0;
    let boxRight = 0;

    const refreshGeometry = () => {
      zone = parseFloat(
        getComputedStyle(element).getPropertyValue('--edge-fade'),
      );
      const box = element.getBoundingClientRect();
      boxLeft = box.left;
      boxRight = box.right;
    };

    const update = () => {
      const room = element.scrollWidth - element.clientWidth;
      const scrollable = room > 0.5;
      element.toggleAttribute('data-edge-scrollable', scrollable);
      element.toggleAttribute(
        'data-fade-start',
        scrollable && element.scrollLeft > 0.5,
      );
      element.toggleAttribute(
        'data-fade-end',
        scrollable && element.scrollLeft < room - 0.5,
      );
      if (scrollable) refreshGeometry();
    };

    const step = (now: number) => {
      const elapsed = last ? Math.min(now - last, 48) : 16;
      last = now;
      element.scrollLeft += speed * elapsed;
      frame = speed === 0 ? 0 : requestAnimationFrame(step);
    };
    const stop = () => {
      speed = 0;
      last = 0;
      cancelAnimationFrame(frame);
      frame = 0;
    };

    const onPointerMove = (event: PointerEvent) => {
      if (
        event.pointerType !== 'mouse' ||
        event.buttons !== 0 ||
        !element.hasAttribute('data-edge-scrollable')
      )
        return stop();
      if (!(zone > 0)) refreshGeometry();
      if (!(zone > 0)) return stop();
      const fromStart = event.clientX - boxLeft;
      const fromEnd = boxRight - event.clientX;
      speed =
        fromStart < zone && element.hasAttribute('data-fade-start')
          ? -pullSpeed(fromStart, zone)
          : fromEnd < zone && element.hasAttribute('data-fade-end')
            ? pullSpeed(fromEnd, zone)
            : 0;
      if (speed === 0) stop();
      else if (!frame) frame = requestAnimationFrame(step);
    };

    const unwatch = watchScrollBox(element, update);
    element.addEventListener('pointerenter', refreshGeometry);
    element.addEventListener('pointermove', onPointerMove);
    element.addEventListener('pointerleave', stop);
    element.addEventListener('pointerdown', stop);
    return () => {
      stop();
      unwatch();
      element.removeEventListener('pointerenter', refreshGeometry);
      element.removeEventListener('pointermove', onPointerMove);
      element.removeEventListener('pointerleave', stop);
      element.removeEventListener('pointerdown', stop);
    };
  }, []);
}
