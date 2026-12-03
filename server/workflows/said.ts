import 'server-only';

import { failureLine } from '@/server/storage/failures';

export function said(error: unknown): string {
  const message =
    typeof error === 'object' && error !== null && 'message' in error
      ? String(error.message)
      : '';
  return failureLine(
    message.replace(/^Step "[^"]*" failed after \d+ retries: /, ''),
  );
}
