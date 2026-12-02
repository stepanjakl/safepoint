'use client';

import { useMemo, useSyncExternalStore } from 'react';
import { createStoredRecord, parseStored, recordOf } from '../stored-record';

type Names = Record<string, string>;
const isNames = recordOf(
  (value): value is string => typeof value === 'string' && value.length > 0,
);
const store = createStoredRecord<Names>(
  'safepoint.process-names.v1',
  'safepoint:process-names',
);
const parse = (value: string | null) => parseStored(isNames, value, {});

export const PROCESS_NAME_MAX = 80;

export function useProcessNames(): Names {
  const raw = useSyncExternalStore(store.subscribe, store.read, store.server);
  return useMemo(() => parse(raw), [raw]);
}

export function useProcessName(processId: string, fallback: string) {
  const names = useProcessNames();
  return {
    name: names[processId] ?? fallback,
    rename: (next: string) => {
      const name = next.trim().slice(0, PROCESS_NAME_MAX);
      if (!name) return;
      const names = parse(store.read());
      delete names[processId];
      store.save(name === fallback ? names : { ...names, [processId]: name });
    },
  };
}
