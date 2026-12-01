'use client';

import { useSyncExternalStore } from 'react';

import { Button } from '@/components/ui/button';

import { THEME_KEY } from './theme-script';

type Theme = 'light' | 'dark';

function subscribe(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-theme'],
  });
  return () => observer.disconnect();
}

const read = (): Theme =>
  document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';

export function ThemeToggle() {
  const theme = useSyncExternalStore<Theme>(subscribe, read, () => 'light');

  if (process.env.NODE_ENV === 'development') return null;

  const next: Theme = theme === 'dark' ? 'light' : 'dark';
  return (
    <Button
      size="small"
      onPress={() => {
        document.documentElement.dataset.theme = next;
        try {
          localStorage.setItem(THEME_KEY, next);
        } catch {}
      }}
    >
      {next === 'dark' ? 'Dark theme' : 'Light theme'}
    </Button>
  );
}
