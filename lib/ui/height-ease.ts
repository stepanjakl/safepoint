import { pacedDuration } from './motion';

const HEIGHT_EASE_ID = 'smooth-height';
const HIDDEN_OPACITY = 0.001;

export function isShown(element: Element) {
  if (
    !element.checkVisibility({
      opacityProperty: true,
      visibilityProperty: true,
    })
  )
    return false;
  for (let at: Element | null = element; at; at = at.parentElement) {
    if (Number(getComputedStyle(at).opacity) <= HIDDEN_OPACITY) return false;
  }
  return true;
}

type Bezier = readonly [number, number, number, number];

type Run = {
  from: number;
  to: number;
  duration: number;
  curve: Bezier;
};

const runs = new WeakMap<Animation, Run>();

export function parseBezier(value: string): Bezier | null {
  const points = value
    .trim()
    .match(/^cubic-bezier\(([^)]+)\)$/)?.[1]
    ?.split(',')
    .map(Number);
  if (points?.length !== 4 || points.some((point) => !Number.isFinite(point)))
    return null;
  return points as unknown as Bezier;
}

const axis = (a: number, b: number, u: number) =>
  3 * a * u * (1 - u) ** 2 + 3 * b * u ** 2 * (1 - u) + u ** 3;
const axisSlope = (a: number, b: number, u: number) =>
  3 * a * (1 - u) ** 2 + 6 * (b - a) * u * (1 - u) + 3 * (1 - b) * u ** 2;

export function bezierSlope([x1, y1, x2, y2]: Bezier, progress: number) {
  let low = 0;
  let high = 1;
  let u = progress;
  for (let i = 0; i < 24; i++) {
    const x = axis(x1, x2, u);
    if (Math.abs(x - progress) < 1e-6) break;
    if (x < progress) low = u;
    else high = u;
    u = (low + high) / 2;
  }
  const dx = axisSlope(x1, x2, u);
  return dx < 1e-6 ? 0 : axisSlope(y1, y2, u) / dx;
}

export function continuingCurve(base: Bezier, slope: number): Bezier {
  if (!(slope > 0)) return base;
  const steep = Math.min(slope, 8);
  const [x1, , x2, y2] = base;
  return steep * x1 <= 1 ? [x1, steep * x1, x2, y2] : [1 / steep, 1, x2, y2];
}

function velocityOf(animation: Animation) {
  const run = runs.get(animation);
  const time = Number(animation.currentTime ?? 0);
  if (!run || run.duration <= 0 || animation.playState !== 'running') return 0;
  const progress = Math.min(1, Math.max(0, time / run.duration));
  return (
    ((run.to - run.from) / run.duration) * bezierSlope(run.curve, progress)
  );
}

const HEIGHT_PROPERTIES = new Set(['height', 'grid-template-rows']);
const UNEXPLAINED_PX = 3;

function movingWithin(root: Element, out: Set<Element>) {
  out.clear();
  for (const element of root.querySelectorAll('[data-height-motion]'))
    out.add(element);
  for (const animation of root.getAnimations({ subtree: true })) {
    const target = (animation.effect as KeyframeEffect | null)?.target;
    if (!target || target === root) continue;
    if (
      animation instanceof CSSTransition
        ? HEIGHT_PROPERTIES.has(animation.transitionProperty)
        : runs.has(animation)
    )
      out.add(target);
  }
}

function isNested(element: Element, candidates: Set<Element>) {
  for (const other of candidates) {
    if (other !== element && other.contains(element)) return true;
  }
  return false;
}

export function trackNestedHeight(root: Element) {
  let heights = new Map<Element, number>();
  let nextHeights = new Map<Element, number>();
  let moved = new Set<Element>();
  let currentMoving = new Set<Element>();
  const combined = new Set<Element>();
  const started = (event: Event) => {
    const { target, propertyName } = event as TransitionEvent;
    if (target instanceof Element && HEIGHT_PROPERTIES.has(propertyName))
      heights.set(target, target.getBoundingClientRect().height);
  };
  root.addEventListener('transitionrun', started);
  const before = (element: Element) => {
    const recorded = heights.get(element);
    if (recorded !== undefined) return recorded;
    for (const animation of element.getAnimations()) {
      const from = runs.get(animation)?.from;
      if (from !== undefined) return from;
    }
    return element.hasAttribute('data-reveal') ? 0 : undefined;
  };
  return {
    explains(change: number) {
      movingWithin(root, currentMoving);
      combined.clear();
      for (const element of currentMoving) combined.add(element);
      for (const element of moved) {
        if (element.isConnected) combined.add(element);
      }
      let counted = 0;
      let explained = 0;
      for (const element of combined) {
        if (isNested(element, combined)) continue;
        counted += 1;
        const from = before(element);
        if (from !== undefined)
          explained += element.getBoundingClientRect().height - from;
      }
      nextHeights.clear();
      for (const element of currentMoving)
        nextHeights.set(element, element.getBoundingClientRect().height);
      for (const element of root.querySelectorAll('[data-reveal]'))
        nextHeights.set(element, element.getBoundingClientRect().height);
      const previousHeights = heights;
      heights = nextHeights;
      nextHeights = previousHeights;
      const previousMoved = moved;
      moved = currentMoving;
      currentMoving = previousMoved;
      return counted > 0 && Math.abs(change - explained) <= UNEXPLAINED_PX;
    },
    stop: () => root.removeEventListener('transitionrun', started),
  };
}

function runningHeightEase(target: Element) {
  return target.getAnimations().find((animation) => runs.has(animation));
}

export function shiftHeightEase(target: Element, by: number) {
  const running = runningHeightEase(target);
  const run = running && runs.get(running);
  if (!running || !run || !(running.effect instanceof KeyframeEffect))
    return false;
  const shifted = { ...run, from: run.from + by, to: run.to + by };
  running.effect.setKeyframes({
    height: [`${shifted.from}px`, `${shifted.to}px`],
  });
  runs.set(running, shifted);
  return true;
}

export function easeHeight(
  target: HTMLElement,
  to: number,
  {
    from,
    pacing,
    tokens = target,
  }: { from: number; pacing: string; tokens?: Element },
) {
  const running = runningHeightEase(target);
  const start = running ? target.getBoundingClientRect().height : from;
  const velocity = running ? velocityOf(running) : 0;
  target
    .getAnimations()
    .filter((animation) => runs.has(animation))
    .forEach((animation) => animation.cancel());
  if (Math.abs(to - start) < 1) return undefined;
  const base = parseBezier(
    getComputedStyle(tokens).getPropertyValue('--ease-fold'),
  ) ?? [0.4, 0, 0.2, 1];
  const duration = pacedDuration(tokens, pacing, to - start);
  const curve = continuingCurve(base, (velocity * duration) / (to - start));
  const animation = target.animate(
    { height: [`${start}px`, `${to}px`] },
    {
      id: HEIGHT_EASE_ID,
      duration,
      easing: `cubic-bezier(${curve.join(', ')})`,
    },
  );
  runs.set(animation, { from: start, to, duration, curve });
  if (velocity === 0) playAfterPaint(animation);
  return animation;
}

const awaitingPaint = new WeakSet<Animation>();

function playAfterPaint(animation: Animation) {
  animation.pause();
  awaitingPaint.add(animation);
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      if (awaitingPaint.delete(animation) && animation.playState === 'paused')
        animation.play();
    }),
  );
}

export function holdHeightEase(animation: Animation) {
  awaitingPaint.delete(animation);
  animation.pause();
}

export function resumeHeightEase(animation: Animation) {
  if (!awaitingPaint.has(animation) && animation.playState === 'paused')
    animation.play();
}
