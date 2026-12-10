'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { inferRouterInputs } from '@trpc/server';
import { useMemo, useState } from 'react';

import { JOB_POLL_MS } from '@/components/app-shell/runs/run-readiness';
import { useTRPC } from '@/components/trpc/provider';
import { useJobSound } from '@/components/ui/use-job-sound';
import { proposalAsReviewed } from '@/lib/engine/reviewed';
import type { AppRouter } from '@/server/api/root';

import type { Evaluation, ProposalReply } from './types';

type Asked = inferRouterInputs<AppRouter>['propose']['get'];
type Shown = Extract<ProposalReply, { kind: 'proposal' }>;

export function useProposal(
  input: Asked,
  {
    enabled,
    staleTime,
    gcTime,
    evaluation,
  }: {
    enabled: boolean;
    staleTime: number;
    gcTime?: number;
    evaluation: Evaluation;
  },
) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const query = trpc.propose.get.queryOptions(input, {
    enabled,
    staleTime,
    ...(gcTime === undefined ? {} : { gcTime }),
    refetchInterval: ({ state: { data } }) =>
      enabled && data?.kind === 'proposal' && data.progress?.running
        ? JOB_POLL_MS
        : false,
    refetchIntervalInBackground: true,
  });
  const asked = useQuery(query);
  const start = useMutation(
    trpc.propose.start.mutationOptions({
      onSuccess: (answer) => queryClient.setQueryData(query.queryKey, answer),
    }),
  );
  const answer: ProposalReply | null = asked.data ?? null;
  const [last, setLast] = useState<Shown | null>(null);
  const current = answer?.kind === 'proposal' ? answer : null;
  if (current && current !== last) setLast(current);
  const shown = current ?? last;
  const proposal = useMemo(
    () => proposalAsReviewed(shown?.proposal ?? null, evaluation),
    [shown, evaluation],
  );
  const running = shown?.progress?.running ?? false;
  useJobSound(running, shown?.progress?.error ?? null);
  return { query, asked, start, answer, shown, proposal, running };
}
