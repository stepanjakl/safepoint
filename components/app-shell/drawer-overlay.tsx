'use client';

import {
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type ReactElement,
  type ReactNode,
} from 'react';
import {
  Button as AriaButton,
  Dialog,
  Heading,
  Modal,
  ModalOverlay,
} from 'react-aria-components';
import X from 'blode-icons-react/icons/x';
import { cx } from '@/lib/ui/cx';
import { CLOSE_BUTTON, PANEL } from './drawer-aside';

const MAIN_WIDTH =
  'w-fit min-w-[min(420px,calc(100vw_-_2_*_var(--spacing-shell-inset)))] max-w-[calc(100vw_-_2_*_var(--spacing-shell-inset))]';
export const DRAWER_ASIDE_WIDTH =
  'w-[min(35rem,calc(100vw_-_2_*_var(--spacing-shell-inset)))]';

export function DrawerOverlay({
  isOpen,
  onOpenChange,
  children,
  side = 'right',
  id,
}: {
  side?: 'left' | 'right';
  id?: string;
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  children: ReactNode;
}) {
  return (
    <ModalOverlay
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      isDismissable
      className={cx(
        'drawer-overlay p-shell-inset fixed inset-0 z-40 flex',
        side === 'left' ? 'justify-start' : 'justify-end',
      )}
    >
      <Modal className="drawer-modal flex h-full max-w-full" data-side={side}>
        <Dialog id={id} className="h-full outline-none">
          <div
            className="contents"
            onKeyDown={(event) => {
              if (event.key !== 'Escape' || event.defaultPrevented) return;
              event.preventDefault();
              event.stopPropagation();
              onOpenChange(false);
            }}
          >
            {children}
          </div>
        </Dialog>
      </Modal>
    </ModalOverlay>
  );
}

export function DrawerPanels({
  title,
  closeLabel,
  aside,
  onKeyDownCapture,
  width = 'content',
  resizable = false,
  mainWidth,
  onMainWidthChange,
  className,
  children,
}: {
  title: ReactNode;
  closeLabel: string;
  aside: ReactElement | null;
  onKeyDownCapture?: (event: KeyboardEvent) => void;
  width?: 'content' | 'fixed';
  resizable?: boolean;
  mainWidth?: number | null;
  onMainWidthChange?: (width: number, commit: boolean) => void;
  className?: string;
  children: ReactNode;
}) {
  const mainPanel = useRef<HTMLDivElement>(null);
  const handleRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{
    pointerId: number;
    startX: number;
    width: number;
    min: number;
    max: number;
  } | null>(null);
  const [isResizing, setIsResizing] = useState(false);
  const [limits, setLimits] = useState<{
    min: number;
    max: number;
    current: number;
  } | null>(null);
  const controlsId = useId();

  useLayoutEffect(() => {
    if (!resizable) return;
    const panel = mainPanel.current;
    if (!panel) return;
    const update = () => {
      if (drag.current) return;
      const style = getComputedStyle(panel);
      const min = Number.parseFloat(style.minWidth) || 0;
      const max =
        Number.parseFloat(style.maxWidth) ||
        panel.parentElement?.clientWidth ||
        min;
      const current = panel.getBoundingClientRect().width;
      setLimits((previous) =>
        previous &&
        previous.min === min &&
        previous.max === max &&
        Math.abs(previous.current - current) < 0.5
          ? previous
          : { min, max, current },
      );
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(panel);
    if (panel.parentElement) observer.observe(panel.parentElement);
    window.addEventListener('resize', update);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', update);
    };
  }, [resizable]);

  function resizeFromPointer(
    event: PointerEvent<HTMLDivElement>,
    commit: boolean,
  ) {
    const session = drag.current;
    if (!session || session.pointerId !== event.pointerId) return;
    const panel = mainPanel.current;
    if (!panel) return;
    const next = Math.max(
      session.min,
      Math.min(session.max, session.width + session.startX - event.clientX),
    );
    panel.style.setProperty('--drawer-width', `${next}px`);
    const handle = handleRef.current;
    if (handle) {
      const rounded = Math.round(next);
      handle.setAttribute('aria-valuenow', String(rounded));
      handle.setAttribute('aria-valuetext', `${rounded} pixels wide`);
    }
    if (commit) {
      drag.current = null;
      setIsResizing(false);
      setLimits((previous) =>
        previous ? { ...previous, current: next } : previous,
      );
      onMainWidthChange?.(next, true);
    }
  }

  return (
    <div
      className="gap-shell-inset flex h-full justify-end"
      onKeyDownCapture={onKeyDownCapture}
    >
      {aside}
      <div
        className={cx('drawer-resize-frame', aside ? 'max-lg:hidden' : null)}
        data-resizable={resizable || undefined}
      >
        <div
          ref={mainPanel}
          id={resizable ? controlsId : undefined}
          data-drawer-main
          data-resizing={isResizing || undefined}
          className={cx(
            PANEL,
            resizable
              ? 'drawer-resizable-panel'
              : width === 'fixed'
                ? DRAWER_ASIDE_WIDTH
                : MAIN_WIDTH,
            'flex flex-col',
            aside ? 'max-lg:hidden' : null,
            className,
          )}
          style={
            resizable && mainWidth !== null && mainWidth !== undefined
              ? { '--drawer-width': `${mainWidth}px` }
              : undefined
          }
        >
          <header className="drawer-panel-header flex shrink-0 items-center justify-between gap-4 px-5 pt-3">
            <Heading
              slot="title"
              className="text-title min-w-0 [font-weight:550]"
            >
              {title}
            </Heading>
            <AriaButton slot="close" className={CLOSE_BUTTON}>
              <X
                aria-hidden
                size={18}
                strokeWidth={2.2}
                className="size-3.5 flex-none"
              />
              <span className="sr-only">{closeLabel}</span>
            </AriaButton>
          </header>
          <div className="flex min-h-0 flex-1 flex-col">{children}</div>
        </div>
        {resizable ? (
          <div
            ref={handleRef}
            role="separator"
            tabIndex={0}
            aria-label="Resize sheet data drawer"
            aria-orientation="vertical"
            aria-controls={controlsId}
            aria-valuemin={limits?.min ?? 0}
            aria-valuemax={limits?.max}
            aria-valuenow={Math.round(mainWidth ?? limits?.current ?? 0)}
            aria-valuetext={`${Math.round(mainWidth ?? limits?.current ?? 0)} pixels wide`}
            className="drawer-resize-handle"
            data-resizing={isResizing || undefined}
            onPointerDown={(event) => {
              if (event.button !== 0 || !mainPanel.current) return;
              event.preventDefault();
              const panel = mainPanel.current;
              const style = getComputedStyle(panel);
              const min = Number.parseFloat(style.minWidth) || 0;
              const max =
                Number.parseFloat(style.maxWidth) ||
                panel.parentElement?.clientWidth ||
                Infinity;
              drag.current = {
                pointerId: event.pointerId,
                startX: event.clientX,
                width: panel.getBoundingClientRect().width,
                min,
                max,
              };
              event.currentTarget.setPointerCapture(event.pointerId);
              setIsResizing(true);
            }}
            onPointerMove={(event) => resizeFromPointer(event, false)}
            onPointerUp={(event) => resizeFromPointer(event, true)}
            onPointerCancel={(event) => {
              const session = drag.current;
              if (!session || session.pointerId !== event.pointerId) return;
              mainPanel.current?.style.setProperty(
                '--drawer-width',
                `${session.width}px`,
              );
              const handle = handleRef.current;
              if (handle) {
                const rounded = Math.round(session.width);
                handle.setAttribute('aria-valuenow', String(rounded));
                handle.setAttribute('aria-valuetext', `${rounded} pixels wide`);
              }
              onMainWidthChange?.(session.width, true);
              setLimits((previous) =>
                previous ? { ...previous, current: session.width } : previous,
              );
              drag.current = null;
              setIsResizing(false);
            }}
            onLostPointerCapture={() => {
              const session = drag.current;
              if (session) {
                mainPanel.current?.style.setProperty(
                  '--drawer-width',
                  `${session.width}px`,
                );
                const handle = handleRef.current;
                if (handle) {
                  const rounded = Math.round(session.width);
                  handle.setAttribute('aria-valuenow', String(rounded));
                  handle.setAttribute(
                    'aria-valuetext',
                    `${rounded} pixels wide`,
                  );
                }
                setLimits((previous) =>
                  previous ? { ...previous, current: session.width } : previous,
                );
                onMainWidthChange?.(session.width, true);
              }
              drag.current = null;
              setIsResizing(false);
            }}
            onKeyDown={(event) => {
              if (!mainPanel.current) return;
              const panel = mainPanel.current;
              const style = getComputedStyle(panel);
              const min = Number.parseFloat(style.minWidth) || 0;
              const max =
                Number.parseFloat(style.maxWidth) ||
                panel.parentElement?.clientWidth ||
                Infinity;
              const current = panel.getBoundingClientRect().width;
              const next =
                event.key === 'Home'
                  ? min
                  : event.key === 'End'
                    ? max
                    : event.key === 'ArrowLeft'
                      ? Math.min(max, current + 16)
                      : event.key === 'ArrowRight'
                        ? Math.max(min, current - 16)
                        : null;
              if (next === null) return;
              event.preventDefault();
              onMainWidthChange?.(next, true);
            }}
          />
        ) : null}
      </div>
    </div>
  );
}
