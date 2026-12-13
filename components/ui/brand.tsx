'use client';

import { useReducedMotion } from '@/components/ui/reduced-motion';
import { useRef } from 'react';
import { EASE_OUT_QUAD } from '@/lib/ui/motion';
import { BiomorphicSymbol } from './biomorphic-symbol';
import {
  BRAND_TURN_DURATION,
  BRAND_TURN_ROTATION,
  BRAND_TURN_TIMES,
} from './brand-turn';

const BRAND_EASING = `cubic-bezier(${EASE_OUT_QUAD.join(', ')})`;
const BRAND_KEYFRAMES = BRAND_TURN_ROTATION.map((deg, index) => ({
  transform: `rotate(${deg}deg)`,
  offset: BRAND_TURN_TIMES[index],
  easing: BRAND_EASING,
}));

export function Brand({ markCellClassName }: { markCellClassName?: string }) {
  const reduceMotion = useReducedMotion();
  const markRef = useRef<HTMLSpanElement>(null);
  const turning = useRef(false);

  function turnMark() {
    if (reduceMotion || turning.current) return;
    const mark = markRef.current;
    if (!mark) return;
    turning.current = true;
    const animation = mark.animate(BRAND_KEYFRAMES, {
      duration: BRAND_TURN_DURATION * 1000,
    });
    void animation.finished
      .catch(() => undefined)
      .finally(() => {
        turning.current = false;
      });
  }

  return (
    <span
      className="font-brand text-wordmark text-brand-wordmark inline-flex flex-none items-center gap-1.25 [font-feature-settings:normal] font-bold whitespace-nowrap uppercase"
      role="img"
      aria-label="Safepoint"
    >
      <span className={markCellClassName} aria-hidden="true">
        <span
          ref={markRef}
          className="block size-7 flex-none"
          onPointerEnter={(event) => {
            if (event.pointerType !== 'touch') turnMark();
          }}
        >
          <BiomorphicSymbol
            variant="soft-radial"
            className="text-brand-mark block size-full"
          />
        </span>
      </span>
      <span aria-hidden="true">Safepoint</span>
    </span>
  );
}
