import 'server-only';

import type { Resolve } from '@/lib/engine/calls';

const server = globalThis as { safepointStandIns?: Map<string, Resolve> };

export function holdStandIns(holder: string, resolve: Resolve) {
  if (!process.env.VITEST)
    throw new Error('Only a test hands a job its models.');
  (server.safepointStandIns ??= new Map()).set(holder, resolve);
}

export const standInsFor = (holder: string): Resolve | undefined =>
  server.safepointStandIns?.get(holder);
