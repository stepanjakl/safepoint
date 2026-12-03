import { TRPCClientError } from '@trpc/client';

const NO_ANSWER = 'The server did not answer. Try again.';
const SERVER_FAULT = 'Something went wrong on the server. Try again.';

const UNEXPLAINED = new Set(['', 'Internal server error']);

export function failureText(error: unknown): string {
  if (!(error instanceof TRPCClientError) || !error.data) return NO_ANSWER;
  return UNEXPLAINED.has(error.message) ? SERVER_FAULT : error.message;
}
