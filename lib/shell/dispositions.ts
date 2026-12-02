export const DISPOSITIONS = [
  'blocked',
  'needs_decision',
  'deferred',
  'will_apply',
] as const;

export type Disposition = (typeof DISPOSITIONS)[number];
