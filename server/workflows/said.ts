export function said(error: unknown): string {
  const message =
    typeof error === 'object' && error !== null && 'message' in error
      ? String(error.message)
      : '';
  const own = message.replace(/^Step "[^"]*" failed after \d+ retries: /, '');
  return own.split('\n')[0] || 'Failed.';
}
