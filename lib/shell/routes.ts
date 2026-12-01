import {
  BRUNCH_ORDERS_DIRECT_HREF,
  BRUNCH_ORDERS_HREF,
  brunchOrdersDirectProcess,
  brunchOrdersProcess,
} from '@/lib/processes/brunch-orders/process';
import type { ProcessSummary } from './model';

export const PROCESS_ROUTES: { process: ProcessSummary; href: string }[] = [
  { process: brunchOrdersDirectProcess, href: BRUNCH_ORDERS_DIRECT_HREF },
  { process: brunchOrdersProcess, href: BRUNCH_ORDERS_HREF },
];

export function processHref(id: string) {
  const route = PROCESS_ROUTES.find((entry) => entry.process.id === id);
  if (!route) throw new Error(`No route for process ${id}`);
  return route.href;
}
