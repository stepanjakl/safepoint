'use client';

import {
  useMutation,
  useMutationState,
  useQueries,
  useQueryClient,
} from '@tanstack/react-query';

import { useTRPC } from '@/components/trpc/provider';
import type { SourceSummary, SourceValues } from '@/lib/sources/model';

export type SourceEntry = {
  id: string;
  summary:
    | { kind: 'loading' }
    | { kind: 'ready'; value: SourceSummary | null }
    | { kind: 'failed'; message: string };
  reading: boolean;
  readError: string | null;
};

const sourceOf = (variables: unknown) =>
  (variables as { source?: string } | undefined)?.source;

export function useSources(
  ids: readonly string[],
  initial: Readonly<Record<string, SourceSummary | null>> = {},
) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const summaries = useQueries({
    queries: ids.map((source) =>
      trpc.sources.summary.queryOptions(
        { source },
        {
          staleTime: Infinity,
          gcTime: Infinity,
          initialData:
            source in initial ? (initial[source] ?? null) : undefined,
        },
      ),
    ),
  });
  const { mutate } = useMutation(
    trpc.sources.read.mutationOptions({
      onSuccess: (summary, { source }) =>
        queryClient.setQueryData(
          trpc.sources.summary.queryKey({ source }),
          summary,
        ),
    }),
  );
  const reads = useMutationState({
    filters: { mutationKey: trpc.sources.read.mutationKey() },
    select: ({ state }) => ({
      source: sourceOf(state.variables),
      status: state.status,
      error: state.error?.message ?? null,
    }),
  });

  const entries: SourceEntry[] = ids.map((id, index) => {
    const query = summaries[index];
    const last = reads.findLast((read) => read.source === id);
    return {
      id,
      summary:
        query?.status === 'success'
          ? { kind: 'ready', value: query.data }
          : query?.status === 'error'
            ? { kind: 'failed', message: query.error.message }
            : { kind: 'loading' },
      reading: last?.status === 'pending',
      readError: last?.status === 'error' ? last.error : null,
    };
  });
  return { entries, read: (source: string) => mutate({ source }) };
}

export function useSourceValues() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  return (source: string, read: string): Promise<SourceValues> =>
    queryClient.fetchQuery(
      trpc.sources.values.queryOptions(
        { source, read },
        { staleTime: Infinity },
      ),
    );
}
