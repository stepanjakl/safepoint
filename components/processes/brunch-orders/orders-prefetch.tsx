'use client';

import { useCallback, type ReactNode } from 'react';
import { useQueryClient, type QueryClient } from '@tanstack/react-query';

import { RunPrefetch } from '@/components/app-shell/runs/run-prefetch';
import type { LiveRun } from '@/components/app-shell/runs/run-selection';
import { useTRPC } from '@/components/trpc/provider';

const PREFETCH_FRESH_MS = 10_000;

export function useOrdersPrefetch() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  return useCallback(
    (live: LiveRun) => prefetchOrdersRun(queryClient, trpc, live),
    [queryClient, trpc],
  );
}

function prefetchOrdersRun(
  queryClient: QueryClient,
  trpc: ReturnType<typeof useTRPC>,
  { kept, text, mock }: LiveRun,
) {
  const readId = kept.readId;
  if (mock || readId === null) return;
  const fresh = { staleTime: PREFETCH_FRESH_MS };
  const own = kept.ownRulebook ? { runId: kept.id } : {};
  void queryClient.prefetchQuery(
    trpc.read.summary.queryOptions({ id: readId }, fresh),
  );
  void queryClient.prefetchQuery(
    trpc.rules.get.queryOptions({ text, readId, ...own }, fresh),
  );
  const rulebook = kept.rulebook;
  if (rulebook === null) return;
  void queryClient.prefetchQuery(
    trpc.rules.applied.queryOptions({ text, rulebook }, fresh),
  );
  void queryClient.prefetchQuery(
    trpc.calculate.get.queryOptions({ text, readId, rulebook, ...own }, fresh),
  );
  void queryClient.prefetchQuery(
    trpc.propose.get.queryOptions(
      { text, readId, rulebook, evaluation: 'rules', ...own },
      fresh,
    ),
  );
  void queryClient.prefetchQuery(
    trpc.decisions.current.queryOptions(
      { process: 'brunch-orders', runId: kept.id },
      fresh,
    ),
  );
}

export function OrdersRunPrefetch({ children }: { children: ReactNode }) {
  return <RunPrefetch value={useOrdersPrefetch()}>{children}</RunPrefetch>;
}
