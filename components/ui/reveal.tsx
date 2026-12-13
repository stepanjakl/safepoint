'use client';

import { useCallback, useRef, useState, type ReactNode } from 'react';
import * as m from 'motion/react-m';
import { AnimatePresence } from 'motion/react';
import { useReducedMotion } from '@/components/ui/reduced-motion';

import { isShown } from '@/lib/ui/height-ease';
import { DURATION_STATE, pacedDuration } from '@/lib/ui/motion';
import { cx } from '@/lib/ui/cx';
import { useScreenSettled } from './screen-settled';

const FOLD_EASE = [0.4, 0, 0.2, 1] as const;

type RevealProps = {
  show: boolean;
  className?: string;
  gap?: string;
  children: ReactNode;
  as?: 'div' | 'li';
  enterOnMount?: boolean;
  onEntered?: () => void;
};

export function Reveal({ show, enterOnMount = false, ...panel }: RevealProps) {
  const reduceMotion = useReducedMotion();
  const settled = useScreenSettled();
  const entering = enterOnMount && !reduceMotion;
  const [hiddenOnce, setHiddenOnce] = useState(!show || entering);
  if (!show && !hiddenOnce) setHiddenOnce(true);
  return (
    <AnimatePresence initial={entering}>
      {show ? (
        <RevealPanel
          key="reveal"
          {...panel}
          entering={entering}
          held={entering && !settled}
          shownAtStart={!hiddenOnce}
          still={Boolean(reduceMotion)}
        />
      ) : null}
    </AnimatePresence>
  );
}

function RevealPanel({
  gap,
  className,
  children,
  as = 'div',
  onEntered,
  entering,
  held,
  shownAtStart,
  still,
}: Omit<RevealProps, 'show' | 'enterOnMount'> & {
  entering: boolean;
  held: boolean;
  shownAtStart: boolean;
  still: boolean;
}) {
  const Root = as === 'li' ? m.li : m.div;
  const root = useRef<(HTMLDivElement & HTMLLIElement) | null>(null);
  const [travel, setTravel] = useState(0);
  const [painted, setPainted] = useState(shownAtStart || still);
  const [entered, setEntered] = useState(shownAtStart || still);
  const [unseen, setUnseen] = useState(false);
  const attach = useCallback((element: HTMLDivElement & HTMLLIElement) => {
    root.current = element;
    setTravel(pacedDuration(element, 'fold', element.scrollHeight) / 1000);
    if (element.parentElement && !isShown(element.parentElement)) {
      setUnseen(true);
      setPainted(true);
      setEntered(true);
    }
    let second = 0;
    const first = requestAnimationFrame(() => {
      second = requestAnimationFrame(() => setPainted(true));
    });
    return () => {
      cancelAnimationFrame(first);
      cancelAnimationFrame(second);
      root.current = null;
    };
  }, []);
  const pace = still ? { duration: 0 } : null;
  const arrival = still || unseen ? { duration: 0 } : null;
  return (
    <Root
      ref={attach}
      data-reveal=""
      className={cx((as === 'div' || entering) && 'overflow-y-clip', className)}
      inert={(!entered && (entering || held || !painted)) || undefined}
      initial={{ height: 0, opacity: 0 }}
      animate={
        held || !painted
          ? { height: 0, opacity: 0 }
          : {
              height: 'auto',
              opacity: 1,
              transition: arrival ?? {
                height: { duration: travel, ease: FOLD_EASE },
                opacity: { duration: DURATION_STATE, delay: travel },
              },
            }
      }
      onAnimationStart={() =>
        root.current?.setAttribute('data-height-motion', '')
      }
      onAnimationComplete={(target) => {
        root.current?.removeAttribute('data-height-motion');
        if (
          typeof target === 'object' &&
          'opacity' in target &&
          target.opacity === 1
        ) {
          setEntered(true);
          onEntered?.();
        }
      }}
      exit={{
        height: 0,
        opacity: 0,
        transition: pace ?? {
          opacity: { duration: DURATION_STATE },
          height: { duration: travel, ease: FOLD_EASE, delay: DURATION_STATE },
        },
      }}
    >
      {as === 'li' && !gap ? children : <div className={gap}>{children}</div>}
    </Root>
  );
}
