export const DURATION_LEAVE = 0.1;

export const DURATION_STATE = 0.15;

export const DURATION_ROW = 0.18;

export const DURATION_PANE = 0.22;

export const DURATION_ARRIVE = 0.55;

export const STAGGER_ARRIVE = 0.12;

export const EASE_OUT = 'easeOut' as const;

export const EASE_OUT_EMPHASIZED = [0.22, 1, 0.36, 1] as const;

export const EASE_OUT_QUAD = [0.25, 0.46, 0.45, 0.94] as const;

export const fadeEase = (duration: number) =>
  duration > DURATION_STATE ? EASE_OUT_QUAD : EASE_OUT;

export const EMPTY_STATE_ARRIVE = {
  hidden: { opacity: 0, y: 8 },
  shown: {
    opacity: 1,
    y: 0,
    transition: { duration: DURATION_ARRIVE, ease: EASE_OUT_EMPHASIZED },
  },
};

export function cssTimeMs(value: string) {
  const time = value.trim().match(/^(-?(?:\d+\.?\d*|\.\d+))(ms|s)?$/i);
  if (!time) return Number.NaN;
  const amount = Number(time[1]);
  return time[2]?.toLowerCase() === 's' ? amount * 1000 : amount;
}

export function pacedDuration(
  element: Element,
  name: string,
  distance: number,
) {
  const style = getComputedStyle(element);
  const read = (part: string) =>
    cssTimeMs(style.getPropertyValue(`--${name}-${part}`));
  const [pace, min, max] = [read('pace'), read('min'), read('max')];
  return Math.min(
    max || Infinity,
    Math.max(min || 0, Math.abs(distance) * (pace || 0)),
  );
}

export const prefersReducedMotion = () =>
  matchMedia('(prefers-reduced-motion: reduce)').matches;
