'use client';

import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type RefObject,
} from 'react';
import type { StepStatus } from '@/lib/shell/model';
import { prefersReducedMotion } from '@/lib/ui/motion';
import { useScreenSettled } from '@/components/ui/screen-settled';

export const ThreadOffscreen = createContext(false);

const FOLLOW_SLACK_PX = 24;
const FOLLOW_STEP_PX = 8;
const GLIDE_LIMIT_MS = 700;

export function scrollerOf(element: Element | null): HTMLElement | null {
  for (
    let node = element?.parentElement ?? null;
    node;
    node = node.parentElement
  ) {
    const { overflowY } = getComputedStyle(node);
    if (overflowY === 'auto' || overflowY === 'scroll') return node;
  }
  return null;
}

function coveredTop(thread: HTMLElement, scroller: HTMLElement | null) {
  const scrollerTop = scroller?.getBoundingClientRect().top ?? 0;
  let edge = scrollerTop;
  for (const sibling of thread.parentElement?.children ?? []) {
    if (sibling === thread) break;
    if (!(sibling instanceof HTMLElement)) continue;
    const { position, top } = getComputedStyle(sibling);
    if (position !== 'sticky' || top === 'auto') continue;
    edge = Math.max(edge, scrollerTop + parseFloat(top) + sibling.offsetHeight);
  }
  return edge;
}

function titleRestsAt(thread: HTMLElement, scroller: HTMLElement | null) {
  const latest =
    thread.querySelector(':scope > [data-current]') ?? thread.lastElementChild;
  if (!latest) return Infinity;
  return (
    (scroller ? scroller.scrollTop : window.scrollY) +
    latest.getBoundingClientRect().top -
    coveredTop(thread, scroller) -
    (parseFloat(getComputedStyle(latest).scrollMarginTop) || 0)
  );
}

function scrollEnd(scroller: HTMLElement | null) {
  return scroller
    ? scroller.scrollHeight - scroller.clientHeight
    : document.documentElement.scrollHeight - window.innerHeight;
}

function followTarget(thread: HTMLElement, scroller: HTMLElement | null) {
  const current = scroller ? scroller.scrollTop : window.scrollY;
  const rests = titleRestsAt(thread, scroller);
  if (current > rests + FOLLOW_SLACK_PX) return scrollEnd(scroller);
  return Math.min(scrollEnd(scroller), Math.max(current, rests));
}

function scrollToTarget(
  scroller: HTMLElement | null,
  top: number,
  behavior: ScrollBehavior,
) {
  (scroller ?? window).scrollTo({ top, behavior });
}

export function useFollowRun(
  list: RefObject<HTMLOListElement | null>,
  lastId: string | undefined,
  lastStatus: StepStatus | undefined,
  hasEnd = false,
  stepCount?: number,
  resetKey: number | string = 0,
) {
  const [behind, setBehind] = useState(false);
  const pinned = useRef(true);
  const catchingUp = useRef(false);
  const offerPending = useRef(false);
  const updateOffer = useRef<(() => void) | null>(null);
  const judgePlace = useRef<(() => void) | null>(null);
  const offscreen = useContext(ThreadOffscreen);
  const settled = useScreenSettled() && !offscreen;
  const settledNow = useRef(settled);
  const followNow = useRef<(() => void) | null>(null);
  const previousId = useRef<string | undefined>(undefined);
  const previousStatus = useRef<StepStatus | undefined>(undefined);
  const previousCount = useRef<number | undefined>(undefined);

  useEffect(() => {
    const thread = list.current;
    if (!thread) return;

    const scroller = scrollerOf(thread);
    const scrollTarget = scroller ?? window;
    const position = () => (scroller ? scroller.scrollTop : window.scrollY);
    const distanceToTarget = () => followTarget(thread, scroller) - position();
    const atFollowPoint = () => distanceToTarget() <= FOLLOW_SLACK_PX;

    const atLatest = () => {
      const latest =
        thread.querySelector(':scope > [data-current]') ??
        thread.lastElementChild;
      if (!latest) return false;
      const viewport = scroller?.getBoundingClientRect();
      const step = latest.getBoundingClientRect();
      return (
        step.bottom > (viewport?.top ?? 0) &&
        step.top <= (viewport?.bottom ?? window.innerHeight) - FOLLOW_SLACK_PX
      );
    };

    pinned.current = true;
    catchingUp.current = false;
    offerPending.current = false;
    const clearBehind = resetKey ? setTimeout(() => setBehind(false)) : null;

    const checkOffer = (reached = atFollowPoint() || atLatest()) => {
      if (reached) offerPending.current = false;
      setBehind(offerPending.current && !catchingUp.current);
    };
    updateOffer.current = checkOffer;

    let judged = false;
    judgePlace.current = () => {
      if (judged) return;
      judged = true;
      pinned.current = atFollowPoint() || atLatest();
    };

    const initialCheck = requestAnimationFrame(() => {
      if (!settledNow.current) return;
      offerPending.current = true;
      checkOffer();
    });

    let gliding = false;
    let followedTo: number | undefined;
    let glideLimit: ReturnType<typeof setTimeout> | undefined;
    followNow.current = () => {
      if (!pinned.current) return;
      const target = followTarget(thread, scroller);
      followedTo = target;
      scrollToTarget(scroller, target, 'instant');
    };
    const follow = () => {
      if (!settledNow.current) return;
      const distance = distanceToTarget();
      if (distance < 1 && !gliding) return;
      gliding =
        !prefersReducedMotion() && (gliding || distance > FOLLOW_STEP_PX);
      const target = followTarget(thread, scroller);
      followedTo = gliding ? undefined : target;
      scrollToTarget(scroller, target, gliding ? 'smooth' : 'instant');
      clearTimeout(glideLimit);
      if (gliding) glideLimit = setTimeout(onScrollEnd, GLIDE_LIMIT_MS);
    };
    const onScrollEnd = () => {
      clearTimeout(glideLimit);
      if (!gliding) return;
      gliding = false;
      if (distanceToTarget() > 1) follow();
    };

    const onScroll = () => {
      if (gliding) return;
      const ours =
        followedTo !== undefined && Math.abs(position() - followedTo) <= 1;
      followedTo = undefined;
      if (ours) return;
      judged = true;
      const following = atFollowPoint();
      const reached = following || atLatest();
      pinned.current = following;
      if (reached) catchingUp.current = false;
      checkOffer(reached);
    };

    const onUserInput = () => {
      catchingUp.current = false;
      gliding = false;
    };

    let initialized = false;
    let lastHeight = 0;
    const growth = new ResizeObserver(() => {
      const nextHeight = thread.offsetHeight;
      if (!initialized) {
        initialized = true;
        lastHeight = nextHeight;
        return;
      }
      const grew = nextHeight > lastHeight;
      lastHeight = nextHeight;
      if (grew && pinned.current) follow();
    });
    growth.observe(thread);

    scrollTarget.addEventListener('scroll', onScroll, { passive: true });
    scrollTarget.addEventListener('scrollend', onScrollEnd);
    const inputs = ['wheel', 'touchmove', 'keydown'] as const;
    inputs.forEach((type) =>
      window.addEventListener(type, onUserInput, { passive: true }),
    );
    return () => {
      updateOffer.current = null;
      followNow.current = null;
      judgePlace.current = null;
      clearTimeout(glideLimit);
      cancelAnimationFrame(initialCheck);
      if (clearBehind) clearTimeout(clearBehind);
      growth.disconnect();
      scrollTarget.removeEventListener('scroll', onScroll);
      scrollTarget.removeEventListener('scrollend', onScrollEnd);
      inputs.forEach((type) => window.removeEventListener(type, onUserInput));
    };
  }, [list, resetKey]);

  const wasSettled = useRef(settled);
  useLayoutEffect(() => {
    settledNow.current = settled;
    const arrived = settled && !wasSettled.current;
    wasSettled.current = settled;
    if (!arrived) return;
    followNow.current?.();
    offerPending.current = true;
    const frame = requestAnimationFrame(() => updateOffer.current?.());
    return () => cancelAnimationFrame(frame);
  }, [settled]);

  useEffect(() => {
    if (!settled) return;
    let second = 0;
    const first = requestAnimationFrame(() => {
      second = requestAnimationFrame(() => judgePlace.current?.());
    });
    return () => {
      cancelAnimationFrame(first);
      cancelAnimationFrame(second);
    };
  }, [settled, resetKey]);

  useEffect(() => {
    const restarted =
      stepCount !== undefined &&
      previousCount.current !== undefined &&
      stepCount < previousCount.current;
    previousCount.current = stepCount;

    const arrived =
      !restarted &&
      previousId.current !== undefined &&
      previousId.current !== lastId;
    const becameActionable =
      (lastStatus === 'attention' || lastStatus === 'blocked') &&
      (arrived || previousStatus.current !== lastStatus);
    const statusChanged = previousStatus.current !== lastStatus;
    previousId.current = lastId;
    previousStatus.current = lastStatus;

    if (restarted) {
      pinned.current = true;
      catchingUp.current = false;
      offerPending.current = false;
      const timer = setTimeout(() => setBehind(false));
      return () => clearTimeout(timer);
    }

    if (hasEnd && pinned.current && list.current) {
      const scroller = scrollerOf(list.current);
      scrollToTarget(scroller, followTarget(list.current, scroller), 'instant');
    }

    if (arrived || statusChanged) {
      offerPending.current = becameActionable && !pinned.current;
      const frame = requestAnimationFrame(() => updateOffer.current?.());
      return () => cancelAnimationFrame(frame);
    }
  }, [list, lastId, lastStatus, hasEnd, stepCount]);

  const catchUp = () => {
    pinned.current = false;
    offerPending.current = false;
    const smooth = !prefersReducedMotion();
    catchingUp.current = true;
    const current = list.current?.querySelector<HTMLElement>(
      ':scope > [data-current]',
    );
    const target =
      current?.querySelector<HTMLElement>(
        'button.thread-step-toggle, button.thread-step-heading-action',
      ) ?? current;
    target?.focus({ preventScroll: true });
    if (list.current && current) {
      const scroller = scrollerOf(list.current);
      scrollToTarget(
        scroller,
        Math.min(scrollEnd(scroller), titleRestsAt(list.current, scroller)),
        smooth ? 'smooth' : 'instant',
      );
    }
    setBehind(false);
  };

  return { behind, catchUp };
}
