import 'server-only';

import { randomUUID } from 'node:crypto';

export type RunStatus =
  'pending' | 'running' | 'completed' | 'failed' | 'cancelled' | 'gone';

type Workflow<A extends unknown[]> = (...args: A) => Promise<unknown>;

export type Runner = {
  start<A extends unknown[]>(
    workflow: Workflow<A>,
    args: A,
    token: string,
  ): Promise<{ runId: string; started: boolean }>;
  status(runId: string): Promise<RunStatus>;
};

const workflows: Runner = {
  async start(workflow, args, token) {
    const { start } = await import('workflow/api');
    const { HookConflictError } = await import('workflow/errors');
    try {
      const run = await start(workflow, args, {
        experimental_hook: { token },
      });
      return { runId: run.runId, started: true };
    } catch (error) {
      if (HookConflictError.is(error) && error.conflictingRunId)
        return { runId: error.conflictingRunId, started: false };
      throw error;
    }
  },
  async status(runId) {
    const { getRun } = await import('workflow/api');
    const { WorkflowRunNotFoundError } = await import('workflow/errors');
    try {
      return await getRun(runId).status;
    } catch (error) {
      if (WorkflowRunNotFoundError.is(error)) return 'gone';
      throw error;
    }
  },
};

const server = globalThis as {
  safepointRunsInTests?: Map<string, RunStatus>;
  safepointTokensInTests?: Map<string, string>;
};

const inProcess: Runner = {
  async start(workflow, args, token) {
    const runs = (server.safepointRunsInTests ??= new Map());
    const tokens = (server.safepointTokensInTests ??= new Map());
    const owner = tokens.get(token);
    if (owner && runs.get(owner) === 'running')
      return { runId: owner, started: false };
    const runId = `in-process-${randomUUID()}`;
    runs.set(runId, 'running');
    tokens.set(token, runId);
    void workflow(...args).then(
      () => runs.set(runId, 'completed'),
      () => runs.set(runId, 'failed'),
    );
    return { runId, started: true };
  },
  async status(runId) {
    return server.safepointRunsInTests?.get(runId) ?? 'gone';
  },
};

export const runner = (): Runner =>
  process.env.VITEST ? inProcess : workflows;
