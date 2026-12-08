'use client';

import * as m from 'motion/react-m';
import { AnimatePresence, useIsPresent } from 'motion/react';
import type { ReactNode } from 'react';

import { useReducedMotion } from '@/components/ui/reduced-motion';
import { cx } from '@/lib/ui/cx';
import { DURATION_STATE, EASE_OUT_QUAD } from '@/lib/ui/motion';

export function FadeInPlace({
  show,
  className,
  children,
}: {
  show: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <AnimatePresence initial={false}>
      {show ? (
        <Faded key="faded" className={className}>
          {children}
        </Faded>
      ) : null}
    </AnimatePresence>
  );
}

function Faded({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  const reduceMotion = useReducedMotion();
  const present = useIsPresent();
  const pace = {
    duration: reduceMotion ? 0 : DURATION_STATE,
    ease: EASE_OUT_QUAD,
  };
  return (
    <m.span
      className={cx('inline-flex', className)}
      inert={!present || undefined}
      initial={reduceMotion ? false : { opacity: 0 }}
      animate={{ opacity: 1, transition: pace }}
      exit={{ opacity: 0, transition: pace }}
    >
      {children}
    </m.span>
  );
}
