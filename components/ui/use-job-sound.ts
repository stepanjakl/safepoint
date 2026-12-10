'use client';

import { useEffect, useRef } from 'react';

import { playSound } from './sound';

const NOTICED_AFTER_MS = 5_000;

export function useJobSound(running: boolean, error: string | null) {
  const startedAt = useRef<number | null>(null);
  useEffect(() => {
    if (running) {
      startedAt.current ??= performance.now();
      return;
    }
    const started = startedAt.current;
    startedAt.current = null;
    if (started === null) return;
    if (error) playSound('failed');
    else if (document.hidden || performance.now() - started >= NOTICED_AFTER_MS)
      playSound('done');
  }, [running, error]);
}
