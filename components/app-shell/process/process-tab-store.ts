'use client';

import { useCallback, useSyncExternalStore } from 'react';
import { PROCESS_TAB_KEY as STORAGE_KEY } from '@/lib/shell/navigation';
import {
  createStoredRecord,
  oneOf,
  parseStored,
  recordOf,
  writePreferenceCookie,
} from '../stored-record';

export const PROCESS_TABS = [
  'runs',
  'instructions',
  'rules',
  'inputs',
  'outputs',
  'settings',
] as const;

export type ProcessTab = (typeof PROCESS_TABS)[number];

const isTabs = recordOf(oneOf(PROCESS_TABS));
const store = createStoredRecord<Record<string, ProcessTab>>(
  STORAGE_KEY,
  'safepoint:process-tab',
);
const parse = (value: string | null) => parseStored(isTabs, value, {});

function subscribe(notify: () => void) {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (stored !== null && !document.cookie.includes(`${STORAGE_KEY}=`)) {
      writePreferenceCookie(STORAGE_KEY, stored);
    }
  } catch {}
  return store.subscribe(notify);
}

export function useProcessTab(processId: string, saved: string | null) {
  const raw = useSyncExternalStore(subscribe, store.read, () => saved);
  const tab = parse(raw)[processId] ?? 'runs';
  const setTab = useCallback(
    (next: ProcessTab) => {
      const record = { ...parse(store.read()), [processId]: next };
      store.save(record);
      writePreferenceCookie(STORAGE_KEY, JSON.stringify(record));
    },
    [processId],
  );
  const resetTab = useCallback(() => {
    const record = parse(store.read());
    if (!(processId in record)) return;
    const rest = Object.fromEntries(
      Object.entries(record).filter(([id]) => id !== processId),
    );
    store.save(rest);
    writePreferenceCookie(STORAGE_KEY, JSON.stringify(rest));
  }, [processId]);
  return [tab, setTab, resetTab] as const;
}
