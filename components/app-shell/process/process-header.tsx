'use client';

import { useCallback, useLayoutEffect, useRef, type Ref } from 'react';
import { Button as AriaButton } from 'react-aria-components';
import ArrowInbox from 'blode-icons-react/icons/arrow-inbox';
import ArrowOutOfBox from 'blode-icons-react/icons/arrow-out-of-box';
import ShieldCheck from 'blode-icons-react/icons/shield-check-3';
import History from 'blode-icons-react/icons/history';
import Lab from 'blode-icons-react/icons/lab';
import SettingsGear from 'blode-icons-react/icons/settings-gear-1';
import { Notch } from '@/components/ui/notch';
import { useEdgeScroll } from '@/components/ui/edge-scroll';
import { cx } from '@/lib/ui/cx';
import type { ProcessSummary } from '@/lib/shell/model';
import {
  needsAttention,
  worstFreshness,
  type SystemLink,
} from '@/lib/shell/system-links';
import { ProcessContentTransition } from './process-content-transition';
import type { ProcessTab } from './process-tab-store';
import { ProcessTitle } from './process-title';
import { Assistant } from '@/components/app-shell/assistant/assistant';
import { plural } from '@/lib/ui/plural';

const MENU =
  'flex items-center gap-1 max-shell:pe-2 shell:flex-none shell:rounded-full shell:p-1';

const ITEM =
  'group/data header-button control-face text-dense inline-flex flex-none cursor-pointer items-center gap-2 rounded-full ps-3 font-medium whitespace-nowrap';

const FACE = {
  none: 'control-header-button text-header-ink interact:control-header-button-hover interact:text-header-ink-hover',
  stale:
    'control-header-button-caution text-header-ink interact:control-header-button-caution-hover interact:text-header-ink-hover',
  unavailable:
    'control-header-button-blocked text-header-ink interact:control-header-button-blocked-hover interact:text-header-ink-hover',
  selected:
    'control-header-button-selected text-header-ink-selected data-[focus-visible]:underline data-[focus-visible]:underline-offset-3',
} as const;

const COUNT =
  'value header-button-count bg-header-button-count control-wash text-meta inline-grid place-items-center rounded-full px-1.5';

const ICON_ITEM =
  'group/data header-button control-face inline-grid aspect-square flex-none cursor-pointer place-items-center rounded-full ps-0 pe-0';

const ICON = {
  none: 'text-header-icon transition-colors duration-(--duration-state) ease-out group-interact/data:text-header-icon-hover',
  selected:
    'text-header-icon-selected transition-colors duration-(--duration-state) ease-out',
} as const;

const STATE_DOT = {
  stale: 'bg-header-button-dot-caution',
  unavailable: 'bg-header-button-dot-blocked',
} as const;

function ProcessMenu({
  version,
  instructionsLabel = 'Instructions',
  hasRules = false,
  inputs,
  outputs,
  tab,
  onTabChange,
  menuRef,
}: {
  version: string;
  instructionsLabel?: string;
  hasRules?: boolean;
  inputs: SystemLink[];
  outputs: SystemLink[];
  tab: ProcessTab;
  onTabChange: (tab: ProcessTab) => void;
  menuRef: Ref<HTMLDivElement>;
}) {
  const attention = inputs.filter(needsAttention).length;
  const worst = worstFreshness(inputs);
  const condition = worst === 'unavailable' ? 'unavailable' : 'stale';
  const face = (item: ProcessTab, state: keyof typeof FACE = 'none') =>
    tab === item ? FACE.selected : FACE[state];
  const icon = (item: ProcessTab) => (tab === item ? ICON.selected : ICON.none);

  return (
    <div className={MENU}>
      <div
        ref={menuRef}
        className="process-header-tabs-scroll edge-scroll max-shell:flex max-shell:min-w-0 max-shell:flex-1 max-shell:items-center max-shell:gap-1 max-shell:overflow-x-auto max-shell:ps-sheet-inset max-shell:pe-3 max-shell:py-2 shell:contents"
      >
        <AriaButton
          onPress={() => onTabChange('runs')}
          aria-label="Runs"
          aria-current={tab === 'runs' ? 'true' : undefined}
          className={cx(ITEM, 'pe-3', face('runs'))}
        >
          <History
            aria-hidden
            size={16}
            strokeWidth={1.8}
            className={cx('flex-none', icon('runs'))}
          />
          <span>Runs</span>
        </AriaButton>
        <AriaButton
          onPress={() => onTabChange('instructions')}
          aria-label={`${instructionsLabel}: version ${version}`}
          aria-current={tab === 'instructions' ? 'true' : undefined}
          className={cx(ITEM, face('instructions'))}
        >
          <Lab
            aria-hidden
            size={16}
            strokeWidth={1.8}
            className={cx('flex-none -translate-y-px', icon('instructions'))}
          />
          <span>{instructionsLabel}</span>
          <span className={COUNT}>{version}</span>
        </AriaButton>
        {hasRules ? (
          <AriaButton
            onPress={() => onTabChange('rules')}
            aria-label="Rules"
            aria-current={tab === 'rules' ? 'true' : undefined}
            className={cx(ITEM, 'pe-3', face('rules'))}
          >
            <ShieldCheck
              aria-hidden
              size={16}
              strokeWidth={1.8}
              className={cx('flex-none -translate-y-px', icon('rules'))}
            />
            <span>Rules</span>
          </AriaButton>
        ) : null}
        {inputs.length > 0 ? (
          <AriaButton
            onPress={() => onTabChange('inputs')}
            aria-label={`Inputs: ${plural(inputs.length, 'file', 'files')}${
              attention ? `, ${attention} ${condition}` : ''
            }`}
            aria-current={tab === 'inputs' ? 'true' : undefined}
            data-has-state-dot={worst || undefined}
            className={cx(ITEM, face('inputs', worst ?? 'none'))}
          >
            <ArrowInbox
              aria-hidden
              size={16}
              strokeWidth={1.8}
              className={cx('flex-none -translate-y-px', icon('inputs'))}
            />
            <span>Inputs</span>
            {worst ? (
              <span className="inline-flex items-center gap-1.5">
                <span className={COUNT}>{inputs.length}</span>
                <span
                  aria-hidden="true"
                  className={cx(
                    'size-1.5 flex-none rounded-full',
                    STATE_DOT[worst],
                  )}
                />
              </span>
            ) : (
              <span className={COUNT}>{inputs.length}</span>
            )}
          </AriaButton>
        ) : null}
        <AriaButton
          onPress={() => onTabChange('outputs')}
          aria-label={`Outputs: ${plural(outputs.length, 'API', 'APIs')}`}
          aria-current={tab === 'outputs' ? 'true' : undefined}
          className={cx(ITEM, face('outputs'))}
        >
          <ArrowOutOfBox
            aria-hidden
            size={16}
            strokeWidth={1.8}
            className={cx('flex-none -translate-y-px', icon('outputs'))}
          />
          <span>Outputs</span>
          <span className={COUNT}>{outputs.length}</span>
        </AriaButton>
      </div>
      <AriaButton
        onPress={() => onTabChange('settings')}
        aria-label="Settings"
        aria-current={tab === 'settings' ? 'true' : undefined}
        className={cx(ICON_ITEM, face('settings'))}
      >
        <SettingsGear aria-hidden size={16} strokeWidth={1.8} />
      </AriaButton>
    </div>
  );
}

export function ProcessHeader({
  process,
  version,
  instructionsLabel,
  hasRules,
  inputs,
  outputs,
  tab,
  onTabChange,
}: {
  process: ProcessSummary;
  version: string;
  instructionsLabel?: string;
  hasRules?: boolean;
  inputs: SystemLink[];
  outputs: SystemLink[];
  tab: ProcessTab;
  onTabChange: (tab: ProcessTab) => void;
}) {
  const row = useEdgeScroll<HTMLDivElement>();
  const tabScroll = useEdgeScroll<HTMLDivElement>();
  const tabs = useRef<HTMLDivElement>(null);
  const tabRow = useCallback(
    (element: HTMLDivElement | null) => {
      tabs.current = element;
      return tabScroll(element);
    },
    [tabScroll],
  );

  useLayoutEffect(() => {
    const scroller = tabs.current;
    if (!scroller) return;
    const reveal = () => {
      if (getComputedStyle(scroller).overflowX !== 'auto') return;
      const active = scroller.querySelector('[aria-current="true"]');
      if (!active) return;
      const item = active.getBoundingClientRect();
      const viewport = scroller.getBoundingClientRect();
      const gutter = Number.parseFloat(
        getComputedStyle(scroller).scrollPaddingInlineStart,
      );
      if (item.left < viewport.left + gutter)
        scroller.scrollLeft += item.left - viewport.left - gutter;
      else if (item.right > viewport.right - gutter)
        scroller.scrollLeft += item.right - viewport.right + gutter;
    };
    reveal();
    const resize = new ResizeObserver(reveal);
    resize.observe(scroller);
    return () => resize.disconnect();
  }, [tab]);
  return (
    <header className="process-header shell:grid-cols-[minmax(0,1fr)_auto] relative z-10 grid">
      <ProcessContentTransition className="-mt-pane-inset shell:-mb-control-edge grid min-w-0">
        <div
          ref={row}
          className="edge-scroll shell:flex shell:items-center shell:justify-between shell:gap-x-4 shell:overflow-x-auto shell:px-6 min-w-0"
        >
          <ProcessTitle processId={process.id} fallback={process.name} />
          <ProcessMenu
            version={version}
            instructionsLabel={instructionsLabel}
            hasRules={hasRules}
            inputs={inputs}
            outputs={outputs}
            tab={tab}
            onTabChange={onTabChange}
            menuRef={tabRow}
          />
        </div>
      </ProcessContentTransition>
      <Notch className="process-assistant-notch shell:-mt-pane-inset shell:-mr-pane-inset shell:-mb-control-edge">
        <Assistant slant="left" compact />
      </Notch>
    </header>
  );
}
