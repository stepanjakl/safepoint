import type { CSSProperties, Ref } from 'react';

import { cx } from '@/lib/ui/cx';
import {
  MENU_CHEVRON,
  MENU_CHEVRON_BOX,
  MENU_RAIL,
  MENU_TITLE,
  MenuIcon,
  type MenuIconName,
} from './menu-parts';

const MENU_TILE =
  'control-face control-hairline surface-menu-tile group-hover/enter:surface-menu-tile-hover group-focus-visible/enter:surface-menu-tile-hover rounded-icon grid size-6.5 flex-none place-items-center';
const MENU_TILE_GLYPH = 'control-wash col-start-1 row-start-1 size-4 flex-none';
const MENU_TILE_GLYPH_AT_REST =
  'group-hover/enter:opacity-0 group-focus-visible/enter:opacity-0';
const MENU_TILE_GLYPH_ENGAGED =
  'opacity-0 group-hover/enter:opacity-100 group-focus-visible/enter:opacity-100';

const MENU_ITEM = cx(
  MENU_TITLE,
  'group/enter rounded-control control-wash hover:bg-menu-wash focus-visible:bg-menu-wash flex h-10 w-full items-center gap-1.5 pr-1.75 text-left',
);

const MENU_COUNT =
  'bg-menu-chip text-muted-strong text-micro rounded-control control-wash group-hover/enter:bg-transparent group-focus-visible/enter:bg-transparent ml-auto inline-grid h-5.5 min-w-5.5 place-items-center px-1.25 tabular-nums';

const WORKSPACE_PLACEHOLDERS: {
  label: string;
  icon: MenuIconName;
  iconFilled: MenuIconName;
  hue: string;
}[] = [
  {
    label: 'Runs',
    icon: 'runs',
    iconFilled: 'runsFilled',
    hue: 'menu-tile-green',
  },
  {
    label: 'Systems',
    icon: 'systems',
    iconFilled: 'systemsFilled',
    hue: 'menu-tile-sky',
  },
  {
    label: 'Approvals',
    icon: 'approvals',
    iconFilled: 'approvalsFilled',
    hue: 'menu-tile-violet',
  },
  {
    label: 'Audit log',
    icon: 'audit',
    iconFilled: 'auditFilled',
    hue: 'menu-tile-pink',
  },
];

const menuItemStyle = (
  index: number,
): CSSProperties & { '--workspace-menu-index': number } => ({
  '--workspace-menu-index': index,
});

function MenuTile({
  hue,
  icon,
  iconFilled,
}: {
  hue: string;
  icon: MenuIconName;
  iconFilled: MenuIconName;
}) {
  return (
    <span className={MENU_RAIL}>
      <span className={cx(MENU_TILE, hue)}>
        <MenuIcon
          name={icon}
          className={cx(MENU_TILE_GLYPH, MENU_TILE_GLYPH_AT_REST)}
        />
        <MenuIcon
          name={iconFilled}
          className={cx(MENU_TILE_GLYPH, MENU_TILE_GLYPH_ENGAGED)}
        />
      </span>
    </span>
  );
}

export function WorkspaceMenu({
  count,
  enterRef,
  descriptionId,
  onEnter,
  onRevealComplete,
  shine,
}: {
  count: number;
  enterRef: Ref<HTMLButtonElement>;
  descriptionId?: string;
  onEnter: () => void;
  onRevealComplete: () => void;
  shine: boolean;
}) {
  return (
    <ul
      className="workspace-menu-items mt-2 grid gap-0.5"
      onAnimationEnd={(event) => {
        if (
          event.target === event.currentTarget.lastElementChild &&
          event.animationName === 'workspace-menu-item-reveal'
        )
          onRevealComplete();
      }}
    >
      <li style={menuItemStyle(0)}>
        <button
          ref={enterRef}
          aria-describedby={descriptionId}
          className={cx(
            MENU_ITEM,
            'workspace-menu-entry',
            'hover:text-primary focus-visible:text-primary',
          )}
          type="button"
          onClick={onEnter}
        >
          <MenuTile
            hue="menu-tile-yellow"
            icon="processes"
            iconFilled="processesFilled"
          />
          <span
            className="workspace-menu-shine"
            data-shine={shine || undefined}
          >
            Processes
          </span>
          <span className={MENU_COUNT}>{count}</span>
          <span className={MENU_CHEVRON_BOX}>
            <MenuIcon name="right" className={MENU_CHEVRON} strokeWidth={2} />
          </span>
        </button>
      </li>
      {WORKSPACE_PLACEHOLDERS.map((placeholder, index) => (
        <li key={placeholder.label} style={menuItemStyle(index + 1)}>
          <button
            type="button"
            className={cx(
              MENU_ITEM,
              'disabled:text-muted disabled:hover:text-muted-strong',
            )}
            disabled
          >
            <MenuTile
              hue={placeholder.hue}
              icon={placeholder.icon}
              iconFilled={placeholder.iconFilled}
            />
            <span>{placeholder.label}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}
