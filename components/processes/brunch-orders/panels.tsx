'use client';

import dynamic from 'next/dynamic';
import { useEffect } from 'react';

const ordersRun = () => import('./orders-run');
const directRun = () => import('./direct-run');
const rulebook = () => import('@/components/engine/rulebook-view');
const sources = () => import('@/components/app-shell/sources/source-panels');
const processPanels = () =>
  import('@/components/app-shell/process/process-panels');

export const OrdersRun = dynamic(() =>
  ordersRun().then((module) => module.OrdersRun),
);
export const DirectOrdersRun = dynamic(() =>
  directRun().then((module) => module.DirectOrdersRun),
);
export const RulebookPanel = dynamic(() =>
  rulebook().then((module) => module.RulebookPanel),
);
export const SourceInputs = dynamic(() =>
  sources().then((module) => module.SourceInputs),
);
export const SourceOutputs = dynamic(() =>
  sources().then((module) => module.SourceOutputs),
);

const WARM = {
  orders: [ordersRun, rulebook, sources, processPanels],
  direct: [directRun, sources, processPanels],
} as const;

export function WarmPanels({ process }: { process: keyof typeof WARM }) {
  useEffect(() => {
    const warm = () => WARM[process].forEach((load) => void load());
    if (typeof requestIdleCallback === 'function') {
      const id = requestIdleCallback(warm, { timeout: 2000 });
      return () => cancelIdleCallback(id);
    }
    const id = setTimeout(warm, 500);
    return () => clearTimeout(id);
  }, [process]);
  return null;
}
