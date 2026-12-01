import 'server-only';

import { cookies, headers } from 'next/headers';

import { isLocalDevelopment } from '@/lib/dev/dev-route';

import { accessConfig } from './config';
import { SESSION_COOKIE, verifySession } from './session';
import { VISITOR_COOKIE, verifyVisitor, visitorSecret } from './visitor';

export async function signedInAs(): Promise<string | null> {
  const config = accessConfig();
  if (config === null) return null;
  const value = (await cookies()).get(SESSION_COOKIE)?.value;
  return (await verifySession(value, config.cookieSecret))?.name ?? null;
}

export async function currentVisitor(): Promise<{
  id: string;
  name: string;
  orb: number;
} | null> {
  const host = (await headers()).get('host');
  let local = false;
  try {
    local = host !== null && isLocalDevelopment(new URL(`http://${host}`));
  } catch {
    local = false;
  }
  const secret = visitorSecret(local);
  if (secret === null) return null;
  const visitor = await verifyVisitor(
    (await cookies()).get(VISITOR_COOKIE)?.value,
    secret,
  );
  return visitor && { id: visitor.id, name: visitor.name, orb: visitor.orb };
}
