'use client';

import { createStoredRecord, isObject, parseStored } from './stored-record';

export type SidebarPreferences = { width: number | null; collapsed: boolean };

const isPreferences = (value: unknown): value is SidebarPreferences =>
  isObject(value) &&
  (value.width === null ||
    (typeof value.width === 'number' &&
      Number.isFinite(value.width) &&
      value.width > 0)) &&
  typeof value.collapsed === 'boolean';
const store = createStoredRecord<SidebarPreferences>(
  'safepoint.sidebar.v1',
  'safepoint:sidebar',
);

export function parseSidebarPreferences(
  value: string | null,
  fallback: SidebarPreferences = { width: null, collapsed: false },
): SidebarPreferences {
  return parseStored(isPreferences, value, fallback);
}

export const readSidebarPreferences = store.read;
export const serverSidebarPreferences = store.server;
export const subscribeSidebarPreferences = store.subscribe;
export const saveSidebarPreferences = (preferences: SidebarPreferences) => {
  store.save(preferences);
};
