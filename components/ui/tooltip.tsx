'use client';

import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentProps,
  type ReactNode,
  type RefObject,
} from 'react';
import {
  Focusable,
  OverlayArrow,
  Tooltip as AriaTooltip,
  TooltipTrigger,
  type TooltipProps,
} from 'react-aria-components';

const ARROW_TIP_RADIUS = 1.43;

function arrowPaths(tipRadius: number) {
  const round = (value: number) => Number(value.toFixed(3));
  const edgeHalf = Math.min(tipRadius * 1.4, 2);
  const edgeY = round(7.4 - 1.4 * edgeHalf);
  const highlightHalf = edgeHalf * 0.72;
  const highlightY = round(5.92 - 1.444 * highlightHalf);
  const edge = `M0 1C3.2 1 4 1.8 6 4.6L${round(8 - edgeHalf)} ${edgeY}Q8 7.4 ${round(8 + edgeHalf)} ${edgeY}L10 4.6C12 1.8 12.8 1 16 1`;
  return {
    fill: `${edge}V-3H0Z`,
    edge,
    highlight: `M0 0C3.6 0 4.64 1.36 6.56 3.84L${round(8 - highlightHalf)} ${highlightY}Q8 5.92 ${round(8 + highlightHalf)} ${highlightY}L9.44 3.84C11.36 1.36 12.4 0 16 0`,
  };
}

const ARROW = arrowPaths(ARROW_TIP_RADIUS);

const inertListeners = new Set<() => void>();
let inertObserver: MutationObserver | null = null;

function watchInert(listener: () => void) {
  inertListeners.add(listener);
  inertObserver ??= new MutationObserver(() =>
    inertListeners.forEach((notify) => notify()),
  );
  if (inertListeners.size === 1)
    inertObserver.observe(document.documentElement, {
      subtree: true,
      attributeFilter: ['inert'],
    });
  return () => {
    inertListeners.delete(listener);
    if (inertListeners.size === 0) inertObserver?.disconnect();
  };
}

function useInsideInert(ref: RefObject<HTMLElement | null>) {
  const [inside, setInside] = useState(true);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    let frame = 0;
    const read = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() =>
        setInside(element.closest('[inert]') !== null),
      );
    };
    read();
    const unwatch = watchInert(read);
    return () => {
      cancelAnimationFrame(frame);
      unwatch();
    };
  }, [ref]);
  return inside;
}

export function TooltipArrowShape() {
  const inside = `tooltip-arrow-${useId().replace(/[^\w-]/g, '')}`;
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
      <defs>
        <clipPath id={inside}>
          <path d={ARROW.fill} />
        </clipPath>
      </defs>
      <path className="tooltip-arrow-outline" d={ARROW.edge} />
      <path className="tooltip-arrow-layer tooltip-arrow-rim" d={ARROW.edge} />
      <path className="tooltip-arrow-fill" d={ARROW.fill} />
      <path className="tooltip-arrow-edge" d={ARROW.edge} />
      <path className="tooltip-arrow-highlight" d={ARROW.highlight} />
      <g className="tooltip-arrow-layer" clipPath={`url(#${inside})`}>
        <path className="tooltip-arrow-sheen-soft" d={ARROW.edge} />
        <path className="tooltip-arrow-sheen" d={ARROW.edge} />
        <path className="tooltip-arrow-ring-soft" d={ARROW.edge} />
        <path className="tooltip-arrow-ring" d={ARROW.edge} />
      </g>
    </svg>
  );
}

export function Tooltip({
  children,
  label,
  description,
  content,
  placement = 'top',
  offset = 8,
  containerPadding,
  anchor,
  triggerRef,
  isDisabled = false,
  isOpen,
  onOpenChange,
}: {
  children: ComponentProps<typeof Focusable>['children'];
  label: string;
  description?: ReactNode;
  content?: ReactNode;
  placement?: TooltipProps['placement'];
  offset?: TooltipProps['offset'];
  containerPadding?: TooltipProps['containerPadding'];
  anchor?: 'notch';
  triggerRef?: TooltipProps['triggerRef'];
  isDisabled?: boolean;
  isOpen?: boolean;
  onOpenChange?: (isOpen: boolean) => void;
}) {
  const focusRef = useRef<HTMLElement>(null);
  const insideInert = useInsideInert(focusRef);
  return (
    <TooltipTrigger
      delay={0}
      closeDelay={0}
      isDisabled={isDisabled}
      isOpen={isOpen}
      onOpenChange={onOpenChange}
    >
      <Focusable
        ref={focusRef}
        isDisabled={insideInert}
        onKeyDown={(event) => {
          if (event.key === 'Escape') event.continuePropagation();
        }}
      >
        {children}
      </Focusable>
      {isOpen === false ? null : (
        <AriaTooltip
          className="app-tooltip ground-tooltip group"
          offset={offset}
          containerPadding={containerPadding}
          triggerRef={triggerRef}
          placement={placement}
          data-rich={content ? true : undefined}
          data-anchor={anchor}
        >
          <OverlayArrow className="app-tooltip-arrow flex">
            <TooltipArrowShape />
          </OverlayArrow>
          <span className="group-data-[rich]:text-dense font-medium group-data-[rich]:[font-weight:650]">
            {label}
          </span>
          {description ? (
            <span className="text-micro group-data-[rich]:text-meta text-muted">
              {description}
            </span>
          ) : null}
          {content}
        </AriaTooltip>
      )}
    </TooltipTrigger>
  );
}

export function OverflowTooltip({
  label,
  children,
  isOpen,
}: {
  label: string;
  children: ComponentProps<typeof Focusable>['children'];
  isOpen?: boolean;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const [overflowing, setOverflowing] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  if (dismissed && !isOpen) setDismissed(false);
  useLayoutEffect(() => {
    const element = ref.current?.firstElementChild;
    if (!(element instanceof HTMLElement)) return;
    const measure = () =>
      setOverflowing(element.scrollWidth > element.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    document.fonts.addEventListener('loadingdone', measure);
    return () => {
      observer.disconnect();
      document.fonts.removeEventListener('loadingdone', measure);
    };
  }, [label]);
  return (
    <span ref={ref} className="block min-w-0 flex-1">
      <Tooltip
        label={label}
        isDisabled={!overflowing}
        isOpen={overflowing && !dismissed ? isOpen : false}
        onOpenChange={(open) => {
          if (!open && isOpen) setDismissed(true);
        }}
      >
        {children}
      </Tooltip>
    </span>
  );
}
