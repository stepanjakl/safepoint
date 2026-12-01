import 'server-only';

export function sharedRulesLocked(
  open: boolean,
  env: Partial<Record<string, string>> = process.env,
): boolean {
  return open && env.SAFEPOINT_PUBLIC_RULES !== 'open';
}

export const SHARED_INSTRUCTIONS_LOCKED =
  'In this public demo the instructions are fixed. A run can add a note of its own when it starts.';
