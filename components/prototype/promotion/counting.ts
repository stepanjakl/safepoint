'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';

import type { ThreadArrivals } from '@/components/app-shell/thread/thread-arrivals';
import { motionTime } from '@/lib/ui/motion-time';

const COUNT_AFTER_MS = 1700;
const COUNT_SPAN_MS = 1500;
const COUNT_STEP_MS = 420;

export function countingFor(
  arrivals: Pick<ThreadArrivals<string>, 'watched' | 'drawn'>,
  running: boolean,
  id: string,
): 'rest' | 'wait' | 'tick' {
  return !arrivals.watched || !running
    ? 'rest'
    : arrivals.drawn.includes(id)
      ? 'tick'
      : 'wait';
}

export function useCountUp(
  target: number,
  mode: 'rest' | 'wait' | 'tick',
  span = COUNT_SPAN_MS,
) {
  const [shown, setShown] = useState(target);
  const from = useRef(shown);
  useLayoutEffect(() => {
    from.current = shown;
  });
  useEffect(() => {
    if (mode === 'wait') return;
    const start = from.current;
    const distance = mode === 'tick' ? target - start : 0;
    const steps = Math.min(
      distance,
      Math.max(1, Math.floor(span / COUNT_STEP_MS)),
    );
    const timers =
      distance > 0
        ? Array.from({ length: steps }, (_, index) =>
            setTimeout(
              () =>
                setShown(start + Math.round((distance * (index + 1)) / steps)),
              motionTime(COUNT_AFTER_MS + (span / steps) * index),
            ),
          )
        : [setTimeout(() => setShown(target))];
    return () => timers.forEach(clearTimeout);
  }, [target, mode, span]);
  return shown;
}
