import 'server-only';

export const SERVER_FAULT = 'Something went wrong on the server. Try again.';

const DATABASE_FAILURE = /^Failed query: /;

function messageOf(error: unknown): string {
  if (typeof error === 'string') return error;
  if (typeof error === 'object' && error !== null && 'message' in error)
    return String(error.message);
  return '';
}

export function failureLine(error: unknown, otherwise = 'Failed.'): string {
  const line = messageOf(error).split('\n')[0] ?? '';
  if (DATABASE_FAILURE.test(line)) return SERVER_FAULT;
  return line || otherwise;
}

export function violatesForeignKey(error: unknown, constraint: string) {
  const cause = (error as { cause?: { code?: string; constraint?: string } })
    ?.cause;
  return (
    cause?.code === '23503' &&
    (cause.constraint === constraint ||
      messageOf(cause).includes(`"${constraint}"`))
  );
}

export function serviceReason(error: string | null): string | null {
  if (!error?.trim()) return null;
  let said = error;
  try {
    const parsed = JSON.parse(error) as { error?: { message?: unknown } };
    if (typeof parsed.error?.message === 'string') said = parsed.error.message;
  } catch {}
  said = said.trim().split('\n')[0]!;
  return /[.!?]$/.test(said) ? said : `${said}.`;
}
