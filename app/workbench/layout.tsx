import type { ReactNode } from 'react';

import { DeferredMotionFeatures } from '@/components/ui/deferred-motion-features';

import { ThemeScript } from './theme-script';
import { WorkbenchBar } from './workbench-bar';

export default function WorkbenchLayout({ children }: { children: ReactNode }) {
  return (
    <DeferredMotionFeatures>
      <ThemeScript />
      <WorkbenchBar />
      {children}
    </DeferredMotionFeatures>
  );
}
