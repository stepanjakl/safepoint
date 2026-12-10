'use client';

import { usePathname } from 'next/navigation';
import {
  useContext,
  useEffect,
  useEffectEvent,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { Brand } from '@/components/ui/brand';
import { useShellPageNavigation } from '@/components/app-shell/shell-page-transition';
import { useReducedMotion } from '@/components/ui/reduced-motion';
import { Button as AriaButton } from 'react-aria-components';
import { cx } from '@/lib/ui/cx';
import {
  DURATION_PANE,
  DURATION_STATE,
  EASE_OUT_EMPHASIZED,
  EASE_OUT,
} from '@/lib/ui/motion';
import { KeyHint } from '@/components/ui/key-hint';
import { Tooltip } from '@/components/ui/tooltip';
import {
  restoreProcessOrder,
  type ProcessNavigationItem,
} from '@/lib/shell/navigation';
import {
  readProcessOrder,
  saveProcessOrder,
  subscribeProcessOrder,
} from './process-order-store';
import { useProcessNames } from '@/components/app-shell/process/process-names-store';
import {
  DISCLOSURE_ICON_BUTTON,
  ICON_BUTTON,
  MENU_CHEVRON,
  MENU_CHEVRON_BOX,
  MENU_LEVEL_BUTTON,
  MENU_RAIL,
  MENU_RULE,
  MenuIcon,
} from './menu-parts';
import { ProcessList } from './process-list';
import { ProcessSearch } from './process-search';
import { SidebarAccount, type AnonymousVisitor } from './sidebar-account';
import { SidebarNotice } from './sidebar-notice';
import { useProcessReorder } from './use-process-reorder';
import { WorkspaceMenu } from './workspace-menu';
import {
  NavigationDrawerContext,
  NavigationMenuIcon,
} from './navigation-drawer';
import { WalkthroughHint } from '@/components/ui/walkthrough-hint';
import { useScreenSettled } from '@/components/ui/screen-settled';
import { useWalkthrough } from '@/components/app-shell/walkthrough';

const MENU_BACK_BOX = cx(MENU_LEVEL_BUTTON, 'shell:px-1.75');

export function ProcessMenu({
  items: scenarioItems,
  initialOrder,
  signedInAs = null,
  visitor = null,
}: {
  items: ProcessNavigationItem[];
  initialOrder: string | null;
  signedInAs?: string | null;
  visitor?: AnonymousVisitor | null;
}) {
  const drawer = useContext(NavigationDrawerContext);
  const searchOnOpen = drawer?.searchOnOpen ?? false;
  const names = useProcessNames();
  const items = scenarioItems.map((item) => ({
    ...item,
    name: names[item.id] ?? item.name,
  }));
  const current = usePathname();
  const screenSettled = useScreenSettled();
  const walkthrough = useWalkthrough();
  const hintId = useId();
  const {
    leaveTo,
    workspaceReveal,
    workspaceAttentionReady,
    finishWorkspaceFade,
  } = useShellPageNavigation();
  const saved = useSyncExternalStore(
    subscribeProcessOrder,
    readProcessOrder,
    () => initialOrder,
  );
  const savedOrder = restoreProcessOrder(
    items.map((item) => item.id),
    saved,
  );
  const [draft, setDraft] = useState<string[] | null>(null);
  const order = draft ?? savedOrder;
  const customising = draft !== null;
  const [query, setQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [previewHandles, setPreviewHandles] = useState(false);
  const search = query.trim().toLocaleLowerCase();
  const visibleOrder = customising
    ? order
    : order.filter((id) =>
        items
          .find((item) => item.id === id)
          ?.name.toLocaleLowerCase()
          .includes(search),
      );

  const reduceMotion = useReducedMotion();
  const collapse = {
    duration: reduceMotion ? 0 : DURATION_PANE,
    ease: EASE_OUT_EMPHASIZED,
  };
  const showGrip = customising || previewHandles;
  const fade = {
    duration: reduceMotion ? 0 : DURATION_STATE,
    ease: EASE_OUT,
  } as const;
  const gripTransition = showGrip
    ? { default: collapse, opacity: { ...fade, delay: collapse.duration } }
    : { default: { ...collapse, delay: fade.duration }, opacity: fade };
  const searchTransition = searchOpen
    ? { default: collapse, opacity: { ...fade, delay: collapse.duration / 2 } }
    : { default: { ...collapse, delay: fade.duration }, opacity: fade };

  const [levelChoice, setLevelChoice] = useState<{
    path: string;
    level: 'workspace' | 'processes';
  }>(() => ({
    path: current,
    level: current === '/workspace' ? 'workspace' : 'processes',
  }));
  if (levelChoice.path !== current) {
    setLevelChoice({
      path: current,
      level: current === '/workspace' ? 'workspace' : 'processes',
    });
  }
  const level =
    levelChoice.path === current
      ? levelChoice.level
      : current === '/workspace'
        ? 'workspace'
        : 'processes';
  const showHint =
    walkthrough?.step === 'open-processes' &&
    current === '/workspace' &&
    level === 'workspace' &&
    workspaceAttentionReady &&
    screenSettled;
  const [levelSettled, setLevelSettled] = useState(true);
  const [settledForLevel, setSettledForLevel] = useState(level);
  if (settledForLevel !== level) {
    setSettledForLevel(level);
    setLevelSettled(Boolean(reduceMotion));
  }
  useEffect(() => {
    if (levelSettled) return;
    const timer = window.setTimeout(
      () => setLevelSettled(true),
      DURATION_PANE * 1000 + 80,
    );
    return () => window.clearTimeout(timer);
  }, [levelSettled]);
  const setLevel = (next: typeof level) => {
    if (next === 'processes') walkthrough?.advance('open-processes');
    setLevelChoice({ path: current, level: next });
  };
  const [travelled, setTravelled] = useState(false);
  const backRef = useRef<HTMLButtonElement>(null);
  const enterRef = useRef<HTMLButtonElement>(null);
  const editRef = useRef<HTMLButtonElement>(null);
  const focusLevel = useRef(false);
  const searchRef = useRef<HTMLInputElement>(null);
  const searchButtonRef = useRef<HTMLButtonElement>(null);
  const focusSearch = useRef(false);
  useLayoutEffect(() => {
    if (!focusLevel.current) return;
    (level === 'workspace' ? enterRef : backRef).current?.focus({
      preventScroll: true,
    });
    focusLevel.current = false;
  }, [level]);
  useLayoutEffect(() => {
    if (!focusSearch.current) return;
    searchRef.current?.focus({ preventScroll: true });
    focusSearch.current = false;
  }, [level, searchOpen]);
  const showSearch = useEffectEvent(() => {
    if (level === 'processes' && searchOpen) {
      searchRef.current?.focus({ preventScroll: true });
      return;
    }
    focusSearch.current = true;
    if (level !== 'processes') {
      walkthrough?.advance('open-processes');
      setTravelled(true);
      setLevelChoice({ path: current, level: 'processes' });
    }
    setSearchOpen(true);
  });
  useEffect(() => {
    if (!searchOnOpen) return;
    const frame = requestAnimationFrame(() => showSearch());
    return () => cancelAnimationFrame(frame);
  }, [searchOnOpen]);

  useEffect(() => {
    function jumpToSearch(event: KeyboardEvent) {
      if (
        (workspaceReveal === 'waiting' || workspaceReveal === 'opening') &&
        enterRef.current?.closest('.sidebar-navigation')?.hasAttribute('inert')
      )
        return;
      if (event.key !== 'k' && event.key !== 'K') return;
      if (
        event.defaultPrevented ||
        event.altKey ||
        !(event.metaKey || event.ctrlKey)
      )
        return;
      if (customising) return;
      event.preventDefault();
      showSearch();
    }
    document.addEventListener('keydown', jumpToSearch);
    return () => document.removeEventListener('keydown', jumpToSearch);
  }, [customising, workspaceReveal]);
  const reorder = useProcessReorder({ order, customising, draft, setDraft });

  function openSearch() {
    focusSearch.current = true;
    setSearchOpen(true);
  }

  function closeSearch() {
    if (!searchOpen) setQuery('');
    setSearchOpen(false);
  }

  function navigate(next: typeof level) {
    focusLevel.current = true;
    setTravelled(true);
    setLevel(next);
    closeSearch();
    setPreviewHandles(false);
    if (next === 'workspace' && current !== '/workspace') {
      drawer?.close();
      leaveTo('/workspace');
    }
  }

  function finishCustomising() {
    reorder.cancelDrag();
    saveProcessOrder(order);
    setDraft(null);
    editRef.current?.focus();
  }

  return (
    <aside
      className="max-shell:px-2 max-shell:py-2.5 shell:px-menu-fade shell:-ml-shell-inset shell:h-full shell:min-h-0 shell:overflow-hidden relative flex min-w-0 flex-col"
      aria-label="Workspace navigation"
    >
      <WalkthroughHint
        isOpen={showHint}
        step="open-processes"
        title="Let’s see it in action"
        descriptionId={hintId}
        targetRef={enterRef}
        onDismiss={() => walkthrough?.dismiss()}
        onInteractOutside={() => walkthrough?.advance('open-processes')}
      >
        Open <strong className="text-primary font-semibold">Processes</strong>{' '}
        to see example tasks the agent can propose and you can review before
        approving.
      </WalkthroughHint>
      <div className="rail-axis" aria-hidden="true" />
      <div className="shell-header-row shell:h-shell-header max-shell:px-1 max-shell:pt-1 max-shell:pb-4 flex flex-none items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1.5">
          <Brand markCellClassName={MENU_RAIL} />
        </div>
        <div className="max-shell:gap-1.5 shell:gap-0.75 flex flex-none items-center">
          <div
            className="ease-out-emphasized shell:data-[level=workspace]:translate-x-4 max-shell:gap-1.5 shell:gap-0.75 flex flex-none items-center transition-[translate,opacity] duration-(--duration-pane) data-[level=workspace]:pointer-events-none data-[level=workspace]:opacity-0"
            data-level={level}
            inert={level !== 'processes'}
            aria-hidden={level !== 'processes'}
          >
            <span className={cx(MENU_RAIL, 'shell:contents')}>
              <Tooltip
                label={
                  customising
                    ? 'Finish arranging to search'
                    : 'Search processes'
                }
                description={
                  customising ? undefined : (
                    <KeyHint keys={['mod', 'K']} on="tooltip" />
                  )
                }
              >
                <button
                  ref={searchButtonRef}
                  type="button"
                  className={DISCLOSURE_ICON_BUTTON}
                  aria-label="Search processes"
                  aria-expanded={searchOpen}
                  aria-controls="process-search"
                  aria-keyshortcuts="Meta+K Control+K"
                  aria-disabled={customising || undefined}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => {
                    if (customising) return;
                    if (!searchOpen) {
                      openSearch();
                      return;
                    }
                    closeSearch();
                    searchButtonRef.current?.focus();
                  }}
                >
                  <MenuIcon name="search" />
                </button>
              </Tooltip>
            </span>
            <span className={MENU_RAIL}>
              <Tooltip label={customising ? 'Save order' : 'Arrange processes'}>
                <button
                  ref={editRef}
                  type="button"
                  className={cx(
                    ICON_BUTTON,
                    'sidebar-menu-toggle max-shell:aria-pressed:text-primary shell:aria-pressed:bg-commit-face shell:aria-pressed:hover:bg-commit-hover shell:aria-pressed:focus-visible:bg-commit-hover shell:aria-pressed:text-white shell:aria-pressed:hover:text-white shell:aria-pressed:focus-visible:text-white',
                  )}
                  aria-label={customising ? 'Save order' : 'Arrange processes'}
                  aria-pressed={customising}
                  onMouseEnter={() => setPreviewHandles(true)}
                  onMouseLeave={() => setPreviewHandles(false)}
                  onFocus={() => setPreviewHandles(true)}
                  onBlur={() => setPreviewHandles(false)}
                  onClick={() => {
                    if (customising) finishCustomising();
                    else {
                      closeSearch();
                      setLevel('processes');
                      setDraft(savedOrder);
                    }
                  }}
                >
                  <MenuIcon name="arrange" />
                </button>
              </Tooltip>
            </span>
          </div>
          {drawer?.narrow ? (
            <span className={MENU_RAIL}>
              <AriaButton
                slot="close"
                className={ICON_BUTTON}
                aria-label="Close menu"
                autoFocus={!searchOnOpen}
              >
                <NavigationMenuIcon closing />
              </AriaButton>
            </span>
          ) : null}
        </div>
      </div>
      <nav
        className="process-menu-fade shell:-mx-menu-fade shell:min-h-0 shell:flex-1 relative min-w-0"
        aria-label={level === 'processes' ? 'Processes' : 'Workspace'}
        data-level={level}
        data-travel={travelled ? level : undefined}
      >
        <div className="shell:h-full overflow-clip">
          <div
            className="ease-out-emphasized shell:h-full grid w-[200%] translate-x-0 grid-cols-2 items-start transition-transform duration-(--duration-pane) data-[level=processes]:-translate-x-1/2"
            data-level={level}
            onTransitionEnd={(event) => {
              if (
                event.target === event.currentTarget &&
                event.propertyName === 'transform'
              ) {
                setLevelSettled(true);
              }
            }}
          >
            <div
              className="ease-out-emphasized max-shell:px-1 shell:px-menu-fade shell:h-full shell:min-h-0 flex min-w-0 flex-col py-1 opacity-100 transition-opacity duration-(--duration-pane) aria-hidden:opacity-0"
              inert={level !== 'workspace'}
              aria-hidden={level !== 'workspace'}
            >
              <WorkspaceMenu
                count={items.length}
                enterRef={enterRef}
                onEnter={() => navigate('processes')}
                descriptionId={showHint ? hintId : undefined}
                onRevealComplete={finishWorkspaceFade}
                shine={
                  current === '/workspace' &&
                  workspaceAttentionReady &&
                  !showHint
                }
              />
            </div>
            <div
              className="ease-out-emphasized max-shell:px-1 shell:px-menu-fade shell:h-full shell:min-h-0 flex min-w-0 flex-col py-1 opacity-100 transition-opacity duration-(--duration-pane) aria-hidden:opacity-0"
              inert={level !== 'processes'}
              aria-hidden={level !== 'processes'}
            >
              <ProcessSearch
                open={searchOpen}
                query={query}
                onQueryChange={setQuery}
                transition={searchTransition}
                inputRef={searchRef}
                onClose={closeSearch}
                onDismiss={() => {
                  closeSearch();
                  searchButtonRef.current?.focus();
                }}
              />
              <div className="mt-2 grid">
                <button
                  ref={backRef}
                  type="button"
                  className={cx(
                    'process-menu-back',
                    MENU_BACK_BOX,
                    'col-start-1 row-start-1',
                  )}
                  aria-label="Back to workspace menu"
                  onClick={() => navigate('workspace')}
                >
                  <span
                    className={cx(MENU_CHEVRON_BOX, 'max-shell:w-menu-rail')}
                  >
                    <MenuIcon
                      name="left"
                      className={MENU_CHEVRON}
                      strokeWidth={2}
                    />
                  </span>
                  <span className="flex-1 text-center">Processes</span>
                  <span
                    className={cx(MENU_CHEVRON, 'max-shell:w-menu-rail')}
                    aria-hidden="true"
                  />
                </button>
                <span
                  className={cx(
                    MENU_RAIL,
                    'process-menu-add pointer-events-none col-start-1 row-start-1 self-center justify-self-end',
                  )}
                >
                  <Tooltip label="Add process">
                    <button
                      type="button"
                      className={cx(ICON_BUTTON, 'pointer-events-auto')}
                      aria-label="Add process"
                      aria-disabled="true"
                    >
                      <MenuIcon name="plus" />
                    </button>
                  </Tooltip>
                </span>
              </div>
              <ProcessList
                items={items}
                mockRunProcess={
                  customising || searchOpen
                    ? undefined
                    : items.find((item) => item.mockRun)
                }
                order={order}
                visibleOrder={visibleOrder}
                current={current}
                customising={customising}
                showGrip={showGrip}
                gripTransition={gripTransition}
                reorder={reorder}
                pickHintReady={
                  current === '/workspace' &&
                  level === 'processes' &&
                  levelSettled &&
                  screenSettled &&
                  !customising &&
                  !searchOpen
                }
              />
            </div>
          </div>
        </div>
      </nav>
      <div className="max-shell:gap-2.5 max-shell:pt-3 mt-auto grid flex-none gap-3.5 pt-2">
        <SidebarNotice />
        <div className={MENU_RULE} aria-hidden="true" />
        <SidebarAccount signedInAs={signedInAs} visitor={visitor} />
      </div>
    </aside>
  );
}
