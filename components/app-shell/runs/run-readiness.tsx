'use client';

import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';

export const RunReadiness = createContext<{
  report: (ready: boolean) => void;
  shown: boolean;
}>({
  report: () => {},
  shown: true,
});

export function useRunShown() {
  return useContext(RunReadiness).shown;
}

function useRunReady(ready: boolean) {
  const { report } = useContext(RunReadiness);
  const drawn = useRef(false);
  useLayoutEffect(() => {
    if (ready && drawn.current) {
      report(true);
      return;
    }
    report(false);
    if (!ready) return;
    let second = 0;
    const first = requestAnimationFrame(() => {
      second = requestAnimationFrame(() => {
        drawn.current = true;
        report(true);
      });
    });
    return () => {
      cancelAnimationFrame(first);
      cancelAnimationFrame(second);
    };
  }, [ready, report]);
}

const RESTORE_PATIENCE_MS = 8_000;

export function useRunRestoration(readId: string | null) {
  const [phase, setPhase] = useState<'new' | 'restoring' | 'restored'>(() =>
    readId ? 'restoring' : 'new',
  );
  const restoring = phase === 'restoring';
  useEffect(() => {
    if (!restoring) return;
    const patience = setTimeout(
      () => setPhase('restored'),
      RESTORE_PATIENCE_MS,
    );
    return () => clearTimeout(patience);
  }, [restoring]);
  useRunReady(!restoring);
  return {
    restoring,
    reopened: phase !== 'new',
    finishRestoring: () => setPhase('restored'),
  };
}

export function useStepReady(
  ready: boolean,
  onReadyChange?: (ready: boolean) => void,
) {
  useEffect(() => onReadyChange?.(ready), [ready, onReadyChange]);
}

export function settledOnce(query: {
  data: unknown;
  isFetched: boolean;
  isFetching: boolean;
}) {
  return query.data !== undefined || (query.isFetched && !query.isFetching);
}

export const JUST_ASKED_MS = 2_000;

export const JOB_POLL_MS = 2_000;
