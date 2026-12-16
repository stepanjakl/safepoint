'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { inferRouterInputs, inferRouterOutputs } from '@trpc/server';

import { useTRPC } from '@/components/trpc/provider';
import { modelPlanShortLabel } from '@/lib/models';
import type { ProcessRun, RunStatus, RunTrigger } from '@/lib/shell/model';
import type { AppRouter } from '@/server/api/root';

export type KeptRun = inferRouterOutputs<AppRouter>['runs']['list'][number];
export type RunProcessId =
  inferRouterInputs<AppRouter>['runs']['list']['process'];
type Progress = Omit<
  inferRouterInputs<AppRouter>['runs']['record'],
  'process' | 'runId'
>;

export const processRunOf = (run: KeptRun): ProcessRun => ({
  id: run.id,
  startedAt: run.startedAt,
  status:
    run.activity && !run.activity.working && run.activity.stopped
      ? 'failed'
      : (run.status as RunStatus),
  trigger: run.trigger as RunTrigger,
  counts: { items: 0 },
  instructionsVersion: run.instructions.version,
  ...(run.activity ? { activity: run.activity } : {}),
  ...(SHOW_MODELS && (run.modelPlan || run.ownRulebook)
    ? {
        models: {
          label: run.modelPlan
            ? modelPlanShortLabel(run.modelPlan)
            : 'Default models',
          ownRulebook: run.ownRulebook,
        },
      }
    : {}),
});

export function runsTally(list: KeptRun[]): {
  waiting: number;
  working: boolean;
} {
  let waiting = 0;
  let working = false;
  for (const run of list) {
    if (run.status === 'awaiting_review') waiting += 1;
    else if (run.status === 'running' && run.activity) {
      if (run.activity.working) working = true;
      else if (!run.activity.stopped) waiting += 1;
    }
  }
  return { waiting, working };
}

const SHOW_MODELS = process.env.NODE_ENV === 'development';

export function useKeptRuns(
  processId: string,
  enabled: boolean,
  onStarted: (run: KeptRun) => void,
  initialRuns?: KeptRun[],
) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const listing = trpc.runs.list.queryOptions(
    { process: processId as RunProcessId },
    { enabled, initialData: initialRuns, initialDataUpdatedAt: 0 },
  );
  const runs = useQuery(listing);
  const change = (apply: (list: KeptRun[]) => KeptRun[]) =>
    queryClient.setQueryData(listing.queryKey, (list) =>
      list ? apply(list) : list,
    );
  const settle = (run: KeptRun) => {
    if (!queryClient.getQueryData(listing.queryKey))
      void queryClient.invalidateQueries({ queryKey: listing.queryKey });
    return run;
  };
  const start = useMutation(
    trpc.runs.start.mutationOptions({
      onSuccess: (run) => {
        onStarted(run);
        change((list) => [run, ...list.filter((one) => one.id !== run.id)]);
        settle(run);
      },
    }),
  );
  const record = useMutation(
    trpc.runs.record.mutationOptions({
      scope: { id: `runs-record:${processId}` },
      onSuccess: (run) =>
        change((list) =>
          list.map((one) =>
            one.id === run.id ? { ...run, activity: one.activity } : one,
          ),
        ),
    }),
  );
  const discard = useMutation(
    trpc.runs.discard.mutationOptions({
      onSuccess: (run) =>
        change((list) => list.filter((one) => one.id !== run.id)),
    }),
  );
  return {
    runs,
    start,
    discard,
    record: (runId: string, progress: Progress) =>
      record.mutateAsync({
        process: processId as RunProcessId,
        runId,
        ...progress,
      }),
    recordError: record.error?.message ?? null,
    resetRecord: record.reset,
  };
}
