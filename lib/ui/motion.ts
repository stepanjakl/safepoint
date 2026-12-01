export const DURATION_STATE = 0.15;

export const DURATION_PANE = 0.22;

export const DURATION_TAB_LEAVE = 0.1;

export const EASE_OUT_EMPHASIZED = [0.22, 1, 0.36, 1] as const;

export const EASE_OUT_QUAD = [0.25, 0.46, 0.45, 0.94] as const;

export const EMPTY_STATE_ARRIVE = {
  hidden: { opacity: 0, y: 8 },
  shown: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.55, ease: EASE_OUT_EMPHASIZED },
  },
};
export const EMPTY_STATE_STAGGER = 0.12;

export function pacedDuration(
  element: Element,
  name: string,
  distance: number,
) {
  const style = getComputedStyle(element);
  const read = (part: string) =>
    parseFloat(style.getPropertyValue(`--${name}-${part}`));
  const [pace, min, max] = [read('pace'), read('min'), read('max')];
  return Math.min(
    max || Infinity,
    Math.max(min || 0, Math.abs(distance) * (pace || 0)),
  );
}

export const prefersReducedMotion = () =>
  matchMedia('(prefers-reduced-motion: reduce)').matches;
