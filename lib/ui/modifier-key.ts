'use client';

import { useSyncExternalStore } from 'react';

const subscribeNothing = () => () => {};
type Modifier = '⌘' | 'Ctrl';
const serverModifierKey = (): Modifier => '⌘';
const readModifierKey = (): Modifier =>
  /mac|iphone|ipad|ipod/i.test(
    (navigator as Navigator & { userAgentData?: { platform?: string } })
      .userAgentData?.platform ??
      navigator.platform ??
      '',
  )
    ? '⌘'
    : 'Ctrl';

export function useModifierKey(): Modifier {
  return useSyncExternalStore(
    subscribeNothing,
    readModifierKey,
    serverModifierKey,
  );
}
