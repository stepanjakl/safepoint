'use client';

import { useQuery } from '@tanstack/react-query';
import { createContext, useContext, useMemo, type ReactNode } from 'react';

import { useInstructions } from '@/components/app-shell/instructions/instructions-store';
import {
  type RulesKept,
  type RulesReply,
} from '@/components/engine/rules/rules-queries';
import { failureText } from '@/components/trpc/failure';
import { useTRPC } from '@/components/trpc/provider';
import { Loader } from '@/components/ui/loader';
import type { LoaderPhase } from '@/components/ui/working-mark';
import type { DefinitionSubject } from '@/lib/engine/subject';
import type { Revision } from '@/lib/engine/types';
import type { ProcessSummary } from '@/lib/shell/model';

export type RulebookHistory = RulesKept['history'];

type RulebookBody = RulesReply | { kind: 'error'; message: string };

type RulebookOf = { process: ProcessSummary; subject: DefinitionSubject };

const RulebookContext = createContext<RulebookOf | null>(null);

export function RulebookProvider({
  process,
  subject,
  children,
}: RulebookOf & { children: ReactNode }) {
  const value = useMemo(() => ({ process, subject }), [process, subject]);
  return <RulebookContext value={value}>{children}</RulebookContext>;
}

export function useRulebook() {
  const of = useContext(RulebookContext);
  if (!of) throw new Error('Rulebook panels need a RulebookProvider.');
  const { process, subject } = of;
  const { current } = useInstructions(process.id, process.instructions);
  const trpc = useTRPC();
  const asked = useQuery(
    trpc.rules.get.queryOptions({ text: current.text }, { staleTime: 0 }),
  );
  const said = asked.isError ? failureText(asked.error) : null;
  const body: RulebookBody | null =
    said !== null ? { kind: 'error', message: said } : (asked.data ?? null);
  const set = body?.kind === 'rules' ? body.set : null;
  const accepted = set?.definitions.filter((d) => d.approvedAt) ?? [];
  const retry = () => void asked.refetch();
  return {
    current,
    body,
    set,
    accepted,
    subject,
    retry,
    retrying: asked.isFetching,
  };
}

export function RulebookLoading({ phase }: { phase: LoaderPhase }) {
  return <Loader phase={phase} size="page" label="Loading the rulebook…" />;
}

export const REASONS: Record<Revision['reason'], string> = {
  accepted: 'Accepted',
  migrated: 'Migrated',
  used: 'Kept by a run',
};
