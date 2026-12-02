'use client';

import { useSyncExternalStore } from 'react';

const QUERY = '(prefers-reduced-motion: reduce)';

function subscribe(notify: () => void) {
  const query = matchMedia(QUERY);
  query.addEventListener('change', notify);
  return () => query.removeEventListener('change', notify);
}

const reducedNow = () => matchMedia(QUERY).matches;
const reducedOnServer = () => false;

export function useReducedMotion(): boolean {
  return useSyncExternalStore(subscribe, reducedNow, reducedOnServer);
}
