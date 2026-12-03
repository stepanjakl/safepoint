'use client';

import type { RefObject } from 'react';
import * as m from 'motion/react-m';
import type { Transition } from 'motion/react';

import { cx } from '@/lib/ui/cx';
import { MENU_RAIL, MENU_RULE, MenuIcon } from './menu-parts';

const SEARCH_CLEAR =
  'control-wash bg-search-clear hover:bg-search-clear-hover hover:text-primary focus-visible:bg-search-clear-hover focus-visible:text-primary grid size-4 place-items-center rounded-full';

export function ProcessSearch({
  open,
  query,
  onQueryChange,
  transition,
  inputRef,
  onClose,
  onDismiss,
}: {
  open: boolean;
  query: string;
  onQueryChange: (query: string) => void;
  transition: Transition;
  inputRef: RefObject<HTMLInputElement | null>;
  onClose: () => void;
  onDismiss: () => void;
}) {
  return (
    <m.div
      id="process-search"
      className="pb-control-highlight-hairline -mb-control-highlight-hairline overflow-hidden"
      inert={!open}
      initial={false}
      animate={{
        height: open ? 'auto' : 0,
        opacity: open ? 1 : 0,
      }}
      transition={transition}
      onAnimationComplete={(definition) => {
        if ((definition as { height?: unknown }).height === 0) {
          onQueryChange('');
        }
      }}
    >
      <div className="menu-search-field flex h-9 items-center gap-2">
        <label className="flex h-full min-w-0 flex-1 cursor-text items-center gap-2">
          <span className="rail-mark inline-grid w-(--menu-search-glyph) flex-none place-items-center">
            <MenuIcon
              name="search"
              className="control-wash size-4.25 flex-none"
              strokeWidth={2}
            />
          </span>
          <span className="sr-only">Search processes</span>
          <input
            ref={inputRef}
            type="search"
            className="text-primary text-meta min-h-menu-rail w-full min-w-0 border-none bg-transparent font-medium outline-none"
            placeholder="Search processes…"
            value={query}
            aria-keyshortcuts="Meta+K Control+K"
            onChange={(event) => onQueryChange(event.target.value)}
            onKeyDown={(event) => {
              if (event.key !== 'Escape') return;
              event.preventDefault();
              if (query !== '') {
                onQueryChange('');
                return;
              }
              onDismiss();
            }}
            onBlur={() => {
              if (!document.hasFocus()) return;
              if (query === '') onClose();
            }}
          />
        </label>
        {query !== '' ? (
          <span className={MENU_RAIL}>
            <button
              type="button"
              className={SEARCH_CLEAR}
              aria-label="Clear search"
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => {
                onQueryChange('');
                inputRef.current?.focus({ preventScroll: true });
              }}
            >
              <MenuIcon
                name="clear"
                className="size-2.5 flex-none"
                strokeWidth={2.6}
              />
            </button>
          </span>
        ) : null}
      </div>
      <div className={cx(MENU_RULE, 'mt-3.5')} aria-hidden="true" />
    </m.div>
  );
}
