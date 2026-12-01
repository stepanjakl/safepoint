'use client';

import { useEffect } from 'react';

export function EdgeLabPixelRatio({ target }: { target: string }) {
  useEffect(() => {
    const root = document.querySelector<HTMLElement>(target);
    if (!root) return;
    let query: MediaQueryList | null = null;
    const apply = () => {
      root.style.setProperty('--lab-dp', `${1 / window.devicePixelRatio}px`);
      query?.removeEventListener('change', apply);
      query = window.matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
      query.addEventListener('change', apply);
    };
    apply();
    return () => query?.removeEventListener('change', apply);
  }, [target]);
  return null;
}
