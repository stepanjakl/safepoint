import 'server-only';

const MIN_ACCESS_KEY_LENGTH = 16;
const MIN_COOKIE_SECRET_LENGTH = 32;

export type AccessConfig = { accessKey: string; cookieSecret: string };

export function accessConfig(
  env: Partial<Record<string, string>> = process.env,
): AccessConfig | null {
  const accessKey = env.SAFEPOINT_ACCESS_KEY ?? '';
  const cookieSecret = env.SAFEPOINT_COOKIE_SECRET ?? '';
  return accessKey.length >= MIN_ACCESS_KEY_LENGTH &&
    cookieSecret.length >= MIN_COOKIE_SECRET_LENGTH
    ? { accessKey, cookieSecret }
    : null;
}

export const NOT_CONFIGURED_MESSAGE = 'This deployment is not configured.';

export function publicAccess(
  env: Partial<Record<string, string>> = process.env,
): 'public' | 'unconfigured' | null {
  if (env.SAFEPOINT_ACCESS !== 'public') return null;
  return (env.SAFEPOINT_COOKIE_SECRET ?? '').length >= MIN_COOKIE_SECRET_LENGTH
    ? 'public'
    : 'unconfigured';
}
