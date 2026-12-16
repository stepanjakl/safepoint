'use client';

import * as m from 'motion/react-m';
import { lazyComponent } from '@/components/ui/lazy-component';
import {
  Activity,
  createContext,
  useCallback,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { cx } from '@/lib/ui/cx';
import { LAST_PROCESS_KEY } from '@/lib/shell/navigation';
import type { ProcessSummary } from '@/lib/shell/model';
import type { SystemLink } from '@/lib/shell/system-links';
import { useInstructions } from '@/components/app-shell/instructions/instructions-store';
import { writePreferenceCookie } from '@/components/app-shell/stored-record';
import { ProcessHeader } from './process-header';
import { ProcessContentTransition } from './process-content-transition';
import type { AsideView } from '@/components/app-shell/drawer-aside';
import { useProcessTab, type ProcessTab } from './process-tab-store';
import { RunsList } from '@/components/app-shell/runs/runs-list';
import {
  NEW_MOCK_RUN,
  subscribeMockRunLaunch,
} from '@/components/app-shell/runs/mock-run-launch';
import { useWalkthrough } from '@/components/app-shell/walkthrough';
import {
  RunSelectionProvider,
  useRunSelectionState,
} from '@/components/app-shell/runs/run-selection';
import type { KeptRun } from '@/components/app-shell/runs/kept-runs';
import { RunView } from '@/components/app-shell/runs/run-view';
import { StartRunButton } from '@/components/app-shell/runs/start-run-button';
import { SECTION } from './panel-parts';
import { ScheduleControl } from './schedule-control';
import { SectionRow } from '@/components/app-shell/runs/section-row';
import { useShellPageNavigation } from '@/components/app-shell/shell-page-transition';
import {
  ScreenArrival,
  SettledLayer,
  useScreenArriving,
  useScreenSettled,
} from '@/components/ui/screen-settled';
import { TAB_PACE, useSwap } from '@/components/ui/swap';
import { watchScrollBox } from '@/components/ui/edge-scroll';
import { motionTime } from '@/lib/ui/motion-time';
import { useScrollbar } from '@/components/ui/scrollbar';

const ProcessPanels = lazyComponent(() =>
  import('./process-panels').then((module) => module.ProcessPanels),
);
export const preloadProcessPanels = ProcessPanels.preload;

const TAB_MOTION = (): 'fade' => 'fade';

export type ProcessPolicy = {
  label: string;
  version: string;
  content: ReactNode;
};

export const ProcessSheetActions = createContext<{
  showInput: (id: string) => void;
  showVersion: (version: string) => void;
  hasChanges: (version: string) => boolean;
  showInstructions: () => void;
  showRules?: () => void;
  showRuleRevision?: (revision: RuleRevisionTarget) => void;
  currentVersion: string;
} | null>(null);

type RuleRevisionTarget = { text: string; id: string };

export const ProcessRuleNavigation = createContext<{
  revision: RuleRevisionTarget | null;
  clearRevision: () => void;
} | null>(null);

export const ProcessInputNavigation = createContext<{
  initialInputId: string | null;
  returnToRun: () => void;
} | null>(null);

export function ProcessSheet({
  process,
  inputs = [],
  run,
  initialRunId = null,
  initialRuns,
  policy,
  liveThread,
  rulesPanel,
  inputsPanel,
  outputsPanel,
  savedTabs = null,
}: {
  process: ProcessSummary;
  inputs?: SystemLink[];
  rulesPanel?: ReactNode;
  inputsPanel?: ReactNode;
  outputsPanel?: ReactNode;
  run: ReactNode;
  policy?: ProcessPolicy;
  liveThread?: ReactNode;
  initialRunId?: string | null;
  initialRuns?: KeptRun[];
  savedTabs?: string | null;
}) {
  const { navigated } = useShellPageNavigation();
  const [stored, setTab, resetTab] = useProcessTab(process.id, savedTabs);
  const [landedOnRuns, setLandedOnRuns] = useState(navigated);
  useEffect(() => {
    if (landedOnRuns) resetTab();
  }, [landedOnRuns, resetTab]);
  const resolved =
    stored === 'rules' && rulesPanel === undefined ? 'runs' : stored;
  const tab = landedOnRuns ? 'runs' : resolved;
  useEffect(() => {
    writePreferenceCookie(LAST_PROCESS_KEY, process.id);
  }, [process.id]);
  const [revision, setRevision] = useState<RuleRevisionTarget | null>(null);
  const [openView, setOpenView] = useState<AsideView | null>(null);
  const [request, setRequest] = useState(0);
  const [chosen, setChosen] = useState(false);
  const ask = (view: AsideView, next: ProcessTab) => {
    setRevision(null);
    setChosen(true);
    setLandedOnRuns(false);
    setOpenView(view);
    setRequest((count) => count + 1);
    setTab(next);
  };
  const chooseTab = (next: ProcessTab) => {
    setRevision(null);
    setChosen(true);
    setLandedOnRuns(false);
    setOpenView(null);
    setTab(next);
  };
  const showVersion = (version: string) =>
    ask({ kind: 'version', version, face: 'changes' }, 'instructions');
  const { shown, incoming, layer, entering } = useSwap(
    tab,
    TAB_MOTION,
    chosen,
    TAB_PACE,
  );
  const { current, versions } = useInstructions(
    process.id,
    process.instructions,
  );
  const { version } = current;
  const actions = {
    showInput: (id: string) => ask({ kind: 'input', id }, 'inputs'),
    showVersion,
    hasChanges: (version: string) =>
      versions.findIndex((entry) => entry.version === version) > 0,
    showInstructions: () => chooseTab('instructions'),
    showRules: rulesPanel === undefined ? undefined : () => chooseTab('rules'),
    showRuleRevision:
      rulesPanel === undefined
        ? undefined
        : (target: RuleRevisionTarget) => {
            chooseTab('rules');
            setRevision(target);
          },
    currentVersion: version,
  };
  const scrollRuns = useScrollbar(useVerticalScrollFade<HTMLElement>());
  const hasLiveThread = liveThread !== undefined;
  const asksForMockRun = initialRunId === NEW_MOCK_RUN;
  const selection = useRunSelectionState({
    process,
    initialRunId: asksForMockRun ? null : initialRunId,
    initialRuns,
    liveThread: hasLiveThread,
  });
  const walkthrough = useWalkthrough();
  const launchMockRun = useEffectEvent(() => {
    if (selection.startMock?.('', { guided: true })) {
      chooseTab('runs');
      walkthrough?.advance('start-run');
    }
  });
  const launchedOnArrival = useRef(false);
  useEffect(() => {
    if (!asksForMockRun || launchedOnArrival.current) return;
    launchedOnArrival.current = true;
    launchMockRun();
  }, [asksForMockRun]);
  useEffect(() => {
    if (!hasLiveThread) return;
    return subscribeMockRunLaunch(process.id, launchMockRun);
  }, [process.id, hasLiveThread]);

  const [landed, setLanded] = useState<ProcessTab | null>(null);
  if (incoming && landed !== null) setLanded(null);
  const [visited, setVisited] = useState<ProcessTab[]>([shown]);
  if (!visited.includes(shown)) setVisited([...visited, shown]);
  const layers =
    incoming && !visited.includes(incoming) ? [...visited, incoming] : visited;

  const section = (key: ProcessTab) =>
    key === 'runs' ? (
      <div className="shell:@max-sheet-wide/sheet:grid-rows-[auto_minmax(0,1fr)] shell:min-h-0 @sheet-wide/sheet:grid-cols-[var(--spacing-sheet-rail)_minmax(0,1fr)] rounded-b-shell-inner clip-past-pane-highlight process-runs grid grid-cols-[minmax(0,1fr)]">
        <aside
          ref={scrollRuns}
          aria-labelledby="runs-heading"
          className="process-runs-list sheet-strip sheet-bleed @sheet-wide/sheet:sheet-bleed-bottom @max-sheet-wide/sheet:sheet-bleed-end shell:min-h-0 shell:min-w-0 shell:overflow-y-auto shell:overscroll-contain relative"
        >
          <SectionRow id="runs-heading" title="Runs">
            <StartRunButton />
            <ScheduleControl
              processId={process.id}
              schedule={process.schedule}
            />
          </SectionRow>
          <RunsList
            process={process}
            onShowVersion={showVersion}
            onShowRules={actions.showRules}
          />
        </aside>
        <RunsDetail>
          <ProcessSheetActions value={actions}>
            <RunView process={process} recorded={run} liveThread={liveThread} />
          </ProcessSheetActions>
        </RunsDetail>
      </div>
    ) : key === 'rules' ? (
      <SinglePanel {...SECTION.rules} width="wide">
        <ProcessRuleNavigation
          value={{ revision, clearRevision: () => setRevision(null) }}
        >
          {rulesPanel}
        </ProcessRuleNavigation>
      </SinglePanel>
    ) : key === 'instructions' && policy ? (
      <PolicyPanel policy={policy} />
    ) : key === 'inputs' && inputsPanel ? (
      <ProcessInputNavigation
        key={request}
        value={{
          initialInputId: openView?.kind === 'input' ? openView.id : null,
          returnToRun: () => chooseTab('runs'),
        }}
      >
        {inputsPanel}
      </ProcessInputNavigation>
    ) : key === 'outputs' && outputsPanel ? (
      <SinglePanel {...SECTION.outputs} width="full">
        {outputsPanel}
      </SinglePanel>
    ) : (
      <ProcessPanels
        key={request}
        process={process}
        tab={key}
        openView={openView}
      />
    );

  return (
    <RunSelectionProvider value={selection}>
      <div className="shell:h-full grid grid-rows-[auto_minmax(0,1fr)]">
        <ProcessHeader
          process={process}
          version={policy?.version ?? version}
          instructionsLabel={policy?.label}
          hasRules={rulesPanel !== undefined}
          inputs={inputs}
          outputs={process.outputs}
          tab={tab}
          onTabChange={chooseTab}
        />
        <ProcessContentTransition
          className="process-sheet-frame shell:grid shell:min-h-0 shell:grid-rows-[minmax(0,1fr)] rounded-b-shell-inner shell:rounded-tr-shell-inner clip-past-pane-highlight grid-cols-[minmax(0,1fr)]"
          finishesLeaving
        >
          <ScreenArrival>
            {layers.map((key) => {
              const visible = key === shown;
              return (
                <Activity key={key} mode={visible ? 'visible' : 'hidden'}>
                  <m.div
                    {...(visible
                      ? layer
                      : {
                          initial: false,
                          animate: { opacity: 0 },
                          transition: { duration: 0 },
                        })}
                    onAnimationComplete={(definition) => {
                      if (!visible) return;
                      layer.onAnimationComplete(definition);
                      if (
                        typeof definition === 'object' &&
                        definition !== null &&
                        'opacity' in definition &&
                        definition.opacity === 1
                      )
                        setLanded(key);
                    }}
                    className="process-sheet-swap shell:grid shell:min-h-0 shell:grid-rows-[minmax(0,1fr)] relative z-1 grid-cols-[minmax(0,1fr)]"
                    data-swap-entering={(visible && entering) || undefined}
                  >
                    <SettledLayer
                      settled={visible && (!entering || landed === key)}
                    >
                      <Forming>{section(key)}</Forming>
                    </SettledLayer>
                  </m.div>
                </Activity>
              );
            })}
          </ScreenArrival>
        </ProcessContentTransition>
      </div>
    </RunSelectionProvider>
  );
}

function PolicyPanel({ policy }: { policy: ProcessPolicy }) {
  return (
    <SinglePanel id="policy-heading" title={policy.label}>
      {policy.content}
    </SinglePanel>
  );
}

const FORM_WINDOW_MS = 1000;

function Forming({ children }: { children: ReactNode }) {
  const arriving = useScreenArriving();
  const [formed, setFormed] = useState(!arriving);
  const settled = useScreenSettled();
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (formed || !settled) return;
    const timer = window.setTimeout(() => {
      if (root.current && !rising(root.current)) setFormed(true);
    }, motionTime(FORM_WINDOW_MS));
    return () => window.clearTimeout(timer);
  }, [formed, settled]);
  return (
    <div
      ref={root}
      className="contents"
      data-section-forming={formed ? undefined : true}
      data-entrance-held={!settled || undefined}
      onAnimationEnd={(event) => {
        if (event.animationName !== 'section-form-in') return;
        if (!rising(event.currentTarget)) setFormed(true);
      }}
    >
      {children}
    </div>
  );
}

function rising(element: Element) {
  return element
    .getAnimations({ subtree: true })
    .some(
      (animation) =>
        animation instanceof CSSAnimation &&
        animation.animationName === 'section-form-in' &&
        animation.playState === 'running',
    );
}

function RunsDetail({ children }: { children: ReactNode }) {
  const scroller = useScrollbar<HTMLDivElement>();
  return (
    <div
      ref={scroller}
      className="process-runs-detail shell:min-h-0 shell:min-w-0 shell:overflow-y-auto shell:overscroll-contain relative"
    >
      {children}
    </div>
  );
}

export function SinglePanel({
  id,
  title,
  width = 'reading',
  children,
}: {
  id: string;
  title: string;
  width?: 'reading' | 'wide' | 'full';
  children: ReactNode;
}) {
  const scroller = useScrollbar<HTMLDivElement>();
  return (
    <div className="process-panels grid h-full min-h-0 grid-cols-[minmax(0,1fr)]">
      <div
        ref={scroller}
        className="process-panel-list sheet-bleed sheet-bleed-head sheet-bleed-end sheet-bleed-end-head shell:min-h-0 shell:overflow-y-auto shell:overscroll-contain flex min-w-0 flex-col"
      >
        <SectionRow id={id} title={title} />
        <section
          aria-labelledby={id}
          className={cx(
            'mx-auto flex flex-1 flex-col',
            width === 'full'
              ? 'w-full p-6 max-sm:p-4'
              : cx(
                  'px-6 pt-6 pb-8 max-sm:px-4',
                  width === 'wide'
                    ? 'w-[min(100%,1120px)]'
                    : 'w-[min(100%,760px)]',
                ),
          )}
        >
          {children}
        </section>
      </div>
    </div>
  );
}

function useVerticalScrollFade<T extends HTMLElement>() {
  return useCallback((element: T | null) => {
    if (!element) return;
    const supportsTimeline = CSS.supports('animation-timeline', 'scroll()');
    let lastClientHeight = -1;
    let lastHeadHeight = -1;
    let lastViewHeight = '';
    const update = () => {
      const room = element.scrollHeight - element.clientHeight;
      const scrollable = room > 0.5;
      element.toggleAttribute('data-runs-scrollable', scrollable);
      const list = element.querySelector<HTMLElement>(':scope > .sheet-list');
      if (scrollable) {
        const clientHeight = element.clientHeight;
        if (clientHeight !== lastClientHeight || lastHeadHeight < 0) {
          const head = element.querySelector('.sheet-head');
          lastHeadHeight = head instanceof HTMLElement ? head.offsetHeight : 0;
          lastClientHeight = clientHeight;
        }
        const nextViewHeight = `${Math.max(0, clientHeight - lastHeadHeight)}px`;
        if (list && nextViewHeight !== lastViewHeight) {
          list.style.setProperty('--runs-view-height', nextViewHeight);
          lastViewHeight = nextViewHeight;
        }
        if (!supportsTimeline && list) {
          list.style.setProperty(
            '--runs-scroll-y',
            `${(element.scrollTop / room) * 100}%`,
          );
        }
      } else if (list) {
        if (lastViewHeight) {
          list.style.removeProperty('--runs-view-height');
          lastViewHeight = '';
        }
        list.style.removeProperty('--runs-scroll-y');
      }
      element.toggleAttribute(
        'data-fade-top',
        scrollable && element.scrollTop > 0.5,
      );
      element.toggleAttribute(
        'data-fade-bottom',
        scrollable && element.scrollTop < room - 0.5,
      );
    };

    return watchScrollBox(element, update);
  }, []);
}
