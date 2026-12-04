import 'server-only';

import { cookieValue, signBody, verifiedBody } from './signed-cookie';

export const SESSION_COOKIE = 'safepoint-access';
export const SESSION_LIFETIME_SECONDS = 30 * 24 * 60 * 60;
const NAME_MAX_LENGTH = 80;

const VERSION = 1;
const KIND = 'session';
const CLOCK_SKEW_SECONDS = 60;

export type Session = { name: string; issuedAt: number };

const encoder = new TextEncoder();

export function cleanName(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const name = raw.trim();
  return name.length > 0 && name.length <= NAME_MAX_LENGTH ? name : null;
}

export async function signSession(
  name: string,
  secret: string,
  now: number = Date.now(),
): Promise<string> {
  const clean = cleanName(name);
  if (clean === null) throw new Error('A session needs a name.');
  return signBody(
    { v: VERSION, t: KIND, n: clean, i: Math.floor(now / 1000) },
    secret,
  );
}

export async function verifySession(
  value: string | null | undefined,
  secret: string,
  now: number = Date.now(),
): Promise<Session | null> {
  try {
    const body = await verifiedBody(value, secret);
    if (body === null) return null;
    const { v, t, n, i } = body;
    const name = cleanName(n);
    if (v !== VERSION || t !== KIND || name === null || name !== n) return null;
    if (typeof i !== 'number' || !Number.isInteger(i)) return null;
    const age = Math.floor(now / 1000) - i;
    if (age > SESSION_LIFETIME_SECONDS || age < -CLOCK_SKEW_SECONDS)
      return null;
    return { name, issuedAt: i };
  } catch {
    return null;
  }
}

export const readSession = (
  request: Request,
  secret: string,
  now?: number,
): Promise<Session | null> =>
  verifySession(
    cookieValue(request.headers.get('cookie'), SESSION_COOKIE),
    secret,
    now,
  );

export const sessionCookieOptions = (secure: boolean) =>
  ({
    httpOnly: true,
    secure,
    sameSite: 'lax',
    path: '/',
    maxAge: SESSION_LIFETIME_SECONDS,
  }) as const;

export async function passwordMatches(
  given: string,
  expected: string,
): Promise<boolean> {
  const [a, b] = await Promise.all(
    [given, expected].map(
      async (text) =>
        new Uint8Array(
          await crypto.subtle.digest('SHA-256', encoder.encode(text)),
        ),
    ),
  );
  let difference = 0;
  for (let index = 0; index < a!.length; index += 1)
    difference |= a![index]! ^ b![index]!;
  return difference === 0;
}
