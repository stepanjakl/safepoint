import 'server-only';

import { z } from 'zod';

import type { DefinitionProcess } from '@/lib/engine/types';
import type { ProcessSummary } from '@/lib/shell/model';
import {
  BRUNCH_ORDERS_DEFINITIONS,
  BRUNCH_ORDERS_DIRECT_DEFINITIONS,
  BRUNCH_ORDERS_READS,
  brunchOrdersDirectProcess,
  brunchOrdersProcess,
} from '@/lib/processes/brunch-orders/process';
import type { RunReads } from '@/lib/processes/types';

export type { RunReads };

export const evaluationSchema = z.enum(['rules', 'model']).default('rules');
export type Evaluation = z.infer<typeof evaluationSchema>;

export type KeptProcess = {
  summary: ProcessSummary;
  runs?: {
    definitions: DefinitionProcess;
    evaluation: Evaluation;
    reads: RunReads;
  };
};

const KEPT: KeptProcess[] = [
  {
    summary: brunchOrdersProcess,
    runs: {
      definitions: BRUNCH_ORDERS_DEFINITIONS,
      evaluation: 'rules',
      reads: BRUNCH_ORDERS_READS,
    },
  },
  {
    summary: brunchOrdersDirectProcess,
    runs: {
      definitions: BRUNCH_ORDERS_DIRECT_DEFINITIONS,
      evaluation: 'model',
      reads: BRUNCH_ORDERS_READS,
    },
  },
];

const ids = KEPT.map((kept) => kept.summary.id) as [string, ...string[]];

export const processIdSchema = z.enum(ids);

export function keptProcess(id: string): KeptProcess {
  const kept = KEPT.find((entry) => entry.summary.id === id);
  if (!kept) throw new Error(`No process ${id} is kept.`);
  return kept;
}

export const runProcessIdSchema = z.enum(
  KEPT.filter((kept) => kept.runs).map((kept) => kept.summary.id) as [
    string,
    ...string[],
  ],
);

export type RunProcess = Required<KeptProcess>;

export function runProcess(id: string): RunProcess {
  const kept = keptProcess(id);
  if (!kept.runs) throw new Error(`Runs of ${id} are not kept.`);
  return kept as RunProcess;
}

export const keptProcesses = () => KEPT;

export function processOfDefinitions(id: string): RunProcess {
  const kept = KEPT.find((entry) => entry.runs?.definitions.id === id);
  if (!kept?.runs) throw new Error(`No definitions are kept for ${id}.`);
  return kept as RunProcess;
}

export function processOfEvaluation(evaluation: Evaluation): RunProcess {
  const kept = KEPT.find((entry) => entry.runs?.evaluation === evaluation);
  if (!kept?.runs) throw new Error(`No process works by ${evaluation}.`);
  return kept as RunProcess;
}

export const rulebookProcess = () => processOfEvaluation('rules');
