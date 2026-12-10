'use client';

import { useEffectEvent, useLayoutEffect, useRef, type ReactNode } from 'react';

import { cx } from '@/lib/ui/cx';
import {
  easeHeight,
  holdHeightEase,
  resumeHeightEase,
  shiftHeightEase,
  trackNestedHeight,
} from '@/lib/ui/height-ease';
import { prefersReducedMotion } from '@/lib/ui/motion';

export function SmoothHeight({
  className,
  hold = false,
  onSettled,
  children,
}: {
  className?: string;
  hold?: boolean;
  onSettled?: () => void;
  children: ReactNode;
}) {
  const clipRef = useRef<HTMLDivElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);

  const syncHeight = useRef<(() => void) | null>(null);
  const isHeld = useEffectEvent(() => hold);
  const reportSettled = useEffectEvent(() => onSettled?.());

  useLayoutEffect(() => {
    const clip = clipRef.current;
    const inner = innerRef.current;
    if (!clip || !inner) return;
    let last: number | undefined;
    let animation: Animation | undefined;
    const nested = trackNestedHeight(inner);
    const resize = (height: number) => {
      const explained = nested.explains(height - (last ?? height));
      if (isHeld() && last !== undefined) return;
      if (height === last) {
        if (animation) resumeHeightEase(animation);
        if (!animation && !isHeld()) reportSettled();
        return;
      }
      const from = last;
      last = height;
      clip.style.height = `${height}px`;
      if (
        from !== undefined &&
        explained &&
        animation &&
        shiftHeightEase(clip, height - from)
      )
        return;
      const passing =
        from === undefined ||
        prefersReducedMotion() ||
        explained ||
        !clip.checkVisibility({
          opacityProperty: true,
          visibilityProperty: true,
        });
      const next = passing
        ? undefined
        : easeHeight(clip, height, { from, pacing: 'fold' });
      if (!next) {
        animation?.cancel();
        animation = undefined;
        if (!isHeld()) reportSettled();
        return;
      }
      animation = next;
      next.onfinish = () => {
        if (animation !== next) return;
        animation = undefined;
        if (!isHeld()) resize(inner.getBoundingClientRect().height);
      };
    };
    syncHeight.current = () => {
      if (last === undefined) return;
      if (isHeld()) {
        if (animation) holdHeightEase(animation);
      } else {
        resize(inner.getBoundingClientRect().height);
      }
    };
    const observer = new ResizeObserver(([entry]) => {
      resize(entry?.borderBoxSize[0]?.blockSize ?? inner.offsetHeight);
    });
    observer.observe(inner);
    return () => {
      syncHeight.current = null;
      observer.disconnect();
      nested.stop();
      animation?.cancel();
      clip.style.removeProperty('height');
    };
  }, []);

  useLayoutEffect(() => {
    syncHeight.current?.();
  }, [hold]);

  return (
    <div ref={clipRef} className={cx('overflow-y-clip', className)}>
      <div ref={innerRef}>{children}</div>
    </div>
  );
}
