import 'server-only';

import type { DraftFind, DraftRun, Found, Outcome } from './types';

export async function findStep(run: DraftFind): Promise<Outcome<Found[]>> {
  'use step';
  return (await import('./draft-work')).find(run);
}

export async function writeStep(
  run: DraftRun,
  found: Found,
  at: { index: number; of: number } | null,
  before: string | null,
): Promise<Outcome<null>> {
  'use step';
  return (await import('./draft-work')).write(run, found, at, before);
}

export async function settleDraft(
  run: DraftRun,
  end: { step: string | null; error: string | null },
): Promise<void> {
  'use step';
  await (await import('./draft-work')).end(run, end);
}
