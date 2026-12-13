'use client';

import * as m from 'motion/react-m';
import { useReducedMotion } from '@/components/ui/reduced-motion';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { BiomorphicSymbol } from '@/components/ui/biomorphic-symbol';
import { useScreenSettled } from '@/components/ui/screen-settled';
import {
  StateIllustration,
  type StateIllustrationName,
} from '@/components/ui/state-illustration';
import { cx } from '@/lib/ui/cx';
import { DURATION_PANE } from '@/lib/ui/motion';

export const WORKING_FRAMES = [
  [true, true, true],
  [false, true, true],
  [false, false, true],
  [false, false, false],
  [true, false, false],
  [true, true, false],
];
export const WORKING_FRAME_MS = 280;
export const WORKING_RESTING = 0.3;

export const WORKING_TURN_MS = WORKING_FRAMES.length * WORKING_FRAME_MS;

const PETAL_OPACITY = [0, 1, 2].map((petal) =>
  [...WORKING_FRAMES, WORKING_FRAMES[0]!].map((lit) => ({
    opacity: lit[petal] ? 1 : WORKING_RESTING,
  })),
);

export function WorkingMark({ className = 'size-16' }: { className?: string }) {
  const reduceMotion = useReducedMotion();
  const petals = useRef<(SVGGElement | null)[]>([]);
  useEffect(() => {
    if (reduceMotion) return;
    const turns = petals.current.map((petal, index) => {
      const turn = petal?.animate(PETAL_OPACITY[index]!, {
        duration: WORKING_TURN_MS,
        iterations: Infinity,
      });
      if (turn) turn.startTime = 0;
      return turn;
    });
    return () => turns.forEach((turn) => turn?.cancel());
  }, [reduceMotion]);
  return (
    <BiomorphicSymbol
      variant="soft-radial"
      className={cx('text-brand-mark', className)}
      renderPiece={(piece, index) => (
        <g
          ref={(petal) => {
            petals.current[index] = petal;
          }}
        >
          {piece}
        </g>
      )}
    />
  );
}

export const LOADER_DELAY_MS = 300;
export const LOADER_MIN_MS = 500;
export const LOADER_SLOW_MS = 10_000;

export type LoaderPhase = 'waiting' | 'shown' | 'slow';

export function useLoader(
  loading: boolean,
  delay = LOADER_DELAY_MS,
): {
  phase: LoaderPhase | null;
  fadeIn: boolean;
} {
  const [phase, setPhase] = useState<'shown' | 'slow' | null>(null);
  const shownAt = useRef<number | null>(null);
  const [waited, setWaited] = useState(loading);
  if (loading && !waited) setWaited(true);

  useEffect(() => {
    if (!loading) return;
    const show = setTimeout(() => {
      shownAt.current ??= performance.now();
      setPhase((current) => current ?? 'shown');
    }, delay);
    const slow = setTimeout(() => setPhase('slow'), LOADER_SLOW_MS);
    return () => {
      clearTimeout(show);
      clearTimeout(slow);
    };
  }, [loading, delay]);

  useEffect(() => {
    if (loading || phase === null) return;
    const shownFor = performance.now() - (shownAt.current ?? 0);
    const release = setTimeout(
      () => {
        shownAt.current = null;
        setPhase(null);
      },
      Math.max(0, LOADER_MIN_MS - shownFor),
    );
    return () => clearTimeout(release);
  }, [loading, phase]);

  return { phase: phase ?? (loading ? 'waiting' : null), fadeIn: waited };
}

export function Arrival({
  fadeIn,
  className,
  children,
}: {
  fadeIn: boolean;
  className?: string;
  children: ReactNode;
}) {
  const reduceMotion = useReducedMotion();
  const settled = useScreenSettled();
  return (
    <m.div
      className={className}
      initial={fadeIn && !reduceMotion ? { opacity: 0 } : false}
      animate={{ opacity: reduceMotion || !fadeIn || settled ? 1 : 0 }}
      transition={{ duration: reduceMotion ? 0 : DURATION_PANE }}
    >
      {children}
    </m.div>
  );
}

export function EmptyState({
  role,
  fadeIn = false,
  title,
  illustration = 'isometric',
  children,
  action,
}: {
  role: 'status' | 'alert';
  fadeIn?: boolean;
  title: string;
  illustration?: StateIllustrationName;
  children?: ReactNode;
  action?: ReactNode;
}) {
  const reduceMotion = useReducedMotion();
  const settled = useScreenSettled();
  return (
    <m.div
      role={role}
      className="my-auto grid justify-items-center gap-7 py-16 text-center"
      initial={fadeIn && !reduceMotion ? { opacity: 0 } : false}
      animate={{ opacity: reduceMotion || !fadeIn || settled ? 1 : 0 }}
      transition={{ duration: reduceMotion ? 0 : DURATION_PANE }}
    >
      <StateIllustration name={illustration} className="text-muted" />
      <div className="grid max-w-88 gap-3">
        <p className="text-title text-primary font-medium text-balance">
          {title}
        </p>
        {children ? (
          <p className="text-dense text-muted-strong text-balance">
            {children}
          </p>
        ) : null}
        {action ? <div className="justify-self-center">{action}</div> : null}
      </div>
    </m.div>
  );
}
