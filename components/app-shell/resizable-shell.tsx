'use client';

import {
  useCallback,
  useEffect,
  useEffectEvent,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { flushSync } from 'react-dom';
import { Dialog, Modal, ModalOverlay } from 'react-aria-components';
import {
  parseSidebarPreferences,
  readSidebarPreferences,
  saveSidebarPreferences,
  serverSidebarPreferences,
  subscribeSidebarPreferences,
} from './sidebar-preferences';
import {
  AssistantContext,
  type Consultation,
  parseAssistantPreferences,
  readAssistantPreferences,
  saveAssistantPreferences,
  serverAssistantPreferences,
  subscribeAssistantPreferences,
} from '@/components/app-shell/assistant/assistant-state';
import { AssistantPanel } from '@/components/app-shell/assistant/assistant-panel';
import { SidebarResizeHandle, SidebarSizeProbes } from './sidebar-resize';
import { PANEL } from './drawer-aside';
import { usePathname } from 'next/navigation';
import { useShellPageNavigation } from './shell-page-transition';
import { useProcessNames } from './process/process-names-store';
import { useResizableSidebar } from './use-resizable-sidebar';
import {
  NavigationDrawer,
  NavigationDrawerContext,
} from './sidebar/navigation-drawer';

const WIDE_SHELL = '(width >= 56.25rem)';
const wideShell = () => window.matchMedia(WIDE_SHELL).matches;
const serverWideShell = () => true;
const revealAssistant = () =>
  saveAssistantPreferences({
    ...parseAssistantPreferences(readAssistantPreferences()),
    collapsed: false,
  });

export function ResizableShell({
  navigation,
  processes = [],
  children,
}: {
  navigation: ReactNode;
  processes?: { id: string; href: string; name: string }[];
  children: ReactNode;
}) {
  const drawerId = useId();
  const menuOpener = useRef<HTMLButtonElement>(null);
  const registerOpener = useCallback((button: HTMLButtonElement | null) => {
    menuOpener.current = button;
  }, []);
  const [menu, setMenu] = useState<'closed' | 'open' | 'search'>('closed');
  const wide = useSyncExternalStore(
    (notify) => {
      const query = window.matchMedia(WIDE_SHELL);
      const change = () => {
        if (query.matches) setMenu('closed');
        notify();
      };
      query.addEventListener('change', change);
      return () => query.removeEventListener('change', change);
    },
    wideShell,
    serverWideShell,
  );
  const menuOpen = !wide && menu !== 'closed';
  const path = usePathname();
  const names = useProcessNames();
  const shown = processes.find(
    (item) => path === item.href || path.startsWith(`${item.href}/`),
  );
  const contextProcesses = processes.map((item) => ({
    id: item.id,
    name: names[item.id] ?? item.name,
  }));
  const { workspaceReveal, finishWorkspaceReveal, finishWorkspaceFade } =
    useShellPageNavigation();
  const snapshot = useSyncExternalStore(
    subscribeSidebarPreferences,
    readSidebarPreferences,
    serverSidebarPreferences,
  );
  const assistantSnapshot = useSyncExternalStore(
    subscribeAssistantPreferences,
    readAssistantPreferences,
    serverAssistantPreferences,
  );
  const preferences = parseSidebarPreferences(snapshot);
  const assistantPreferences = parseAssistantPreferences(assistantSnapshot);
  const left = useResizableSidebar({
    side: 'left',
    label: 'Workspace navigation',
    preferences,
    onChange: saveSidebarPreferences,
  });
  const right = useResizableSidebar({
    side: 'right',
    label: 'Assistant width',
    preferences: assistantPreferences,
    onChange: saveAssistantPreferences,
  });
  const { navigationRef: leftContentRef, handle: leftHandleRef } = left;
  const workspaceRevealActive =
    workspaceReveal === 'waiting' ||
    workspaceReveal === 'opening' ||
    workspaceReveal === 'fading';
  const workspaceRevealLocked = workspaceRevealActive && left.bounds !== null;
  const {
    navigationRef: rightContentRef,
    handle: rightHandleRef,
    cancelDrag: cancelAssistantDrag,
  } = right;
  const [draft, setDraft] = useState('');
  const [consultation, setConsultation] = useState<Consultation | null>(null);
  const asked = useRef(0);
  const [docked, setDocked] = useState(false);
  const [viewport, setViewport] = useState<{
    height: number;
    top: number;
  } | null>(null);
  const modeProbe = useRef<HTMLDivElement>(null);
  const composer = useRef<HTMLTextAreaElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(false);
  const restoreFocus = useRef(false);
  const open = !right.collapsed;
  useEffect(() => {
    if (workspaceReveal !== 'opening') return;
    if (left.reduceMotion || left.collapsed || !left.bounds) {
      finishWorkspaceReveal();
      return;
    }
    const fallback = window.setTimeout(finishWorkspaceReveal, 1200);
    return () => window.clearTimeout(fallback);
  }, [
    workspaceReveal,
    left.reduceMotion,
    left.collapsed,
    left.bounds,
    finishWorkspaceReveal,
  ]);
  useEffect(() => {
    if (workspaceReveal !== 'fading') return;
    if (left.reduceMotion) {
      finishWorkspaceFade();
      return;
    }
    const completion = window.setTimeout(finishWorkspaceFade, 3000);
    return () => window.clearTimeout(completion);
  }, [workspaceReveal, left.reduceMotion, finishWorkspaceFade]);
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!open || docked || !viewport) return;
    const measure = () =>
      setViewport({ height: viewport.height, top: viewport.offsetTop });
    measure();
    viewport.addEventListener('resize', measure);
    viewport.addEventListener('scroll', measure);
    return () => {
      viewport.removeEventListener('resize', measure);
      viewport.removeEventListener('scroll', measure);
    };
  }, [open, docked]);

  useLayoutEffect(() => {
    const probe = modeProbe.current;
    if (!probe) return;
    const measure = () => {
      cancelAssistantDrag();
      setDocked(probe.getBoundingClientRect().width > 0);
    };
    const observer = new ResizeObserver(measure);
    observer.observe(probe);
    measure();
    return () => observer.disconnect();
  }, [cancelAssistantDrag]);

  useLayoutEffect(() => {
    if (
      left.collapsed &&
      leftContentRef.current?.contains(document.activeElement)
    )
      leftHandleRef.current?.focus();
  }, [left.collapsed, leftContentRef, leftHandleRef]);

  useEffect(() => {
    if (wide && (!left.collapsed || workspaceRevealLocked)) return;
    const revealForSearch = (event: globalThis.KeyboardEvent) => {
      if (
        event.key.toLowerCase() !== 'k' ||
        event.altKey ||
        event.defaultPrevented ||
        !(event.metaKey || event.ctrlKey)
      )
        return;
      if (!wide) {
        if (
          !menuOpen &&
          !open &&
          !menuOpener.current?.closest('[aria-hidden="true"]')
        ) {
          event.preventDefault();
          menuOpener.current?.focus({ preventScroll: true });
          setMenu('search');
        }
        return;
      }
      flushSync(() =>
        saveSidebarPreferences({
          ...parseSidebarPreferences(readSidebarPreferences()),
          collapsed: false,
        }),
      );
    };
    document.addEventListener('keydown', revealForSearch, true);
    return () => document.removeEventListener('keydown', revealForSearch, true);
  }, [left.collapsed, workspaceRevealLocked, wide, menuOpen, open]);

  useLayoutEffect(() => {
    if (open && !wasOpen.current)
      composer.current?.focus({ preventScroll: true });
    if (
      !open &&
      wasOpen.current &&
      (rightContentRef.current?.contains(document.activeElement) ||
        rightHandleRef.current === document.activeElement ||
        document.activeElement === document.body)
    )
      restoreFocus.current = true;
    wasOpen.current = open;
  }, [open, rightContentRef, rightHandleRef]);

  useEffect(() => {
    if (open || !restoreFocus.current) return;
    restoreFocus.current = false;
    const frame = requestAnimationFrame(() =>
      opener.current?.focus({ preventScroll: true }),
    );
    return () => cancelAnimationFrame(frame);
  }, [open]);

  const close = useCallback(() => {
    restoreFocus.current = true;
    cancelAssistantDrag();
    saveAssistantPreferences({
      ...parseAssistantPreferences(readAssistantPreferences()),
      collapsed: true,
    });
  }, [cancelAssistantDrag]);
  const onShortcut = useEffectEvent(() => {
    if (!open) revealAssistant();
    else if (rightContentRef.current?.contains(document.activeElement)) close();
    else composer.current?.focus({ preventScroll: true });
  });
  useEffect(() => {
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (
        menuOpen ||
        event.key.toLowerCase() !== 'i' ||
        event.altKey ||
        event.shiftKey ||
        !(event.metaKey || event.ctrlKey) ||
        event.defaultPrevented
      )
        return;
      event.preventDefault();
      onShortcut();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [menuOpen]);
  const assistantContext = useMemo(
    () => ({
      id: right.navigationId,
      open,
      close,
      opener,
      toggle: () => {
        if (open) close();
        else revealAssistant();
      },
      ask: (prompt: string) => {
        setDraft(prompt);
        if (open) composer.current?.focus({ preventScroll: true });
        else revealAssistant();
      },
      consult: (question: string, load: () => Promise<ReactNode>) => {
        const turn = (asked.current += 1);
        setConsultation({ question, state: 'asking' });
        if (!open) revealAssistant();
        load().then(
          (answer) => {
            if (turn === asked.current)
              setConsultation({ question, state: 'answered', answer });
          },
          (error: unknown) => {
            if (turn === asked.current)
              setConsultation({
                question,
                state: 'failed',
                message:
                  error instanceof Error
                    ? error.message
                    : 'No answer came back.',
              });
          },
        );
      },
    }),
    [right.navigationId, open, close],
  );
  const drawer = useMemo(
    () => ({
      id: drawerId,
      narrow: !wide,
      registerOpener,
      open: menuOpen,
      searchOnOpen: menu === 'search',
      show: () => setMenu('open'),
      close: () => setMenu('closed'),
    }),
    [drawerId, wide, registerOpener, menuOpen, menu],
  );
  const sidebarWidth = left.bounds ? `${left.width}px` : undefined;
  const navigationStyle = {
    '--sidebar-width': sidebarWidth,
    '--sidebar-drag-opacity': left.dragOpacity,
  } as CSSProperties;
  const panelStyle = {
    '--assistant-width': right.bounds ? `${right.width}px` : undefined,
    '--assistant-opacity': right.dragOpacity,
  } as CSSProperties;
  const style: CSSProperties &
    Record<`--${string}`, string | number | undefined> = {
    '--sidebar-width': left.bounds ? `${left.restingWidth}px` : undefined,
    '--sidebar-drag-track':
      left.preview === null ? undefined : `${left.preview}px`,
    '--assistant-track':
      right.preview !== null
        ? `${right.preview}px`
        : open
          ? `${right.width}px`
          : '0px',
    '--assistant-viewport-height': viewport
      ? `${viewport.height}px`
      : undefined,
    '--assistant-viewport-top': viewport ? `${viewport.top}px` : undefined,
  };
  const panel = (
    <div
      ref={rightContentRef}
      className="assistant-content h-full min-h-0"
      style={panelStyle}
      inert={!open || right.preview !== null}
      aria-hidden={!open || right.preview !== null || undefined}
    >
      <AssistantPanel
        docked={docked}
        processes={contextProcesses}
        onScreen={shown?.id ?? null}
        consultation={consultation}
        draft={draft}
        onDraftChange={setDraft}
        composer={composer}
      />
    </div>
  );
  const onPanelKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape' && !event.defaultPrevented) {
      if (right.preview !== null) right.cancelDrag();
      else if (!right.optionsOpen) close();
      event.stopPropagation();
    }
  };

  return (
    <NavigationDrawerContext value={drawer}>
      <AssistantContext value={assistantContext}>
        <div
          className="resizable-shell bg-canvas p-shell-inset max-shell:gap-3.5 shell:h-dvh shell:overflow-hidden relative grid"
          style={style}
          data-collapsed={left.collapsed || undefined}
          data-resizing={left.preview !== null || undefined}
          data-dragging={left.isDragging || right.isDragging || undefined}
          data-assistant-resizing={right.preview !== null || undefined}
          data-workspace-reveal={
            workspaceRevealActive ? workspaceReveal : undefined
          }
          onTransitionEnd={(event) => {
            if (
              workspaceReveal === 'opening' &&
              event.target === event.currentTarget &&
              event.propertyName === 'grid-template-columns'
            )
              finishWorkspaceReveal();
          }}
        >
          <div className="shell-axis" aria-hidden="true" />
          <div
            ref={modeProbe}
            className="assistant-mode-probe pointer-events-none invisible absolute h-0"
            aria-hidden="true"
          />
          <SidebarSizeProbes controller={left} />
          <SidebarSizeProbes controller={right} />
          {wide ? (
            <div className="sidebar-column max-shell:hidden shell:min-h-0 min-w-0">
              <div
                id={left.navigationId}
                ref={leftContentRef}
                className="sidebar-navigation shell:h-full"
                style={navigationStyle}
                inert={
                  left.collapsed ||
                  workspaceRevealLocked ||
                  left.preview !== null
                }
                aria-hidden={
                  left.collapsed ||
                  workspaceRevealLocked ||
                  left.preview !== null ||
                  undefined
                }
              >
                {navigation}
              </div>
            </div>
          ) : null}
          <div className="shell:min-h-0 relative min-w-0">
            <SidebarResizeHandle
              controller={left}
              disabled={workspaceRevealLocked}
            />
            <div className="shell:h-full @container/sheet min-w-0">
              {children}
            </div>
          </div>
          {docked ? (
            <aside
              id={right.navigationId}
              aria-label="Assistant"
              className="assistant-dock relative min-h-0 min-w-0"
              data-open={open || undefined}
              onKeyDown={onPanelKeyDown}
            >
              {open ? <SidebarResizeHandle controller={right} /> : null}
              {panel}
            </aside>
          ) : null}
        </div>
        {!wide ? <NavigationDrawer>{navigation}</NavigationDrawer> : null}
        {!docked ? (
          <ModalOverlay
            isOpen={open}
            onOpenChange={(value) => {
              if (!value) close();
            }}
            isDismissable
            isKeyboardDismissDisabled={
              right.preview !== null || right.optionsOpen
            }
            className="assistant-overlay drawer-overlay p-shell-inset fixed inset-0 z-50 flex justify-end"
            style={style}
            data-resizing={right.preview !== null || undefined}
            data-dragging={right.isDragging || undefined}
          >
            <Modal
              className="assistant-modal relative h-full min-h-0"
              style={
                {
                  '--assistant-track': style['--assistant-track'],
                } as CSSProperties
              }
            >
              <Dialog
                id={right.navigationId}
                aria-label="Assistant"
                className="h-full outline-none"
              >
                <div className="h-full" onKeyDown={onPanelKeyDown}>
                  <SidebarResizeHandle controller={right} />
                  <div className={`${PANEL} ground-floating`}>{panel}</div>
                </div>
              </Dialog>
            </Modal>
          </ModalOverlay>
        ) : null}
      </AssistantContext>
    </NavigationDrawerContext>
  );
}
