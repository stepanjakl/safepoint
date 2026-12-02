'use client';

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

export type Guard<T> = (value: unknown) => value is T;

export function parseStored<T>(
  guard: Guard<T>,
  value: string | null,
  fallback: T,
): T {
  try {
    const parsed: unknown = JSON.parse(value ?? 'null');
    if (guard(parsed)) return parsed;
  } catch {}
  return fallback;
}

export const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

export const recordOf =
  <T>(each: Guard<T>): Guard<Record<string, T>> =>
  (value): value is Record<string, T> =>
    isObject(value) && Object.values(value).every(each);

export const oneOf =
  <T extends string>(options: readonly T[]): Guard<T> =>
  (value): value is T =>
    typeof value === 'string' && (options as readonly string[]).includes(value);

export const isNullableText = (value: unknown): value is string | null =>
  value === null || typeof value === 'string';

export function writePreferenceCookie(name: string, value: string) {
  document.cookie = `${name}=${encodeURIComponent(value)}; path=/; max-age=31536000; samesite=lax`;
}
