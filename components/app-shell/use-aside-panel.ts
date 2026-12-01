'use client';

import { useEffect, useRef, useState, type KeyboardEvent } from 'react';

import type { SwapDirection } from '@/components/app-shell/drawer-aside';
import { prefersReducedMotion } from '@/lib/ui/motion';

export function useAsidePanel<View>({
  initial,
  place,
  viewKey,
  sameList = () => true,
  scope,
}: {
  initial: View | null;
  place: (view: View) => number;
  viewKey: (view: View) => string;
  sameList?: (from: View, to: View) => boolean;
  scope: string;
}) {
  const [aside, setAside] = useState<View | null>(initial);
  const [exiting, setExiting] = useState(false);
  const [leaving, setLeaving] = useState<View | null>(null);
  const [direction, setDirection] = useState<SwapDirection>('down');
  const opener = useRef<HTMLElement | null>(null);
  const returnTo = useRef<HTMLElement | null>(null);

  const finishExit = () => {
    setAside(null);
    setLeaving(null);
    setExiting(false);
  };
  useEffect(() => {
    if (aside !== null) return;
    const target = returnTo.current;
    returnTo.current = null;
    const active = document.activeElement;
    if (target?.isConnected && (!active || active === document.body)) {
      target.focus();
    }
  }, [aside]);
  const closeAside = (focusId?: string) => {
    if (aside === null || exiting) return;
    const expanded = document.querySelector<HTMLElement>(
      `${scope} [aria-expanded="true"]`,
    );
    const recorded = opener.current?.isConnected ? opener.current : null;
    const target = focusId
      ? document.getElementById(focusId)
      : (expanded ?? recorded);
    opener.current = null;
    returnTo.current = target;
    requestAnimationFrame(() => target?.focus());
    if (prefersReducedMotion()) {
      finishExit();
      return;
    }
    setLeaving(null);
    setExiting(true);
  };
  const openAside = (view: View) => {
    if (aside && !exiting && viewKey(aside) === viewKey(view)) {
      const panel = document.querySelector(`${scope} .drawer-aside`);
      if (panel && panel.getClientRects().length === 0) setAside(view);
      else closeAside();
      return;
    }
    const active = document.activeElement;
    if (active instanceof HTMLElement && !active.closest('.drawer-aside')) {
      opener.current = active;
    }
    returnTo.current = null;
    const reduce = window.matchMedia(
      '(prefers-reduced-motion: reduce)',
    ).matches;
    setLeaving((was) => {
      if (
        !aside ||
        exiting ||
        reduce ||
        (was && viewKey(was) === viewKey(view))
      )
        return null;
      return was ?? aside;
    });
    if (aside && !exiting) setDirection(swapDirection(aside, view));
    setExiting(false);
    setAside(view);
  };
  const onKeyDownCapture = (event: KeyboardEvent) => {
    if (event.key !== 'Escape' || aside === null || exiting) return;
    if (document.querySelector('[role=alertdialog]')) return;
    if (
      event.currentTarget instanceof Node &&
      !event.currentTarget.contains(event.target as Node)
    )
      return;
    event.stopPropagation();
    closeAside();
  };

  function swapDirection(from: View, to: View): SwapDirection {
    const was = place(from);
    const is = place(to);
    return sameList(from, to) && was >= 0 && is >= 0 && is < was
      ? 'up'
      : 'down';
  }

  return {
    aside,
    exiting,
    leaving,
    direction,
    openAside,
    closeAside,
    finishExit,
    onKeyDownCapture,
    forgetOpener: () => {
      opener.current = null;
    },
    settleLeaving: () => setLeaving(null),
  };
}
