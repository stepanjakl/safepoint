import ChevronLeft from 'blode-icons-react/icons/chevron-left';
import ChevronRight from 'blode-icons-react/icons/chevron-right';
import CircleInfo from 'blode-icons-react/icons/circle-info';
import CodeTree from 'blode-icons-react/icons/code-tree';
import CodeTreeFilled from 'blode-icons-react/icons/code-tree-filled';
import Connectors1 from 'blode-icons-react/icons/connectors-1';
import Connectors1Filled from 'blode-icons-react/icons/connectors-1-filled';
import Door from 'blode-icons-react/icons/door';
import DotGrid1x3HorizontalFilled from 'blode-icons-react/icons/dot-grid-1x3-horizontal-filled';
import FileLock from 'blode-icons-react/icons/file-lock';
import FileLockFilled from 'blode-icons-react/icons/file-lock-filled';
import FileSparkle from 'blode-icons-react/icons/file-sparkle';
import FileSparkleFilled from 'blode-icons-react/icons/file-sparkle-filled';
import FileText from 'blode-icons-react/icons/file-text';
import FileTextFilled from 'blode-icons-react/icons/file-text-filled';
import History from 'blode-icons-react/icons/history';
import HistoryFilled from 'blode-icons-react/icons/history-filled';
import MagnifyingGlass from 'blode-icons-react/icons/magnifying-glass';
import PlusMedium from 'blode-icons-react/icons/plus-medium';
import ShieldCheck from 'blode-icons-react/icons/shield-check';
import ShieldCheckFilled from 'blode-icons-react/icons/shield-check-filled';
import SortArrowUpDown from 'blode-icons-react/icons/sort-arrow-up-down';
import X from 'blode-icons-react/icons/x';
import { ICON_QUIET, ICON_SHAPE } from '@/components/ui/button';

export const MENU_TITLE = 'text-menu-link text-dense font-semibold';
export const MENU_LEVEL_BUTTON =
  'text-dense rounded-control flex h-10 w-full items-center font-semibold';
export const MENU_CHEVRON = 'size-5 flex-none';
export const MENU_CHEVRON_BOX =
  'rail-mark inline-grid flex-none place-items-center';

const ICON_BUTTON_SHAPE = `${ICON_SHAPE} rail-mark size-7.5`;
const ICON_BUTTON_QUIET = `${ICON_QUIET} group-hover/heading:bg-menu-wash-faint group-hover/heading:text-primary group-focus-within/heading:bg-menu-wash-faint group-focus-within/heading:text-primary`;
export const ICON_BUTTON = `${ICON_BUTTON_SHAPE} ${ICON_BUTTON_QUIET}`;
export const DISCLOSURE_ICON_BUTTON = `${ICON_BUTTON} sidebar-menu-toggle aria-expanded:text-primary shell:aria-expanded:bg-surface-selected shell:aria-expanded:hover:bg-menu-wash-pressed shell:aria-expanded:focus-visible:bg-menu-wash-pressed`;

export const RAIL_CELL = 34;

export const MENU_RAIL =
  'rail-mark w-menu-rail grid flex-none place-items-center';

export const MENU_RULE = 'border-rule-faint border-t shadow-rule-etch';

const MENU_ICONS = {
  plus: PlusMedium,
  arrange: SortArrowUpDown,
  search: MagnifyingGlass,
  clear: X,
  processes: CodeTree,
  processesFilled: CodeTreeFilled,
  left: ChevronLeft,
  right: ChevronRight,
  more: DotGrid1x3HorizontalFilled,
  signOut: Door,
  runs: History,
  runsFilled: HistoryFilled,
  systems: Connectors1,
  systemsFilled: Connectors1Filled,
  approvals: ShieldCheck,
  approvalsFilled: ShieldCheckFilled,
  audit: FileText,
  auditFilled: FileTextFilled,
  info: CircleInfo,
  rules: FileLock,
  rulesFilled: FileLockFilled,
  model: FileSparkle,
  modelFilled: FileSparkleFilled,
} as const;

export type MenuIconName = keyof typeof MENU_ICONS;

export function MenuIcon({
  name,
  className,
  strokeWidth = 1.8,
}: {
  className?: string;
  name: MenuIconName;
  strokeWidth?: number;
}) {
  const Icon = MENU_ICONS[name];
  return (
    <Icon
      aria-hidden
      className={className}
      size={18}
      strokeWidth={strokeWidth}
    />
  );
}
