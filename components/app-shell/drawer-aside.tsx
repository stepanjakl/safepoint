'use client';

import {
  useEffect,
  useEffectEvent,
  useId,
  useRef,
  useState,
  type AnimationEvent,
  type ReactNode,
  type Ref,
} from 'react';
import { cx } from '@/lib/ui/cx';
import { useScreenSettled } from '@/components/ui/screen-settled';
import { useScrollbar } from '@/components/ui/scrollbar';

export type SwapDirection = 'up' | 'down';

export type AsideView =
  | { kind: 'input'; id: string }
  | { kind: 'add-input' }
  | {
      kind: 'version';
      version: string;
      face: 'text' | 'changes';
      passive?: boolean;
    }
  | { kind: 'edit' };

export function viewKey(view: AsideView): string {
  switch (view.kind) {
    case 'input':
      return `input:${view.id}`;
    case 'version':
      return `version:${view.version}`;
    default:
      return view.kind;
  }
}

export type AsideLayer = {
  key: string;
  eyebrow: string;
  title: ReactNode;
  announce: string;
  meta?: ReactNode;
  leading?: ReactNode;
  focusOnOpen?: boolean;
  band?: boolean;
  headless?: boolean;
  body: ReactNode;
};

export const PANEL =
  'control-face surface-floating rounded-drawer relative h-full overflow-clip';

export const CLOSE_BUTTON =
  'control-face control-hairline control-drawer-close text-muted-strong interact:control-drawer-close-hover interact:text-primary grid size-8 flex-none cursor-pointer place-items-center rounded-full';

const EXIT_FALLBACK_MS = 600;
const LEAVE_FALLBACK_MS = 300;

export function DrawerAside({
  current,
  leaving,
  persistentBand,
  direction,
  exiting,
  onExited,
  onLeft,
  flat = false,
  className,
}: {
  current: AsideLayer;
  leaving: AsideLayer | null;
  persistentBand?: ReactNode;
  direction: SwapDirection;
  exiting: boolean;
  onExited: () => void;
  onLeft: () => void;
  flat?: boolean;
  className?: string;
}) {
  const titleId = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  const settled = useScreenSettled();
  const [withSection] = useState(!settled);
  const [entered, setEntered] = useState(false);
  const [openedWith] = useState(current.key);
  const [swapped, setSwapped] = useState(false);
  if (!swapped && current.key !== openedWith) setSwapped(true);
  const arrived = useRef(false);

  const exited = useRef(onExited);
  const left = useRef(onLeft);
  useEffect(() => {
    exited.current = onExited;
    left.current = onLeft;
  });
  useEffect(() => {
    if (!exiting) return;
    const fallback = window.setTimeout(
      () => exited.current(),
      EXIT_FALLBACK_MS,
    );
    return () => window.clearTimeout(fallback);
  }, [exiting]);
  const leavingKey = leaving?.key;
  useEffect(() => {
    if (leavingKey === undefined) return;
    const fallback = window.setTimeout(() => left.current(), LEAVE_FALLBACK_MS);
    return () => window.clearTimeout(fallback);
  }, [leavingKey]);

  const shownKey = leaving ? null : current.key;
  const focusShown = useEffectEvent(() => {
    if (!arrived.current) {
      arrived.current = true;
      if (current.focusOnOpen !== false) heading.current?.focus();
      return;
    }
    const active = document.activeElement;
    if (!active || active === document.body || active.closest('[inert]')) {
      heading.current?.focus();
    }
  });
  useEffect(() => {
    if (shownKey !== null) focusShown();
  }, [shownKey]);

  const motion = direction === 'down' ? 'up' : 'down';
  const shown = leaving ?? current;
  const [swappedIn, setSwappedIn] = useState<string | null>(null);
  const swapClass = leaving
    ? 'swap-leave'
    : (swapped || current.key !== openedWith) &&
        !(flat && swappedIn === current.key)
      ? 'swap-enter'
      : undefined;
  const layer = (
    <AsideContent
      key={persistentBand ? undefined : shown.key}
      layer={shown}
      titleId={titleId}
      headingRef={heading}
      persistentBand={persistentBand}
      swapClass={swapClass}
      motion={swapClass ? motion : undefined}
      inert={Boolean(leaving)}
      onAnimationEnd={
        leaving
          ? (event) => {
              if (event.target === event.currentTarget) onLeft();
            }
          : (event) => {
              if (event.animationName === 'swap-enter')
                setSwappedIn(current.key);
            }
      }
    />
  );

  return (
    <section
      aria-labelledby={titleId}
      data-exiting={exiting || undefined}
      data-flat={flat || undefined}
      data-with-section={(flat && withSection) || undefined}
      data-entered={(flat && entered && !exiting) || undefined}
      onAnimationEnd={(event) => {
        if (event.target !== event.currentTarget) return;
        if (exiting) onExited();
        else setEntered(true);
      }}
      className={cx(
        flat ? 'relative h-full overflow-clip' : PANEL,
        'drawer-aside grid min-w-0 grid-cols-[minmax(0,1fr)] grid-rows-[minmax(0,1fr)]',
        className,
      )}
    >
      <p className="sr-only" aria-live="polite">
        {current.announce}
      </p>
      {layer}
    </section>
  );
}

function AsideContent({
  layer,
  titleId,
  headingRef,
  persistentBand,
  swapClass,
  motion,
  inert = false,
  onAnimationEnd,
}: {
  layer: AsideLayer;
  titleId: string;
  headingRef?: Ref<HTMLHeadingElement>;
  persistentBand?: ReactNode;
  swapClass?: 'swap-leave' | 'swap-enter';
  motion?: 'up' | 'down';
  inert?: boolean;
  onAnimationEnd?: (event: AnimationEvent<HTMLDivElement>) => void;
}) {
  const scroller = useScrollbar<HTMLDivElement>();
  const swapProps = {
    inert,
    'aria-hidden': inert || undefined,
    'data-motion': motion,
    onAnimationEnd,
  };
  return (
    <div
      {...(persistentBand ? {} : swapProps)}
      className={cx(
        'col-start-1 row-start-1 grid min-h-0',
        persistentBand
          ? 'drawer-aside-content grid-rows-[auto_auto_minmax(0,1fr)]'
          : cx(
              'grid-rows-[auto_minmax(0,1fr)]',
              swapClass ?? 'drawer-aside-content',
            ),
      )}
    >
      <header
        className={cx(
          layer.headless
            ? 'sr-only'
            : 'rule-below flex min-w-0 items-start gap-3 p-5',
          layer.band && 'bg-surface-inset',
        )}
      >
        {layer.leading}
        <div className="grid min-w-0 gap-0.5">
          <p className="readout text-muted">{layer.eyebrow}</p>
          <h2
            ref={inert && !persistentBand ? undefined : headingRef}
            id={inert && !persistentBand ? undefined : titleId}
            tabIndex={-1}
            className="text-title [font-weight:550] outline-none"
          >
            {layer.title}
          </h2>
          {layer.meta ? (
            <div className="text-meta text-muted">{layer.meta}</div>
          ) : null}
        </div>
      </header>
      {persistentBand}
      <div
        key={persistentBand ? layer.key : undefined}
        {...(persistentBand ? swapProps : {})}
        ref={scroller}
        className={cx(
          'swap-body overflow-y-auto overscroll-contain',
          persistentBand ? cx('row-start-3', swapClass) : undefined,
        )}
      >
        {layer.body}
      </div>
    </div>
  );
}
