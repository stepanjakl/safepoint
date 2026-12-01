import type { inferRouterOutputs } from '@trpc/server';

import type { CheckVerdict, Verdict } from '@/lib/engine/types';
import type { DefinitionSubject } from '@/lib/engine/subject';
import type { AppRouter } from '@/server/api/root';

export type Calculated = {
  calculations: { id: string; name: string }[];
  rows: Record<string, Record<string, number | null>>;
};

type Replies = inferRouterOutputs<AppRouter>['propose'];
export type ProposalReply = Replies['get'];
export type CheckReply = Replies['check'];

export type Decision = {
  kind: 'approve' | 'change' | 'reject';
  values: Record<string, number> | null;
  verdict: Verdict | null;
  checks: CheckVerdict[] | null;
  actor: string | null;
  at: string;
};

type Decisions = inferRouterOutputs<AppRouter>['decisions'];
export type DecisionsReply = Decisions['current'];
export type DecidedReply = Decisions['record'];

export type ProposeProgress = {
  fingerprint: string;
  proposedAt: string | null;
  running: boolean;
  failed: boolean;
  total: number;
  needYou: number;
  writes: number;
  decisions: Record<string, Decision>;
};

export type ProposalField = DefinitionSubject['proposal'][number];

export type Evaluation = 'rules' | 'model';
