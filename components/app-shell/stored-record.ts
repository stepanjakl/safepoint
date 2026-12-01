'use client';

import type { z } from 'zod';

export function createStoredRecord<T>(key: string, event: string) {
  let temporary: string | null = null;
  return {
    read(): string | null {
      if (temporary !== null) return temporary;
      try {
        return localStorage.getItem(key);
      } catch {
        return null;
      }
    },
    server: (): string | null => null,
    subscribe(notify: () => void) {
      const onStorage = (change: StorageEvent) => {
        if (change.key === key || change.key === null) notify();
      };
      window.addEventListener('storage', onStorage);
      window.addEventListener(event, notify);
      return () => {
        window.removeEventListener('storage', onStorage);
        window.removeEventListener(event, notify);
      };
    },
    save(value: T): boolean {
      const serialized = JSON.stringify(value);
      let persisted = true;
      try {
        localStorage.setItem(key, serialized);
        temporary = null;
      } catch {
        temporary = serialized;
        persisted = false;
      }
      window.dispatchEvent(new Event(event));
      return persisted;
    },
  };
}

export function parseStored<T>(
  schema: z.ZodType<T>,
  value: string | null,
  fallback: T,
): T {
  try {
    const parsed = schema.safeParse(JSON.parse(value ?? 'null'));
    if (parsed.success) return parsed.data;
  } catch {}
  return fallback;
}

export function writePreferenceCookie(name: string, value: string) {
  document.cookie = `${name}=${encodeURIComponent(value)}; path=/; max-age=31536000; samesite=lax`;
}
