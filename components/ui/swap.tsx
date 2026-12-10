'use client';

import * as m from 'motion/react-m';
import { useReducedMotion } from '@/components/ui/reduced-motion';
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  DURATION_PANE,
  DURATION_STATE,
  DURATION_LEAVE,
  EASE_OUT_EMPHASIZED,
  fadeEase,
} from '@/lib/ui/motion';
import { motionTime } from '@/lib/ui/motion-time';

export type SwapMotion = 'fade' | 'up' | 'down' | 'left' | 'right';

const OFFSET: Record<SwapMotion, { x: string; y: string }> = {
  fade: { x: '0rem', y: '0rem' },
  up: { x: '0rem', y: '-0.5rem' },
  down: { x: '0rem', y: '0.5rem' },
  left: { x: '-0.75rem', y: '0rem' },
  right: { x: '0.75rem', y: '0rem' },
};
const OPPOSITE: Record<SwapMotion, SwapMotion> = {
  fade: 'fade',
  up: 'down',
  down: 'up',
  left: 'right',
  right: 'left',
};

export type SwapPace = { leave: number; enter: number };
const PANE_PACE: SwapPace = { leave: DURATION_STATE, enter: DURATION_PANE };
export const TAB_PACE: SwapPace = {
  leave: DURATION_LEAVE,
  enter: DURATION_STATE,
};

const LEAVE_FALLBACK_MS = 300;

export function useSwap<K extends string>(
  target: K,
  motionBetween: (from: K, to: K) => SwapMotion,
  animate = true,
  pace: SwapPace = PANE_PACE,
  canShow: boolean | ((shown: K) => boolean) = true,
  blank: (shown: K) => boolean = () => false,
) {
  const reduceMotion = useReducedMotion();
  const [shown, setShown] = useState(target);
  const [leaving, setLeaving] = useState<SwapMotion | 'done' | null>(null);
  const [entering, setEntering] = useState<SwapMotion | null>(null);
  if (!animate || reduceMotion) {
    if (shown !== target) setShown(target);
    if (leaving !== null) setLeaving(null);
    if (entering !== null) setEntering(null);
  } else if (leaving !== null && shown === target) {
    setLeaving(null);
    setEntering(null);
  } else if (leaving === 'done') {
    setEntering(motionBetween(shown, target));
    setShown(target);
    setLeaving(null);
  } else if (leaving === null && shown !== target) {
    if (blank(shown)) {
      setEntering(motionBetween(shown, target));
      setShown(target);
    } else setLeaving(motionBetween(shown, target));
  }

  const fading = leaving !== null && leaving !== 'done';
  const out = leaving !== null;
  const visible = typeof canShow === 'function' ? canShow(shown) : canShow;
  useEffect(() => {
    if (!fading) return;
    const timer = window.setTimeout(
      () => setLeaving('done'),
      motionTime(LEAVE_FALLBACK_MS),
    );
    return () => window.clearTimeout(timer);
  }, [fading]);

  const exitOffset = OFFSET[fading ? leaving : 'fade'];
  const enterOffset = OFFSET[OPPOSITE[entering ?? 'fade']];

  return {
    shown,
    incoming: out && target !== shown ? target : null,
    entering: entering !== null,
    layer: {
      initial:
        entering && !reduceMotion
          ? { opacity: 0, x: enterOffset.x, y: enterOffset.y }
          : false,
      animate: {
        opacity: out || (entering && !visible) ? 0 : 1,
        x: exitOffset.x,
        y: exitOffset.y,
      },
      transition: {
        duration: fading ? pace.leave : pace.enter,
        ease:
          !fading && entering && entering !== 'fade'
            ? EASE_OUT_EMPHASIZED
            : fadeEase(fading ? pace.leave : pace.enter),
      },
      inert: out,
      style: { pointerEvents: out ? ('none' as const) : undefined },
      onAnimationComplete: (definition: unknown) => {
        if (
          fading &&
          typeof definition === 'object' &&
          definition !== null &&
          'opacity' in definition &&
          definition.opacity === 0
        )
          setLeaving((current) => (current === leaving ? 'done' : current));
      },
    },
  };
}

export function TabSwap<K extends string>({
  selected,
  className,
  motionBetween = () => 'fade',
  children,
}: {
  selected: K;
  className?: string;
  motionBetween?: (from: K, to: K) => SwapMotion;
  children: (shown: K) => ReactNode;
}) {
  const { shown, layer } = useSwap(selected, motionBetween, true, TAB_PACE);
  const body = useRef<HTMLDivElement>(null);
  const [first] = useState(shown);
  useLayoutEffect(() => {
    if (shown === first || !body.current) return;
    const scroller = scrollerOf(body.current);
    if (!scroller) return;
    const above =
      scroller.getBoundingClientRect().top -
      body.current.getBoundingClientRect().top;
    if (above > 0) scroller.scrollTop -= above;
  }, [shown, first]);
  return (
    <m.div key={shown} ref={body} {...layer} className={className}>
      {children(shown)}
    </m.div>
  );
}

function scrollerOf(element: HTMLElement): HTMLElement | null {
  for (let at = element.parentElement; at; at = at.parentElement) {
    if (/auto|scroll/.test(getComputedStyle(at).overflowY)) return at;
  }
  return null;
}
