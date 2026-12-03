'use client';

import { LazyMotion } from 'motion/react';
import type { ReactNode } from 'react';

const animationFeatures = () =>
  import('./animation-features').then((features) => features.default);

export function DeferredMotionFeatures({ children }: { children: ReactNode }) {
  return <LazyMotion features={animationFeatures}>{children}</LazyMotion>;
}
