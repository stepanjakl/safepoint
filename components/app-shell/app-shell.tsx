import type { ReactNode } from 'react';
import { cookies } from 'next/headers';
import {
  PROCESS_ORDER_KEY,
  processNavigationItem,
} from '@/lib/shell/navigation';
import { processHref } from '@/lib/shell/routes';
import {
  brunchOrdersDirectPlan,
  brunchOrdersDirectProcess,
  brunchOrdersPlan,
  brunchOrdersProcess,
} from '@/lib/processes/brunch-orders/process';
import { ProcessMenu } from '@/components/app-shell/sidebar/process-menu';
import {
  ShellPageTransition,
  ShellPageTransitionProvider,
} from './shell-page-transition';
import { NavigationNotch } from './sidebar/navigation-drawer';
import { ResizableShell } from './resizable-shell';
import { WalkthroughProvider } from './walkthrough';

export async function AppShell({
  children,
  signedInAs = null,
  visitor = null,
}: {
  children: ReactNode;
  signedInAs?: string | null;
  visitor?: { id: string; name: string; orb: number } | null;
}) {
  const savedOrder = (await cookies()).get(PROCESS_ORDER_KEY)?.value ?? null;
  const items = [
    processNavigationItem({
      id: brunchOrdersDirectProcess.id,
      href: processHref(brunchOrdersDirectProcess.id),
      name: brunchOrdersDirectProcess.name,
      evaluation: brunchOrdersDirectProcess.evaluation,
      plan: brunchOrdersDirectPlan,
      mockRun: true,
    }),
    processNavigationItem({
      id: brunchOrdersProcess.id,
      href: processHref(brunchOrdersProcess.id),
      name: brunchOrdersProcess.name,
      evaluation: brunchOrdersProcess.evaluation,
      plan: brunchOrdersPlan,
    }),
  ];
  return (
    <ShellPageTransitionProvider processPaths={items.map((item) => item.href)}>
      <WalkthroughProvider>
        <ResizableShell
          navigation={
            <ProcessMenu
              items={items}
              initialOrder={savedOrder}
              signedInAs={signedInAs}
              visitor={visitor}
            />
          }
          processes={items}
        >
          <div className="shell-pane ground-raised shell:h-full shell:overflow-hidden max-shell:grid max-shell:has-[.notch[data-side=left]]:rounded-tl-none relative isolate min-w-0 overflow-clip has-[.notch[data-side=right]]:rounded-tr-none">
            <div
              aria-hidden="true"
              className="control-face surface-raised rounded-shell pointer-events-none absolute inset-0 -z-10"
            />
            <NavigationNotch />
            <ShellPageTransition>{children}</ShellPageTransition>
          </div>
        </ResizableShell>
      </WalkthroughProvider>
    </ShellPageTransitionProvider>
  );
}
