'use client';

import { TRPCClientError } from '@trpc/client';
import { useCallback, useState, type ReactNode } from 'react';

import { Button } from '@/components/ui/button';
import { Loader } from '@/components/ui/loader';
import { useLoader } from '@/components/ui/working-mark';

export type TrialState<T> =
  | { kind: 'idle' }
  | { kind: 'running'; startedAt: number }
  | {
      kind: 'done';
      body: T;
      elapsedMs: number;
      finishedAt: string;
      status: number;
    }
  | {
      kind: 'failed';
      message: string;
      elapsedMs: number;
      status: number | null;
    };

export function useMutationTrial<T, V>(mutate: (variables: V) => Promise<T>) {
  const [state, setState] = useState<TrialState<T | null>>({ kind: 'idle' });
  const run = useCallback(
    async (variables: V): Promise<T | null> => {
      const startedAt = performance.now();
      setState({ kind: 'running', startedAt });
      const elapsedMs = () => Math.round(performance.now() - startedAt);
      try {
        const body = await mutate(variables);
        setState({
          kind: 'done',
          body,
          status: 200,
          elapsedMs: elapsedMs(),
          finishedAt: new Date().toISOString(),
        });
        return body;
      } catch (error) {
        const status =
          error instanceof TRPCClientError &&
          typeof error.data?.httpStatus === 'number'
            ? (error.data.httpStatus as number)
            : null;
        setState(
          status === null
            ? {
                kind: 'failed',
                message:
                  error instanceof Error
                    ? error.message
                    : 'The request failed.',
                status: null,
                elapsedMs: elapsedMs(),
              }
            : {
                kind: 'done',
                body: null,
                status,
                elapsedMs: elapsedMs(),
                finishedAt: new Date().toISOString(),
              },
        );
        return null;
      }
    },
    [mutate],
  );
  return { state, run };
}

export const saidBy = (error: unknown): string | null =>
  error instanceof TRPCClientError && error.data ? error.message : null;

export function TrialControl({
  label,
  runningLabel,
  state,
  onRun,
  summary,
  blocked = null,
  idle = 'Not run yet.',
  variant = 'primary',
}: {
  idle?: string;
  variant?: 'primary' | 'secondary';
  label: string;
  runningLabel: string;
  state: TrialState<unknown>;
  onRun: () => void;
  summary: string | null;
  blocked?: string | null;
}) {
  const running = state.kind === 'running';
  const loader = useLoader(running);
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Button
        variant={variant}
        onPress={onRun}
        isDisabled={running || blocked !== null}
      >
        {state.kind === 'idle' || running ? label : `${label} again`}
      </Button>
      <p role="status" className="text-meta text-muted min-w-0">
        {loader.phase ? (
          <Loader phase={loader.phase} label={runningLabel} announce={false} />
        ) : blocked !== null ? (
          blocked
        ) : state.kind === 'failed' ? (
          `Failed after ${state.elapsedMs} ms: ${state.message}`
        ) : state.kind === 'done' ? (
          `${summary ?? 'Finished'} · ${state.elapsedMs} ms round trip · ${clock(state.finishedAt)}`
        ) : (
          idle
        )}
      </p>
    </div>
  );
}

export function Outcome({ children }: { children: ReactNode }) {
  return (
    <div className="text-body flex flex-wrap items-center gap-x-2 gap-y-1.5">
      {children}
    </div>
  );
}

export function Lede({ children }: { children: ReactNode }) {
  return <p className="text-dense text-muted max-w-prose">{children}</p>;
}

export function Code({ children }: { children: ReactNode }) {
  return (
    <code className="value text-meta bg-surface-inset rounded-control px-1">
      {children}
    </code>
  );
}

function clock(iso: string) {
  return new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    timeZone: 'Europe/London',
  }).format(new Date(iso));
}

export function dateTime(iso: string) {
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Europe/London',
  }).format(new Date(iso));
}

export const plural = (count: number, one: string, many = `${one}s`) =>
  `${count} ${count === 1 ? one : many}`;
