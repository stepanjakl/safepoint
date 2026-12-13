'use client';

import ChevronDown from 'blode-icons-react/icons/chevron-down';
import { useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { ToggleButton, ToggleButtonGroup } from 'react-aria-components';
import { cx } from '@/lib/ui/cx';

export type FilterTab<Key extends string = string> = {
  key: Key;
  short: string;
  label: string;
  count?: number;
  severity?: number;
  disabled?: boolean;
};

const TAB =
  'review-filter-focus review-filter-wash group/tab relative inline-flex cursor-pointer items-center rounded-full font-medium whitespace-nowrap';
const SIZE = {
  default: 'gap-1.5 py-1 pe-3 text-dense',
  small: 'min-h-5.5 gap-1.5 pe-2.5 text-meta',
} as const;
const CHIP_START = { default: 'ps-1', small: 'ps-0.75' } as const;
const WORD_START = { default: 'ps-3', small: 'ps-2.5' } as const;
const HOVER_FACE =
  'data-[hovered]:not-data-[selected]:bg-filter-wash data-[pressed]:not-data-[selected]:bg-filter-wash';
const EMPTY_TAB =
  'text-muted data-[hovered]:not-data-[selected]:text-severity-strong data-[focus-visible]:not-data-[selected]:text-severity-strong data-[selected]:text-filter-ink';
const BUCKET_TAB =
  'text-severity-ink data-[hovered]:not-data-[selected]:text-severity-strong data-[focus-visible]:not-data-[selected]:text-severity-strong data-[selected]:text-filter-ink';
const ALL_BOX = 'me-3 flex-1';
const ALL_TAB = cx(
  ALL_BOX,
  'data-[hovered]:not-data-[selected]:bg-filter-chip data-[pressed]:not-data-[selected]:bg-filter-chip',
  'text-muted-strong data-[hovered]:not-data-[selected]:text-primary data-[focus-visible]:not-data-[selected]:text-primary data-[selected]:text-filter-neutral-on-solid',
);
const NEUTRAL_TAB = cx(
  HOVER_FACE,
  'text-muted-strong data-[hovered]:not-data-[selected]:text-primary data-[focus-visible]:not-data-[selected]:text-primary data-[selected]:text-filter-neutral-on-solid data-[disabled]:cursor-not-allowed data-[disabled]:text-muted',
);
const BUCKET_COUNT =
  'bg-filter-chip group-data-[hovered]/tab:bg-filter-chip-hover group-data-[focus-visible]/tab:bg-filter-chip-hover group-data-[spied]/tab:bg-filter-chip-hover group-data-[selected]/tab:bg-filter-chip-chosen group-data-[selected]/tab:text-filter-ink';
const ALL_COUNT =
  'bg-filter-face group-data-[selected]/tab:bg-filter-chip-chosen group-data-[selected]/tab:text-filter-neutral-on-solid';
const COUNT =
  'review-tab-count review-filter-wash value relative z-2 text-micro font-label inline-grid place-items-center rounded-full px-1';
const DIVIDER = 'review-filter-divider';

const INDICATOR = 'review-tab-indicator';

export function FilterTabs<Key extends string>({
  tabs,
  selected,
  spied = null,
  scrolling = false,
  onChange,
  leadKey = 'all',
  ariaLabel = 'Filter by disposition',
  menuLabel = 'Other filters',
  collapseToMenu = true,
  numberShortcuts = false,
  size = 'default',
  className,
  trackRef,
  descriptionId,
}: {
  tabs: FilterTab<Key>[];
  selected: Key;
  spied?: Key | null;
  scrolling?: boolean;
  onChange: (filter: Key) => void;
  leadKey?: string | null;
  ariaLabel?: string;
  menuLabel?: string;
  collapseToMenu?: boolean;
  numberShortcuts?: boolean;
  size?: keyof typeof SIZE;
  className?: string;
  trackRef?: RefObject<HTMLDivElement | null>;
  descriptionId?: string;
}) {
  const track = useRef<HTMLDivElement>(null);
  const measure = useRef<HTMLDivElement>(null);
  const [indicator, setIndicator] = useState<{
    left: number;
    width: number;
    glide: boolean;
  } | null>(null);
  const [dividerLeft, setDividerLeft] = useState<number | null>(null);
  const [home, setHome] = useState<{ left: number; width: number } | null>(
    null,
  );
  const [collapsed, setCollapsed] = useState(false);
  const tabsKey = tabs
    .map((tab) => `${tab.key}:${tab.short}:${tab.count ?? ''}`)
    .join('|');

  useLayoutEffect(() => {
    const element = track.current;
    const ruler = measure.current;
    if (!collapseToMenu || !element || !ruler) return;
    const fit = () => {
      const style = getComputedStyle(element);
      const room =
        element.getBoundingClientRect().width -
        parseFloat(style.paddingLeft) -
        parseFloat(style.paddingRight) -
        parseFloat(style.borderLeftWidth) -
        parseFloat(style.borderRightWidth);
      setCollapsed(ruler.getBoundingClientRect().width > room + 0.5);
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(element);
    observer.observe(ruler);
    return () => observer.disconnect();
  }, [collapseToMenu, tabsKey]);

  const showMenu = collapseToMenu && collapsed;

  useLayoutEffect(() => {
    const element = track.current;
    if (!element) return;
    const place = (glide: boolean) => {
      const tab = element.querySelector<HTMLElement>('[data-selected]');
      if (!tab) return;
      const origin =
        element.getBoundingClientRect().left +
        parseFloat(getComputedStyle(element).borderLeftWidth);
      const rect = tab.getBoundingClientRect();
      const left = rect.left - origin;
      const width = rect.width;
      const allTab =
        leadKey === null
          ? null
          : Array.from(
              element.querySelectorAll<HTMLElement>('[data-review-filter]'),
            ).find((tab) => tab.dataset.reviewFilter === leadKey);
      const nextTab = allTab?.nextElementSibling;
      const divider =
        !showMenu && allTab && nextTab
          ? (allTab.getBoundingClientRect().right +
              nextTab.getBoundingClientRect().left) /
              2 -
            origin
          : null;
      setDividerLeft((was) =>
        was !== null && divider !== null && Math.abs(was - divider) < 0.01
          ? was
          : divider,
      );
      const allRect = allTab?.getBoundingClientRect();
      setHome((was) =>
        !allRect
          ? null
          : was &&
              Math.abs(was.left - (allRect.left - origin)) < 0.01 &&
              Math.abs(was.width - allRect.width) < 0.01
            ? was
            : { left: allRect.left - origin, width: allRect.width },
      );
      setIndicator((was) =>
        was &&
        Math.abs(was.left - left) < 0.01 &&
        Math.abs(was.width - width) < 0.01
          ? was
          : { left, width, glide: glide && was !== null },
      );
    };
    place(true);
    const observer = new ResizeObserver(() => place(false));
    observer.observe(element);
    for (const tab of element.querySelectorAll('[data-review-filter]'))
      observer.observe(tab);
    return () => observer.disconnect();
  }, [selected, tabs.length, showMenu, leadKey]);

  const chosen = tabs.find((tab) => tab.key === selected);
  const shown = showMenu ? tabs.filter((tab) => tab.key === selected) : tabs;
  const rest = showMenu ? tabs.filter((tab) => tab.key !== selected) : [];

  return (
    <div
      ref={(element) => {
        track.current = element;
        if (trackRef) trackRef.current = element;
      }}
      data-size={size}
      data-scroll-tabs={!collapseToMenu || undefined}
      aria-describedby={descriptionId}
      className={cx(
        'field-track relative isolate flex justify-start gap-0.5 rounded-full',
        collapseToMenu ? 'max-w-full' : 'w-max',
        collapseToMenu && (showMenu ? 'w-full' : 'w-fit'),
        className,
      )}
    >
      {home ? (
        <span
          aria-hidden="true"
          className="review-tab-home"
          style={{
            width: home.width,
            transform: `translateX(${home.left}px)`,
          }}
        />
      ) : null}
      {indicator ? (
        <span
          aria-hidden="true"
          className={INDICATOR}
          data-severity={chosen?.severity}
          data-glide={indicator.glide || undefined}
          style={{
            width: indicator.width,
            transform: `translateX(${indicator.left}px)`,
          }}
        />
      ) : null}
      <ToggleButtonGroup
        aria-label={ariaLabel}
        selectionMode="single"
        disallowEmptySelection
        selectedKeys={[selected]}
        onSelectionChange={(keys) => {
          const [next] = keys;
          if (next !== undefined && next !== selected) onChange(next as Key);
        }}
        className="flex min-w-0 justify-start gap-0.5"
      >
        {shown.map((tab) => (
          <ToggleButton
            key={tab.key}
            id={tab.key}
            isDisabled={tab.disabled}
            aria-label={
              tab.count === undefined ? tab.label : `${tab.label}, ${tab.count}`
            }
            aria-keyshortcuts={
              numberShortcuts ? String(tabs.indexOf(tab) + 1) : undefined
            }
            className={cx(
              TAB,
              SIZE[size],
              showMenu && 'min-w-0',
              tab.count === undefined ? WORD_START[size] : CHIP_START[size],
              tab.severity !== undefined
                ? cx(HOVER_FACE, tab.count === 0 ? EMPTY_TAB : BUCKET_TAB)
                : tab.key === leadKey
                  ? ALL_TAB
                  : NEUTRAL_TAB,
            )}
            data-review-filter={tab.key}
            data-severity={tab.severity}
            data-spied={
              spied === tab.key && selected !== tab.key ? '' : undefined
            }
            data-scroll-active={
              scrolling && tab.severity !== undefined ? '' : undefined
            }
          >
            <Content tab={tab} lead={tab.key === leadKey} truncate={showMenu} />
          </ToggleButton>
        ))}
      </ToggleButtonGroup>
      {dividerLeft !== null ? (
        <span
          aria-hidden="true"
          className={DIVIDER}
          style={{ left: dividerLeft }}
        />
      ) : null}
      {rest.length ? (
        <span
          data-review-filter-more
          className={cx(
            TAB,
            SIZE[size],
            WORD_START[size],
            'text-muted-strong hover:text-primary has-[:focus-visible]:text-primary hover:bg-filter-wash active:bg-filter-wash shrink-0',
          )}
        >
          <span aria-hidden="true">More</span>
          <ChevronDown
            aria-hidden
            size={14}
            strokeWidth={2.25}
            className="relative start-0.5"
          />
          <select
            className="absolute inset-0 size-full cursor-pointer opacity-0"
            aria-label={`More: ${menuLabel}`}
            value=""
            onChange={(event) => {
              const tab = rest[event.currentTarget.selectedIndex - 1];
              if (tab) onChange(tab.key);
            }}
          >
            <option value="" disabled>
              More
            </option>
            {rest.map((tab, index) => (
              <option key={tab.key} value={index}>
                {tab.count === undefined
                  ? tab.label
                  : `${tab.label} (${tab.count})`}
              </option>
            ))}
          </select>
        </span>
      ) : null}
      {collapseToMenu && (
        <div
          ref={measure}
          aria-hidden="true"
          className="pointer-events-none invisible absolute flex w-max gap-0.5"
        >
          {tabs.map((tab) => (
            <span
              key={tab.key}
              className={cx(
                TAB,
                SIZE[size],
                tab.count === undefined ? WORD_START[size] : CHIP_START[size],
                tab.key === leadKey && ALL_BOX,
              )}
            >
              <Content tab={tab} lead={tab.key === leadKey} />
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

function Content<Key extends string>({
  tab,
  lead,
  truncate = false,
}: {
  tab: FilterTab<Key>;
  lead: boolean;
  truncate?: boolean;
}) {
  return (
    <>
      {tab.count === undefined ? null : (
        <span
          className={cx(
            COUNT,
            lead && tab.severity === undefined ? ALL_COUNT : BUCKET_COUNT,
          )}
        >
          {tab.count}
        </span>
      )}
      <span
        className={cx(
          'relative z-2 flex-1 text-center',
          truncate && 'truncate',
        )}
      >
        {tab.short}
      </span>
    </>
  );
}
