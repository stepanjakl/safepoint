'use client';

import { useContext, useId, useRef, useState } from 'react';
import Link from 'next/link';
import * as m from 'motion/react-m';
import type { Transition } from 'motion/react';
import BoltFilled from 'blode-icons-react/icons/bolt-filled';
import DotGrid2x3Filled from 'blode-icons-react/icons/dot-grid-2x3-filled';

import { cx } from '@/lib/ui/cx';
import { useShellPageNavigation } from '@/components/app-shell/shell-page-transition';
import { useWalkthrough } from '@/components/app-shell/walkthrough';
import {
  mockRunHref,
  requestMockRunHere,
} from '@/components/app-shell/runs/mock-run-launch';
import { EVALUATION_LABELS } from '@/lib/shell/model';
import type { ProcessNavigationItem } from '@/lib/shell/navigation';
import { Reveal } from '@/components/ui/reveal';
import { OverflowTooltip, Tooltip } from '@/components/ui/tooltip';
import { WalkthroughHint } from '@/components/ui/walkthrough-hint';
import { MENU_LEVEL_BUTTON, MENU_RAIL, MenuIcon } from './menu-parts';
import { NavigationDrawerContext } from './navigation-drawer';
import { ProcessRunsBadge } from './process-runs-badge';
import { ROW_HEIGHT, type ProcessReorder } from './use-process-reorder';
import { useScrollbar } from '@/components/ui/scrollbar';

const ROW_BADGE = cx(
  'rounded-full text-micro font-mono inline-flex h-5 flex-none items-center justify-center [font-weight:var(--sp-mono-weight-strong)] select-none',
  'control-face surface-menu-badge',
  'process-menu-row-end rail-mark w-menu-rail relative z-1 gap-1 px-0 tabular-nums',
  'text-muted data-[tone=blocked]:text-state-blocked data-[tone=decision]:text-state-decision data-[tone=caution]:text-state-caution data-[tone=verified]:text-state-verified',
);

const MENU_LABEL =
  'text-menu-link group-hover/row:text-primary group-focus-within/row:text-primary control-wash group-data-[current]/row:text-primary block min-w-0 truncate rounded-control py-2.5 pr-0 pl-2.5 text-dense font-semibold no-underline select-none';

const GRIP_BOX =
  'control-wash rounded-section grid h-8 w-6 flex-none place-items-center border-menu-edge border-transparent';

const GRIP_PREVIEW = `${GRIP_BOX} pointer-events-none`;
const GRIP_HANDLE = `${GRIP_BOX} hover:text-commit-ink-strong focus-visible:text-commit-ink-strong group-data-[dragging]/row:text-commit-ink-strong group-data-[dragging]/row:cursor-grabbing cursor-grab touch-none`;

const EVALUATION_MARK =
  'text-menu-link group-hover/row:text-primary group-focus-within/row:text-primary group-data-[current]/row:text-primary control-wash rounded-control relative z-1 grid size-7 cursor-help place-items-center';
const EVALUATION_GLYPH = 'control-wash col-start-1 row-start-1';
const EVALUATION_AT_REST =
  'group-hover/row:opacity-0 group-focus-within/row:opacity-0 group-data-[current]/row:opacity-0';
const EVALUATION_ENGAGED =
  'opacity-0 group-hover/row:opacity-100 group-focus-within/row:opacity-100 group-data-[current]/row:opacity-100';

function Grip() {
  return <DotGrid2x3Filled aria-hidden size={20} />;
}

export function ProcessList({
  items,
  mockRunProcess,
  order,
  visibleOrder,
  current,
  customising,
  showGrip,
  gripTransition,
  reorder,
  pickHintReady = false,
}: {
  items: ProcessNavigationItem[];
  mockRunProcess?: ProcessNavigationItem;
  order: string[];
  visibleOrder: string[];
  current: string;
  customising: boolean;
  showGrip: boolean;
  gripTransition: Transition;
  reorder: ProcessReorder;
  pickHintReady?: boolean;
}) {
  const drawer = useContext(NavigationDrawerContext);
  const { destinationPath, leaveTo, leaving } = useShellPageNavigation();
  const walkthrough = useWalkthrough();
  const pickHintId = useId();
  const mockRunButtonRef = useRef<HTMLButtonElement>(null);
  const firstLinkRef = useRef<HTMLAnchorElement>(null);
  const emptyAnchorRef = useRef<HTMLElement>(null);
  const {
    drag,
    scrollRef,
    registerHandle,
    startDrag,
    dragMove,
    finishDrag,
    escapeDrag,
    moveFromKeyboard,
  } = reorder;
  const scroller = useScrollbar(scrollRef);
  const [rowAnchors] = useState(
    () => new Map<string, { current: HTMLLIElement | null }>(),
  );
  const rowAnchor = (id: string) => {
    let anchor = rowAnchors.get(id);
    if (!anchor) {
      anchor = { current: null };
      rowAnchors.set(id, anchor);
    }
    return anchor;
  };

  const firstId =
    visibleOrder.find(
      (id) => items.find((entry) => entry.id === id)?.evaluation === 'model',
    ) ?? visibleOrder[0];
  const firstAnchor = firstId ? rowAnchor(firstId) : emptyAnchorRef;
  const targetMockRun = Boolean(mockRunProcess) && !walkthrough?.legacy;
  const showPickHint =
    walkthrough?.step === 'pick-process' &&
    pickHintReady &&
    (targetMockRun || firstId !== undefined) &&
    !drag;

  return (
    <>
      {customising ? (
        <span id="process-reorder-instructions" className="sr-only">
          Use Up and Down arrow keys, Home or End to reorder.
        </span>
      ) : null}
      <div className="process-list-fade shell:min-h-0 shell:flex-1 relative flex flex-col">
        <div
          ref={scroller}
          className="shell:min-h-0 shell:flex-1 shell:overflow-y-auto shell:overscroll-contain shell:py-menu-fade shell:-mx-menu-drag-edge shell:px-menu-drag-edge"
        >
          <ol
            className="relative"
            aria-label={
              customising ? 'Customise process order' : 'Available processes'
            }
            style={{
              height: visibleOrder.length * ROW_HEIGHT,
              '--row-pitch': `${ROW_HEIGHT}px`,
            }}
          >
            {drag ? (
              <li
                aria-hidden="true"
                className="process-drop-slot"
                style={{
                  transform: `translateY(${order.indexOf(drag.id) * ROW_HEIGHT}px)`,
                }}
              />
            ) : null}
            {(drag?.original ?? visibleOrder).map((id) => {
              const index = visibleOrder.indexOf(id);
              const item = items.find((entry) => entry.id === id);
              if (!item) return null;
              const dragging = drag?.id === id;
              const position = dragging
                ? drag.index * ROW_HEIGHT + drag.offset
                : index * ROW_HEIGHT;
              return (
                <li
                  key={id}
                  ref={(element) => {
                    rowAnchor(id).current = element;
                  }}
                  className="process-menu-row group/row"
                  data-current={destinationPath === item.href || undefined}
                  data-editing={customising || undefined}
                  data-dragging={dragging || undefined}
                  style={{ transform: `translateY(${position}px)` }}
                >
                  <span className={cx(MENU_RAIL, 'process-menu-row-start')}>
                    <m.span
                      className={cx(
                        'col-start-1 row-start-1 grid place-items-center',
                        showGrip && 'pointer-events-none',
                      )}
                      initial={false}
                      animate={{ opacity: showGrip ? 0 : 1 }}
                      transition={gripTransition}
                    >
                      <Tooltip
                        label={EVALUATION_LABELS[item.evaluation]}
                        isDisabled={showGrip}
                      >
                        <span
                          tabIndex={customising ? -1 : 0}
                          role="img"
                          aria-label={`${item.name}: ${EVALUATION_LABELS[item.evaluation]}`}
                          aria-hidden={customising || undefined}
                          className={EVALUATION_MARK}
                        >
                          <MenuIcon
                            name={item.evaluation}
                            className={cx(EVALUATION_GLYPH, EVALUATION_AT_REST)}
                          />
                          <MenuIcon
                            name={`${item.evaluation}Filled`}
                            className={cx(EVALUATION_GLYPH, EVALUATION_ENGAGED)}
                          />
                        </span>
                      </Tooltip>
                    </m.span>
                    <m.div
                      data-grip
                      className={cx(
                        'col-start-1 row-start-1 grid place-items-center transition-colors duration-(--duration-state) ease-out',
                        customising ? 'text-commit-ink' : 'text-muted',
                        !showGrip && 'pointer-events-none',
                      )}
                      initial={false}
                      animate={{ opacity: showGrip ? 1 : 0 }}
                      transition={gripTransition}
                    >
                      {customising ? (
                        <button
                          ref={(element) => registerHandle(id, element)}
                          type="button"
                          className={GRIP_HANDLE}
                          aria-label={`Reorder ${item.name}`}
                          aria-describedby="process-reorder-instructions"
                          onPointerDown={(event) => startDrag(event, id)}
                          onPointerMove={dragMove}
                          onPointerUp={() => finishDrag(false)}
                          onPointerCancel={() => finishDrag(true)}
                          onLostPointerCapture={() => finishDrag(true)}
                          onKeyDown={(event) => {
                            if (event.key === 'Escape' && escapeDrag()) {
                              event.preventDefault();
                            }
                            if (
                              event.key === 'ArrowUp' ||
                              event.key === 'ArrowDown' ||
                              event.key === 'Home' ||
                              event.key === 'End'
                            ) {
                              event.preventDefault();
                              moveFromKeyboard(
                                id,
                                event.key === 'Home'
                                  ? 0
                                  : event.key === 'End'
                                    ? order.length - 1
                                    : index +
                                      (event.key === 'ArrowUp' ? -1 : 1),
                              );
                            }
                          }}
                        >
                          <Grip />
                        </button>
                      ) : (
                        <span className={GRIP_PREVIEW} aria-hidden="true">
                          <Grip />
                        </span>
                      )}
                    </m.div>
                  </span>
                  {customising ? (
                    <OverflowTooltip label={item.name}>
                      <span
                        className={cx(MENU_LABEL, 'flex-1')}
                        tabIndex={0}
                        role="img"
                        aria-label={item.name}
                      >
                        {item.name}
                      </span>
                    </OverflowTooltip>
                  ) : (
                    <OverflowTooltip label={item.name}>
                      <Link
                        ref={id === firstId ? firstLinkRef : undefined}
                        className={cx(MENU_LABEL, 'process-menu-link')}
                        href={item.href}
                        aria-describedby={
                          showPickHint && !targetMockRun && id === firstId
                            ? pickHintId
                            : undefined
                        }
                        onClick={(event) => {
                          if (
                            (current === item.href && !drawer?.open) ||
                            event.defaultPrevented ||
                            event.button !== 0 ||
                            event.metaKey ||
                            event.ctrlKey ||
                            event.shiftKey ||
                            event.altKey
                          )
                            return;
                          event.preventDefault();
                          drawer?.close();
                          if (current === item.href) return;
                          walkthrough?.advance('pick-process');
                          leaveTo(item.href);
                        }}
                        aria-current={
                          current === item.href ? 'page' : undefined
                        }
                      >
                        {item.name}
                      </Link>
                    </OverflowTooltip>
                  )}
                  <ProcessRunsBadge
                    processId={id}
                    name={item.name}
                    className={ROW_BADGE}
                  />
                </li>
              );
            })}
          </ol>
          <div role="status">
            {visibleOrder.length === 0 ? (
              <p className="text-muted text-meta px-2.5 py-3">
                No matching processes.
              </p>
            ) : null}
          </div>
          <div inert={!mockRunProcess}>
            <Reveal show={Boolean(mockRunProcess)} gap="pt-2">
              {mockRunProcess ? (
                <button
                  type="button"
                  className={cx(
                    MENU_LEVEL_BUTTON,
                    'process-mock-button relative isolate',
                  )}
                  ref={mockRunButtonRef}
                  aria-describedby={
                    showPickHint && targetMockRun ? pickHintId : undefined
                  }
                  onClick={() => {
                    if (leaving) return;
                    drawer?.close();
                    walkthrough?.advance('pick-process');
                    if (destinationPath === mockRunProcess.href)
                      requestMockRunHere(mockRunProcess.id);
                    else leaveTo(mockRunHref(mockRunProcess.href));
                  }}
                >
                  <span
                    aria-hidden="true"
                    className="control-face surface-process-mock rounded-control pointer-events-none absolute inset-0 -z-10"
                  />
                  <span className={MENU_RAIL}>
                    <BoltFilled aria-hidden size={16} />
                  </span>
                  <span className="min-w-0 flex-1 truncate text-center">
                    Try a mock run
                  </span>
                  <span className="w-menu-rail flex-none" aria-hidden="true" />
                </button>
              ) : null}
            </Reveal>
          </div>
        </div>
      </div>
      <WalkthroughHint
        isOpen={showPickHint}
        step="pick-process"
        title={targetMockRun ? 'Try a mock run' : 'Choose a process'}
        descriptionId={pickHintId}
        targetRef={targetMockRun ? mockRunButtonRef : firstAnchor}
        focusRef={targetMockRun ? mockRunButtonRef : firstLinkRef}
        onDismiss={() => walkthrough?.dismiss()}
        onInteractOutside={() => walkthrough?.advance('pick-process')}
      >
        {targetMockRun
          ? 'Start a guided mock run to see what the agent proposes and review its suggestions.'
          : 'Open a process to inspect its runs and see what the agent proposes.'}
      </WalkthroughHint>
    </>
  );
}
