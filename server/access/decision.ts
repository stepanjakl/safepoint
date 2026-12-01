import 'server-only';

import { gateApplies } from '@/lib/dev/dev-route';

import { accessConfig, NOT_CONFIGURED_MESSAGE, publicAccess } from './config';
import { GATE_PATH, gateLocation } from './return-path';
import { readSession } from './session';

export type AccessDecision =
  | { kind: 'pass' }
  | { kind: 'sign-in'; location: string }
  | { kind: 'unauthorized' }
  | { kind: 'unconfigured'; message: string };

const OPEN_PREFIXES = ['/_next/', '/.well-known/workflow/'];
const OPEN_PATHS = ['/icon.svg'];

export const isOpen = (pathname: string) =>
  OPEN_PATHS.includes(pathname) ||
  OPEN_PREFIXES.some((prefix) => pathname.startsWith(prefix));

export const isApi = (pathname: string) =>
  pathname === '/api' || pathname.startsWith('/api/');

export async function decideAccess(request: Request): Promise<AccessDecision> {
  const url = new URL(request.url);
  if (!gateApplies(url) || isOpen(url.pathname)) return { kind: 'pass' };

  const open = publicAccess();
  if (open === 'public') return { kind: 'pass' };
  if (open === 'unconfigured')
    return { kind: 'unconfigured', message: NOT_CONFIGURED_MESSAGE };

  const config = accessConfig();
  if (config === null)
    return { kind: 'unconfigured', message: NOT_CONFIGURED_MESSAGE };

  if (url.pathname === GATE_PATH || url.pathname.startsWith(`${GATE_PATH}/`))
    return { kind: 'pass' };

  if (await readSession(request, config.cookieSecret)) return { kind: 'pass' };

  return isApi(url.pathname)
    ? { kind: 'unauthorized' }
    : { kind: 'sign-in', location: gateLocation(url.pathname + url.search) };
}
