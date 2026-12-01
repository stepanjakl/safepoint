'use client';

import {
  createStoredRecord,
  writePreferenceCookie,
} from '@/components/app-shell/stored-record';
import { PROCESS_ORDER_KEY as STORAGE_KEY } from '@/lib/shell/navigation';

const store = createStoredRecord<string[]>(
  STORAGE_KEY,
  'safepoint:process-order',
);

export function subscribeProcessOrder(notify: () => void) {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (stored !== null && !document.cookie.includes(`${STORAGE_KEY}=`)) {
      writePreferenceCookie(STORAGE_KEY, stored);
    }
  } catch {}
  return store.subscribe(notify);
}

export const readProcessOrder = store.read;

export function saveProcessOrder(order: string[]) {
  const persisted = store.save(order);
  writePreferenceCookie(STORAGE_KEY, JSON.stringify(order));
  return persisted;
}
