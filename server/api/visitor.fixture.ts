import { vi } from 'vitest';

import {
  VISITOR_COOKIE,
  newVisitor,
  signVisitor,
} from '@/server/access/visitor';

import { appRouter } from './root';

const VISITOR_SECRET = 'a-signing-secret-of-at-least-thirty-two-characters';

export function servePublicly() {
  vi.stubEnv('NODE_ENV', 'production');
  vi.stubEnv('SAFEPOINT_ACCESS', 'public');
  vi.stubEnv('SAFEPOINT_COOKIE_SECRET', VISITOR_SECRET);
}

export async function visitorCaller(id: string, address = '203.0.113.7') {
  const bytes = new Uint8Array(16).map((_, i) => id.charCodeAt(i) * (i + 1));
  const visitor = newVisitor(Date.now(), bytes, id);
  return appRouter.createCaller({
    request: new Request('https://safepoint.example/api/trpc', {
      headers: {
        cookie: `${VISITOR_COOKIE}=${await signVisitor(visitor, VISITOR_SECRET)}`,
        'x-real-ip': address,
      },
    }),
  });
}
