const LOOPBACK = new Set(['localhost', '127.0.0.1', '[::1]']);

type Refusal = { status: 404 | 403; message: string };

export function isLocalDevelopment(url: URL): boolean {
  return process.env.NODE_ENV === 'development' && LOOPBACK.has(url.hostname);
}

export function crossOriginRefusal(
  request: Request,
  { allowDevHost = false } = {},
): Refusal | null {
  const url = new URL(request.url);
  const hostname = process.env.SAFEPOINT_DEV_HOST;
  const devHost = url.port ? `${hostname}:${url.port}` : hostname;
  const requestOrigin =
    allowDevHost &&
    hostname &&
    isLocalDevelopment(url) &&
    request.headers.get('host') === devHost
      ? `${url.protocol}//${devHost}`
      : url.origin;
  const origin = request.headers.get('origin');
  return origin !== null && origin !== requestOrigin
    ? { status: 403, message: 'Cross-origin request rejected.' }
    : null;
}

export function localDevelopmentRefusal(
  request: Request,
  options?: { allowDevHost?: boolean },
): Refusal | null {
  if (!isLocalDevelopment(new URL(request.url)))
    return { status: 404, message: 'Not found.' };
  return crossOriginRefusal(request, options);
}

export function gateApplies(url: URL): boolean {
  return process.env.SAFEPOINT_GATE === '1' || !isLocalDevelopment(url);
}

export function rejectUnlessLocalDevelopment(
  request: Request,
): Response | null {
  const refusal = localDevelopmentRefusal(request);
  return (
    refusal &&
    Response.json(
      { kind: 'error', message: refusal.message },
      { status: refusal.status },
    )
  );
}
