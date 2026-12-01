'use client';

import { useMemo, useSyncExternalStore } from 'react';
import { z } from 'zod';
import { createStoredRecord, parseStored } from '../stored-record';

const schema = z.record(z.string(), z.string().min(1));
type Names = z.infer<typeof schema>;
const store = createStoredRecord<Names>(
  'safepoint.process-names.v1',
  'safepoint:process-names',
);
const parse = (value: string | null) => parseStored(schema, value, {});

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
