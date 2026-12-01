import { cx } from '@/lib/ui/cx';
import { MenuIcon } from './menu-parts';

const NOTICE_BOX = cx(
  'control-face shell:surface-notice max-shell:surface-notice-in-drawer rounded-shell grid grid-cols-[min-content_auto] items-center gap-x-3 p-3 max-shell:py-sidebar-grip-offset',
  'text-state-advisory text-micro leading-normal',
);

export function SidebarNotice() {
  return (
    <div className={NOTICE_BOX} data-sidebar-notice>
      <span className="sidebar-notice-rail grid flex-none place-items-center">
        <MenuIcon name="info" />
      </span>
      <p className="text-notice-title text-micro font-semibold">
        Demo application
      </p>
      <span className="text-notice-caption text-micro col-start-2 mt-0.75 font-medium">
        Fictional data in a demo sheet.
      </span>
    </div>
  );
}
