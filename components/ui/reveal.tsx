'use client';

import type { ReactNode } from 'react';
import * as m from 'motion/react-m';
import { AnimatePresence } from 'motion/react';
import { useReducedMotion } from '@/components/ui/reduced-motion';

import { DURATION_PANE, DURATION_STATE } from '@/lib/ui/motion';
import { cx } from '@/lib/ui/cx';
import { useScreenSettled } from './screen-settled';

const FOLD_EASE = [0.4, 0, 0.2, 1] as const;

export function Reveal({
  show,
  gap,
  className,
  children,
  as = 'div',
  enterOnMount = false,
  onEntered,
}: {
  show: boolean;
  className?: string;
  gap?: string;
  children: ReactNode;
  as?: 'div' | 'li';
  enterOnMount?: boolean;
  onEntered?: () => void;
}) {
  const reduceMotion = useReducedMotion();
  const settled = useScreenSettled();
  const entering = enterOnMount && !reduceMotion;
  const hold = entering && !settled;
  const Root = as === 'li' ? m.li : m.div;
  const still = reduceMotion ? { duration: 0 } : null;
  return (
    <AnimatePresence initial={entering}>
      {show ? (
        <Root
          key="reveal"
          className={cx(
            (as === 'div' || entering) && 'overflow-y-clip',
            className,
          )}
          inert={entering || undefined}
          initial={{ height: 0, opacity: 0 }}
          animate={
            hold
              ? { height: 0, opacity: 0 }
              : {
                  height: 'auto',
                  opacity: 1,
                  transition: still ?? {
                    height: { duration: DURATION_PANE, ease: FOLD_EASE },
                    opacity: { duration: DURATION_STATE, delay: DURATION_PANE },
                  },
                }
          }
          onAnimationComplete={(target) => {
            if (
              typeof target === 'object' &&
              'opacity' in target &&
              target.opacity === 1
            )
              onEntered?.();
          }}
          exit={{
            height: 0,
            opacity: 0,
            transition: still ?? {
              opacity: { duration: DURATION_STATE },
              height: {
                duration: DURATION_PANE,
                ease: FOLD_EASE,
                delay: DURATION_STATE,
              },
            },
          }}
        >
          {as === 'li' && !gap ? (
            children
          ) : (
            <div className={gap}>{children}</div>
          )}
        </Root>
      ) : null}
    </AnimatePresence>
  );
}
