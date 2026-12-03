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
