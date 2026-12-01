'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useRef, useState } from 'react';

import type { RunProcessId } from '@/components/app-shell/runs/kept-runs';
import { useTRPC } from '@/components/trpc/provider';

import type { DecidedReply, Decision, DecisionsReply } from './types';

const NO_DECISIONS: Record<string, Decision> = {};

export type DecisionRefusal =
  { stale: Extract<DecidedReply, { kind: 'stale' }> } | { error: string };

type Changes = Record<string, Decision | null>;

const askedOf = (key: string, decision: Decision) =>
  decision.kind === 'change'
    ? { key, kind: 'change' as const, values: decision.values ?? {} }
    : { key, kind: decision.kind };

function withChanges(base: Record<string, Decision>, changes: Changes) {
  const next = { ...base };
  for (const [key, decision] of Object.entries(changes))
    if (decision) next[key] = decision;
    else delete next[key];
  return next;
}

export function useDecisions({
  run,
  proposedAt,
  enabled,
  staleTime,
  local = false,
  onRefused,
}: {
  run: { process: RunProcessId; runId: string };
  proposedAt: string | undefined;
  enabled: boolean;
  staleTime: number;
  local?: boolean;
  onRefused: (refusal: DecisionRefusal) => void;
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const query = trpc.decisions.current.queryOptions(run, {
    enabled,
    staleTime,
  });
  const asked = useQuery(query);
  const [landed, setLanded] = useState<{
    at: number;
    answer: DecisionsReply;
  } | null>(null);
  const held: DecisionsReply | null =
    landed && landed.at > asked.dataUpdatedAt
      ? landed.answer
      : (asked.data ?? null);
  const heldOn = (at: string | undefined | null) =>
    at && held?.proposal?.at === at ? held.decisions : NO_DECISIONS;
  const heldNow = heldOn(proposedAt);

  const refreshed = useRef(new Set<string>());
  useEffect(() => {
    if (!proposedAt || !asked.data || asked.isFetching) return;
    if (asked.data.proposal?.at === proposedAt) return;
    if (refreshed.current.has(proposedAt)) return;
    refreshed.current.add(proposedAt);
    void queryClient.invalidateQueries({ queryKey: query.queryKey });
  }, [proposedAt, asked, query.queryKey, queryClient]);

  const [pending, setPending] = useState<
    Record<string, { decision: Decision | null; request: number }>
  >({});
  const requests = useRef(0);
  const decisions = useMemo(
    () =>
      withChanges(
        heldNow,
        Object.fromEntries(
          Object.entries(pending).map(([key, { decision }]) => [key, decision]),
        ),
      ),
    [heldNow, pending],
  );

  const scope = { scope: { id: `decisions:${run.runId}` } };
  const record = useMutation(trpc.decisions.record.mutationOptions(scope));
  const recordMany = useMutation(
    trpc.decisions.recordMany.mutationOptions(scope),
  );
  const withdraw = useMutation(trpc.decisions.withdraw.mutationOptions(scope));

  const land = (reply: DecisionsReply) => {
    setLanded({ at: Date.now(), answer: reply });
    queryClient.setQueryData(query.queryKey, reply);
  };

  const decide = (changes: Changes) => {
    if (!proposedAt) return;
    if (local) {
      land({
        kind: 'decisions',
        proposal: { id: 1, at: proposedAt },
        decisions: withChanges(decisions, changes),
      });
      return;
    }
    const mine = ++requests.current;
    const entries = Object.entries(changes);
    setPending((now) => ({
      ...now,
      ...Object.fromEntries(
        entries.map(([key, decision]) => [key, { decision, request: mine }]),
      ),
    }));
    const on = { ...run, proposedAt };
    const sets = entries.flatMap(([key, decision]) =>
      decision ? [askedOf(key, decision)] : [],
    );
    const asking: Promise<DecidedReply>[] = [
      ...(sets.length > 1
        ? [recordMany.mutateAsync({ ...on, decisions: sets })]
        : sets.length === 1
          ? [record.mutateAsync({ ...on, decision: sets[0]! })]
          : []),
      ...entries.flatMap(([key, decision]) =>
        decision ? [] : [withdraw.mutateAsync({ ...on, key })],
      ),
    ];
    let refused: DecisionRefusal | null = null;
    void Promise.allSettled(
      asking.map((request) =>
        request.then((reply) => {
          if (reply.kind === 'stale') refused ??= { stale: reply };
          else land(reply);
        }),
      ),
    ).then((results) => {
      const failed = results.find((result) => result.status === 'rejected');
      if (failed)
        refused ??= {
          error:
            failed.reason instanceof Error
              ? failed.reason.message
              : 'The request failed.',
        };
      setPending((now) =>
        Object.fromEntries(
          Object.entries(now).filter(([, one]) => one.request !== mine),
        ),
      );
      if (refused) {
        onRefused(refused);
        void queryClient.invalidateQueries({ queryKey: query.queryKey });
      }
    });
  };

  return { asked, held, heldOn, heldNow, decisions, decide };
}
