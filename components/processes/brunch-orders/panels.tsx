'use client';

import { useEffect } from 'react';

import { preloadProcessPanels } from '@/components/app-shell/process/process-sheet';
import { lazyComponent, whenIdle } from '@/components/ui/lazy-component';

export const OrdersRun = lazyComponent(() =>
  import('./orders-run').then((module) => module.OrdersRun),
);
export const DirectOrdersRun = lazyComponent(() =>
  import('./direct-run').then((module) => module.DirectOrdersRun),
);
export const RulebookPanel = lazyComponent(() =>
  import('@/components/engine/rulebook-view').then(
    (module) => module.RulebookPanel,
  ),
);
export const SourceInputs = lazyComponent(() =>
  import('@/components/app-shell/sources/source-panels').then(
    (module) => module.SourceInputs,
  ),
);
export const SourceOutputs = lazyComponent(() =>
  import('@/components/app-shell/sources/source-panels').then(
    (module) => module.SourceOutputs,
  ),
);

const WARM = {
  orders: [OrdersRun, RulebookPanel, SourceInputs, SourceOutputs],
  direct: [DirectOrdersRun, SourceInputs, SourceOutputs],
} as const;

export function WarmPanels({ process }: { process: keyof typeof WARM }) {
  useEffect(
    () =>
      whenIdle(() => {
        void preloadProcessPanels();
        WARM[process].forEach((panel) => void panel.preload());
      }),
    [process],
  );
  return null;
}
