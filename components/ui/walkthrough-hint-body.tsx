'use client';

import {
  arrow,
  autoUpdate,
  flip,
  offset,
  shift,
  useFloating,
  type Placement,
} from '@floating-ui/react-dom';
import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
  type RefObject,
} from 'react';
import { createPortal } from 'react-dom';
import { useReducedMotion } from '@/components/ui/reduced-motion';
import { TooltipArrowShape } from './tooltip';
import { WalkthroughDismiss } from './walkthrough-dismiss';

type WalkthroughPlacement = 'right-start' | 'bottom' | 'bottom-start';

type TargetBox = {
  x: number;
  y: number;
  width: number;
  height: number;
  radius: number;
};

function hasAnchorPositioning() {
  return (
    typeof CSS !== 'undefined' &&
    typeof CSS.supports === 'function' &&
    CSS.supports('anchor-name: --a') &&
    CSS.supports('top: anchor(bottom)')
  );
}

function isFullyInView(target: HTMLElement, rect: DOMRect) {
  if (rect.width <= 0 || rect.height <= 0) return false;
  let top = 0;
  let bottom = window.innerHeight;
  let left = 0;
  let right = window.innerWidth;
  for (let node = target.parentElement; node; node = node.parentElement) {
    const style = getComputedStyle(node);
    const clipY =
      style.overflowY === 'auto' ||
      style.overflowY === 'scroll' ||
      style.overflowY === 'hidden' ||
      style.overflowY === 'clip';
    const clipX =
      style.overflowX === 'auto' ||
      style.overflowX === 'scroll' ||
      style.overflowX === 'hidden' ||
      style.overflowX === 'clip';
    if (clipY || clipX) {
      const box = node.getBoundingClientRect();
      if (clipY) {
        top = Math.max(top, box.top);
        bottom = Math.min(bottom, box.bottom);
      }
      if (clipX) {
        left = Math.max(left, box.left);
        right = Math.min(right, box.right);
      }
    }
  }
  const tolerance = 0.5;
  return (
    rect.top >= top - tolerance &&
    rect.bottom <= bottom + tolerance &&
    rect.left >= left - tolerance &&
    rect.right <= right + tolerance
  );
}

function applyCutout(cutout: SVGRectElement, box: TargetBox) {
  cutout.setAttribute('x', String(box.x));
  cutout.setAttribute('y', String(box.y));
  cutout.setAttribute('width', String(box.width));
  cutout.setAttribute('height', String(box.height));
  cutout.setAttribute('rx', String(box.radius));
  cutout.setAttribute('ry', String(box.radius));
}

export function WalkthroughHintBody({
  isOpen,
  targetRef,
  focusRef,
  descriptionId,
  onDismiss,
  onInteractOutside,
  title,
  preferredPlacement = 'responsive',
  step,
  children,
}: {
  isOpen: boolean;
  targetRef: RefObject<HTMLElement | null>;
  focusRef?: RefObject<HTMLElement | null>;
  descriptionId: string;
  onDismiss: () => void;
  onInteractOutside?: () => void;
  title: string;
  preferredPlacement?: 'responsive' | WalkthroughPlacement;
  step?: string;
  children: ReactNode;
}) {
  const [supportsAnchor] = useState(hasAnchorPositioning);
  const cssAnchored = supportsAnchor && preferredPlacement !== 'bottom-start';
  const [visible, setVisible] = useState(false);
  const [responsivePlacement, setResponsivePlacement] =
    useState<WalkthroughPlacement | null>(null);
  const [arrowEl, setArrowEl] = useState<HTMLDivElement | null>(null);
  const [titleCenter, setTitleCenter] = useState(24);
  const [targetRadius, setTargetRadius] = useState(0);
  const floatingNodeRef = useRef<HTMLDivElement | null>(null);
  const cutoutRef = useRef<SVGRectElement | null>(null);
  const lastBoxRef = useRef<TargetBox | null>(null);
  const reduceMotion = useReducedMotion();
  const open = isOpen && visible;
  const [present, setPresent] = useState(false);
  const [entering, setEntering] = useState(false);
  const [backdropPresent, setBackdropPresent] = useState(false);
  if (open && !present) {
    setPresent(true);
    if (!reduceMotion) setEntering(true);
  }
  if (open && !backdropPresent) setBackdropPresent(true);
  if (!open && reduceMotion && present) {
    setPresent(false);
    setEntering(false);
  }
  if (!open && reduceMotion && backdropPresent) setBackdropPresent(false);
  const rawId = useId();
  const anchorName = `--walkthrough-target-${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const [initialBox, setInitialBox] = useState<TargetBox | null>(null);

  const syncTarget = useCallback(() => {
    const target = targetRef.current;
    if (!target) {
      setVisible(false);
      return;
    }
    const rect = target.getBoundingClientRect();
    const available =
      target.checkVisibility() &&
      !target.closest('[inert], [aria-hidden="true"]') &&
      isFullyInView(target, rect);
    if (available) {
      const parsedRadius =
        parseFloat(getComputedStyle(target).borderRadius) || 0;
      const radius = Math.min(parsedRadius, rect.width / 2, rect.height / 2);
      setTargetRadius((current) => (current === radius ? current : radius));
      if (!cssAnchored) {
        const next: TargetBox = {
          x: rect.x,
          y: rect.y,
          width: rect.width,
          height: rect.height,
          radius,
        };
        lastBoxRef.current = next;
        if (cutoutRef.current) applyCutout(cutoutRef.current, next);
        setInitialBox((current) => current ?? next);
      }
    }
    setVisible(available);
  }, [cssAnchored, targetRef]);

  const placement: Placement =
    preferredPlacement === 'responsive'
      ? (responsivePlacement ?? 'bottom')
      : preferredPlacement;
  const placementReady =
    preferredPlacement !== 'responsive' || responsivePlacement !== null;

  const {
    refs,
    floatingStyles,
    placement: resolvedPlacement,
    middlewareData,
    isPositioned,
    update,
  } = useFloating({
    open: open && !cssAnchored,
    placement,
    strategy: 'fixed',
    middleware: [
      offset(({ placement: currentPlacement, rects, elements }) => {
        const currentSide = currentPlacement.split('-')[0];
        if (currentSide !== 'right' && currentSide !== 'left') {
          return { mainAxis: 16, crossAxis: 0 };
        }
        const heading = elements.floating.querySelector('h2');
        const crossAxis = heading
          ? rects.reference.height / 2 -
            (heading.offsetTop + heading.offsetHeight / 2)
          : 0;
        return { mainAxis: 16, crossAxis };
      }),
      flip({ padding: 12 }),
      shift({ padding: 12 }),
      ...(arrowEl ? [arrow({ element: arrowEl, padding: 14 })] : []),
    ],
    whileElementsMounted: (reference, floating, recompute) =>
      autoUpdate(reference, floating, () => {
        syncTarget();
        recompute();
      }),
  });

  useLayoutEffect(() => {
    if (!cssAnchored || (!isOpen && !present && !backdropPresent)) return;
    const target = targetRef.current;
    if (!target) return;
    target.style.setProperty('anchor-name', anchorName);
    return () => {
      if (target.style.getPropertyValue('anchor-name') === anchorName) {
        target.style.removeProperty('anchor-name');
      }
    };
  }, [anchorName, backdropPresent, isOpen, present, cssAnchored, targetRef]);

  const [foundTarget, setFoundTarget] = useState(0);
  useLayoutEffect(() => {
    if (!isOpen) return;
    const target = targetRef.current;
    if (!target) {
      let attempts = 0;
      let frame = 0;
      const poll = () => {
        if (targetRef.current) {
          setFoundTarget((n) => n + 1);
          return;
        }
        if (++attempts < 300) frame = requestAnimationFrame(poll);
      };
      frame = requestAnimationFrame(poll);
      return () => cancelAnimationFrame(frame);
    }
    if (!cssAnchored) refs.setReference(target);
    let syncFrame = 0;
    const scheduleSync = () => {
      if (syncFrame) return;
      syncFrame = requestAnimationFrame(() => {
        syncFrame = 0;
        syncTarget();
      });
    };
    syncTarget();
    const observer = new MutationObserver(scheduleSync);
    for (let node: Element | null = target; node; node = node.parentElement) {
      observer.observe(node, {
        attributes: true,
        attributeFilter: ['inert', 'aria-hidden', 'hidden', 'class', 'style'],
      });
    }
    const resize = new ResizeObserver(scheduleSync);
    resize.observe(target);
    const intersection = new IntersectionObserver(scheduleSync, {
      threshold: [0, 0.5, 1],
    });
    intersection.observe(target);
    window.addEventListener('resize', scheduleSync);
    window.addEventListener('scroll', scheduleSync, true);
    return () => {
      cancelAnimationFrame(syncFrame);
      observer.disconnect();
      resize.disconnect();
      intersection.disconnect();
      window.removeEventListener('resize', scheduleSync);
      window.removeEventListener('scroll', scheduleSync, true);
    };
  }, [isOpen, refs, cssAnchored, syncTarget, targetRef, foundTarget]);

  useLayoutEffect(() => {
    if (!open) return;
    const floating = floatingNodeRef.current;
    if (!floating) return;
    function readMetrics() {
      const node = floatingNodeRef.current;
      if (!node) return;
      if (preferredPlacement === 'responsive') {
        const next: WalkthroughPlacement =
          getComputedStyle(node)
            .getPropertyValue('--walkthrough-placement')
            .trim() === 'right'
            ? 'right-start'
            : 'bottom';
        setResponsivePlacement((current) =>
          current === next ? current : next,
        );
      }
      const heading = node.querySelector('h2');
      if (heading) {
        const center = heading.offsetTop + heading.offsetHeight / 2;
        setTitleCenter((current) => (current === center ? current : center));
      }
      if (!cssAnchored) update();
    }
    readMetrics();
    const resize = new ResizeObserver(readMetrics);
    resize.observe(floating);
    window.addEventListener('resize', readMetrics);
    return () => {
      resize.disconnect();
      window.removeEventListener('resize', readMetrics);
    };
  }, [open, preferredPlacement, cssAnchored, update]);

  const headingRef = useRef<HTMLHeadingElement>(null);
  const bodyRef = useRef<HTMLParagraphElement>(null);

  useLayoutEffect(() => {
    if (!present) return;
    const node = floatingNodeRef.current;
    const heading = headingRef.current;
    const body = bodyRef.current;
    if (!node || !heading || !body) return;

    const lineBoxes = () => {
      const range = document.createRange();
      range.selectNodeContents(body);
      const lines: Array<{ y: number; left: number; right: number }> = [];
      for (const rect of range.getClientRects()) {
        if (rect.width === 0 && rect.height === 0) continue;
        const match = lines.find((line) => Math.abs(line.y - rect.y) < 4);
        if (match) {
          match.left = Math.min(match.left, rect.left);
          match.right = Math.max(match.right, rect.right);
        } else {
          lines.push({ y: rect.y, left: rect.left, right: rect.right });
        }
      }
      return lines;
    };

    const fitWidth = () => {
      node.style.removeProperty('--walkthrough-width');
      body.style.removeProperty('text-wrap');
      const cap = node.getBoundingClientRect().width;
      const style = getComputedStyle(node);
      const chrome =
        parseFloat(style.paddingLeft) +
        parseFloat(style.paddingRight) +
        parseFloat(style.borderLeftWidth) +
        parseFloat(style.borderRightWidth);
      const initial = lineBoxes();
      if (!initial.length) return;
      const content = Math.max(
        heading.getBoundingClientRect().width,
        ...initial.map((line) => line.right - line.left),
      );
      let width = Math.min(cap, Math.ceil(content + chrome));
      node.style.setProperty('--walkthrough-width', `${width}px`);
      body.style.textWrap = 'wrap';
      while (lineBoxes().length > initial.length && width < cap) {
        width = Math.min(cap, width + 1);
        node.style.setProperty('--walkthrough-width', `${width}px`);
      }
    };

    fitWidth();
    let cancelled = false;
    void document.fonts?.ready.then(() => {
      if (!cancelled) fitWidth();
    });
    return () => {
      cancelled = true;
    };
  }, [present, title, children]);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      event.preventDefault();
      if (floatingNodeRef.current?.contains(document.activeElement)) {
        (focusRef ?? targetRef).current?.focus({ preventScroll: true });
      }
      onDismiss();
    }
    function onPointerDown(event: PointerEvent) {
      const clicked = event.target as Node | null;
      if (!clicked) return;
      if (floatingNodeRef.current?.contains(clicked)) return;
      if (targetRef.current?.contains(clicked)) return;
      (onInteractOutside ?? onDismiss)();
    }
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', onPointerDown, true);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerdown', onPointerDown, true);
    };
  }, [focusRef, onDismiss, onInteractOutside, open, targetRef]);

  const activePlacement = cssAnchored ? placement : resolvedPlacement;
  const side = activePlacement.split('-')[0] as
    'top' | 'bottom' | 'left' | 'right';
  const arrowX = middlewareData.arrow?.x ?? 0;
  const arrowY = middlewareData.arrow?.y ?? 0;
  const fallbackArrowStyle: CSSProperties = {
    position: 'absolute',
    ...(side === 'bottom'
      ? { bottom: '100%', left: arrowX }
      : side === 'top'
        ? { top: '100%', left: arrowX }
        : side === 'right'
          ? { right: '100%', top: arrowY }
          : { left: '100%', top: arrowY }),
  };
  const anchorOrigin = cssAnchored
    ? side === 'right'
      ? `0% ${titleCenter}px`
      : '50% 0%'
    : side === 'bottom'
      ? `${arrowX + 8}px 0%`
      : side === 'top'
        ? `${arrowX + 8}px 100%`
        : side === 'right'
          ? `0% ${arrowY + 8}px`
          : `100% ${arrowY + 8}px`;
  const readyToShow = placementReady && (cssAnchored || isPositioned);
  const hintStyle: CSSProperties = cssAnchored
    ? {
        '--walkthrough-anchor': anchorName,
        '--walkthrough-title-center': `${titleCenter}px`,
        '--trigger-anchor-point': anchorOrigin,
        visibility: readyToShow ? undefined : 'hidden',
      }
    : {
        ...floatingStyles,
        zIndex: 100000,
        visibility: readyToShow ? undefined : 'hidden',
        '--trigger-anchor-point': anchorOrigin,
      };

  return (
    <>
      {isOpen && (
        <span id={descriptionId} className="sr-only">
          {children}
        </span>
      )}
      {backdropPresent &&
        (cssAnchored
          ? createPortal(
              <div
                className="walkthrough-backdrop walkthrough-backdrop-anchor walkthrough-cutout"
                data-state={open ? 'open' : 'closing'}
                style={{
                  '--walkthrough-anchor': anchorName,
                  '--walkthrough-radius': `${targetRadius}px`,
                }}
                onAnimationEnd={(event) => {
                  if (event.target === event.currentTarget && !open)
                    setBackdropPresent(false);
                }}
                aria-hidden="true"
              />,
              document.body,
            )
          : initialBox &&
            createPortal(
              <svg
                className="walkthrough-backdrop"
                data-state={open ? 'open' : 'closing'}
                onAnimationEnd={(event) => {
                  if (event.target === event.currentTarget && !open)
                    setBackdropPresent(false);
                }}
                aria-hidden="true"
                focusable="false"
              >
                <defs>
                  <mask id={rawId} maskUnits="userSpaceOnUse">
                    <rect width="100%" height="100%" fill="white" />
                    <rect
                      ref={(node) => {
                        cutoutRef.current = node;
                        if (node && lastBoxRef.current)
                          applyCutout(node, lastBoxRef.current);
                      }}
                      className="walkthrough-cutout"
                      x={initialBox.x}
                      y={initialBox.y}
                      width={initialBox.width}
                      height={initialBox.height}
                      rx={initialBox.radius}
                      ry={initialBox.radius}
                      fill="black"
                    />
                  </mask>
                </defs>
                <rect width="100%" height="100%" mask={`url(#${rawId})`} />
              </svg>,
              document.body,
            ))}
      {present &&
        createPortal(
          <div
            ref={(node) => {
              floatingNodeRef.current = node;
              if (!cssAnchored) refs.setFloating(node);
            }}
            role="dialog"
            aria-label={title}
            inert={!open}
            aria-hidden={!open || undefined}
            style={hintStyle}
            className="app-tooltip ground-tooltip walkthrough-hint"
            data-rich
            data-anchored={cssAnchored ? 'true' : undefined}
            data-placement={side}
            data-entering={open && entering && readyToShow ? 'true' : undefined}
            data-exiting={!open ? 'true' : undefined}
            data-walkthrough-step={step}
            onAnimationEnd={(event) => {
              if (event.target !== event.currentTarget) return;
              if (open) {
                setEntering(false);
              } else {
                setPresent(false);
                setEntering(false);
              }
            }}
          >
            <div
              ref={cssAnchored ? undefined : setArrowEl}
              className="app-tooltip-arrow walkthrough-arrow"
              data-placement={side}
              style={cssAnchored ? undefined : fallbackArrowStyle}
            >
              <TooltipArrowShape />
            </div>
            <h2 ref={headingRef} className="text-body w-fit font-semibold">
              {title}
            </h2>
            <WalkthroughDismiss
              onPress={() => {
                (focusRef ?? targetRef).current?.focus({ preventScroll: true });
                onDismiss();
              }}
            />
            <p
              ref={bodyRef}
              className="text-dense font-book text-muted mt-1.5 leading-normal text-balance"
            >
              {children}
            </p>
          </div>,
          document.body,
        )}
    </>
  );
}
