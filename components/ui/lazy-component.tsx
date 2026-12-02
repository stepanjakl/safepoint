'use client';

import dynamic from 'next/dynamic';
import { createElement, useState, type ComponentType } from 'react';

export function lazyComponent<Props extends object>(
  load: () => Promise<ComponentType<Props>>,
) {
  let loaded: ComponentType<Props> | null = null;
  let loading: Promise<ComponentType<Props>> | null = null;
  const preload = () =>
    (loading ??= load().then((component) => (loaded = component)));
  const Dynamic = dynamic(preload, { loading: () => null });

  function Lazy(props: Props) {
    const [ready] = useState(() => loaded);
    return createElement((ready ?? Dynamic) as ComponentType<Props>, props);
  }
  return Object.assign(Lazy, { preload });
}

export function whenIdle(task: () => void) {
  if (typeof requestIdleCallback === 'function') {
    const id = requestIdleCallback(task, { timeout: 2000 });
    return () => cancelIdleCallback(id);
  }
  const id = setTimeout(task, 500);
  return () => clearTimeout(id);
}
