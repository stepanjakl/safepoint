'use client';

import { useState } from 'react';
import EditSmall from 'blode-icons-react/icons/edit-small-1';
import PencilLine from 'blode-icons-react/icons/pencil-line';
import { HeadIconButton } from '@/components/app-shell/head-icon-button';
import { EmptyState } from '@/components/ui/working-mark';
import { cx } from '@/lib/ui/cx';
import type { ProcessSummary } from '@/lib/shell/model';
import {
  DrawerAside,
  viewKey,
  type AsideView,
} from '@/components/app-shell/drawer-aside';
import {
  InstructionDetail,
  InstructionsPanel,
} from '@/components/app-shell/instructions/instructions-panel';
import { useInstructions } from '@/components/app-shell/instructions/instructions-store';
import { ProcessSettings } from './process-settings';
import { useAsidePanel } from '@/components/app-shell/use-aside-panel';
import { SECTION } from './panel-parts';
import { SectionRow } from '@/components/app-shell/runs/section-row';
import type { ProcessTab } from './process-tab-store';
import { useScrollbar } from '@/components/ui/scrollbar';

const COLUMNS = 'grid h-full min-h-0 grid-cols-[minmax(0,1fr)]';
const ONE_ROW = 'shell:grid-rows-[minmax(0,1fr)]';

const NARROW_LIST =
  '@sheet-wide/sheet:grid-cols-[minmax(0,var(--spacing-sheet-rail))_minmax(0,1fr)] @sheet-wide/sheet:[&>*]:min-w-0 shell:@sheet-wide/sheet:grid-rows-[minmax(0,1fr)] shell:@max-sheet-wide/sheet:grid-rows-[auto_minmax(0,1fr)]';

export function ProcessPanels({
  process,
  tab,
  openView = null,
}: {
  process: ProcessSummary;
  tab: Exclude<ProcessTab, 'runs'>;
  openView?: AsideView | null;
}) {
  const {
    versions,
    current: version,
    next,
    draft,
  } = useInstructions(process.id, process.instructions);
  const listScroller = useScrollbar<HTMLDivElement>();
  const emptyScroller = useScrollbar<HTMLDivElement>();
  const draftAction = draft === null ? 'New version' : `Continue ${next}`;

  const place = (view: AsideView) => {
    if (view.kind === 'version') {
      return versions.findIndex((entry) => entry.version === view.version);
    }
    return -1;
  };
  const {
    aside,
    exiting,
    leaving,
    direction,
    openAside,
    closeAside,
    finishExit,
    onKeyDownCapture,
    settleLeaving,
  } = useAsidePanel({
    initial:
      openView ??
      (tab === 'instructions'
        ? {
            kind: 'version',
            version: version.version,
            face: 'text',
            passive: true,
          }
        : null),
    place,
    viewKey,
    sameList: (from, to) => from.kind === to.kind,
    scope: '.process-panels',
  });

  const panel = aside ? asidePanel(aside) : null;
  const leavingPanel =
    leaving && aside && viewKey(leaving) !== viewKey(aside)
      ? asidePanel(leaving)
      : null;
  const [swap, setSwap] = useState({
    key: panel?.key,
    kind: panel?.view.kind,
    from: panel?.view.kind,
  });
  if (swap.key !== panel?.key)
    setSwap({ key: panel?.key, kind: panel?.view.kind, from: swap.kind });
  const crossing = leavingPanel
    ? leavingPanel.view.kind !== panel?.view.kind
    : swap.from !== swap.kind;

  function asidePanel(view: AsideView) {
    if (view.kind === 'version') {
      if (!versions.some((entry) => entry.version === view.version))
        return null;
      const title = `Version ${view.version}`;
      return {
        view,
        key: viewKey(view),
        eyebrow: 'Instructions',
        title,
        announce: title,
        headless: true,
        focusOnOpen: !view.passive,
      };
    }
    if (view.kind === 'edit') {
      const title = `New version ${next}`;
      return {
        view,
        key: viewKey(view),
        eyebrow: 'Instructions',
        title,
        announce: title,
        headless: true,
        focusOnOpen: false,
      };
    }
    return null;
  }

  const opensDetail = tab === 'instructions';
  const list =
    tab === 'instructions' ? (
      <InstructionsPanel
        process={process}
        aside={exiting ? null : aside}
        onShowVersion={(shown) =>
          openAside({ kind: 'version', version: shown, face: 'text' })
        }
        onEdit={() => openAside({ kind: 'edit' })}
      />
    ) : tab === 'settings' ? (
      <ProcessSettings process={process} />
    ) : null;

  return (
    <div
      className={cx(
        'process-panels',
        COLUMNS,
        opensDetail ? NARROW_LIST : ONE_ROW,
      )}
      data-tab={tab}
      onKeyDownCapture={onKeyDownCapture}
    >
      <div
        ref={listScroller}
        className={cx(
          'process-panel-list sheet-bleed shell:min-h-0 shell:overflow-y-auto shell:overscroll-contain min-w-0',
          tab !== 'instructions' && 'sheet-bleed-head',
          opensDetail
            ? 'sheet-strip @max-sheet-wide/sheet:sheet-bleed-end'
            : 'sheet-bleed-end sheet-bleed-end-head',
        )}
      >
        <SectionRow id={SECTION[tab].id} title={SECTION[tab].title}>
          {tab === 'instructions' ? (
            <HeadIconButton
              label={draftAction}
              tooltip={{ label: draftAction, placement: 'bottom' }}
              size="alone"
              wash="rest"
              unavailable={aside?.kind === 'edit' && !exiting}
              onPress={() => openAside({ kind: 'edit' })}
            >
              <span
                aria-hidden="true"
                className="instruction-action-icons"
                data-has-draft={draft !== null || undefined}
              >
                <EditSmall size={14} />
                <PencilLine size={14} strokeWidth={2} />
              </span>
            </HeadIconButton>
          ) : null}
        </SectionRow>
        {list}
      </div>
      {panel ? (
        <InstructionDetail
          process={process}
          view={(leavingPanel ?? panel).view}
          swapping={leavingPanel !== null}
          crossing={crossing}
          onEdit={() => openAside({ kind: 'edit' })}
          onDone={(version) =>
            version
              ? openAside({ kind: 'version', version, face: 'text' })
              : closeAside()
          }
          renderPanel={(band, body) => (
            <DrawerAside
              current={{ ...panel, body }}
              leaving={leavingPanel ? { ...leavingPanel, body } : null}
              persistentBand={band}
              direction={direction}
              exiting={exiting}
              onExited={finishExit}
              onLeft={settleLeaving}
              flat
              className="z-1"
            />
          )}
        />
      ) : opensDetail ? (
        <div
          ref={emptyScroller}
          className="@sheet-wide/sheet:flex hidden min-h-0 flex-col overflow-y-auto px-8"
        >
          <EmptyState role="status" title="No version open.">
            Choose a version to read it and see what changed in it.
          </EmptyState>
        </div>
      ) : null}
    </div>
  );
}
