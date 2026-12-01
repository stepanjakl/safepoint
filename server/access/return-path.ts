import 'server-only';

export const GATE_PATH = '/access';
export const RETURN_PARAM = 'next';

const HOME = '/';
const MAX_LENGTH = 2048;
const BASE = 'http://safepoint.invalid';

export function safeReturnPath(raw: string | null | undefined): string {
  if (typeof raw !== 'string' || raw.length === 0 || raw.length > MAX_LENGTH)
    return HOME;
  if (!raw.startsWith('/') || raw.startsWith('//') || raw.startsWith('/\\'))
    return HOME;
  if (/[\u0000-\u001f\u007f\\]/.test(raw)) return HOME;
  let parsed: URL;
  try {
    parsed = new URL(raw, BASE);
  } catch {
    return HOME;
  }
  if (parsed.origin !== BASE) return HOME;
  if (
    parsed.pathname === GATE_PATH ||
    parsed.pathname.startsWith(`${GATE_PATH}/`)
  )
    return HOME;
  return `${parsed.pathname}${parsed.search}`;
}

export function gateLocation(target: string): string {
  const safe = safeReturnPath(target);
  return safe === HOME
    ? GATE_PATH
    : `${GATE_PATH}?${RETURN_PARAM}=${encodeURIComponent(safe)}`;
}
