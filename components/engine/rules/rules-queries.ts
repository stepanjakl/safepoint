'use client';

import type { inferRouterOutputs } from '@trpc/server';

import type { AppRouter } from '@/server/api/root';

export type RulesReply = inferRouterOutputs<AppRouter>['rules']['get'];
export type RulesKept = Extract<RulesReply, { kind: 'rules' }>;
