import { createHash } from 'node:crypto';

import type { DataProfile, DefinitionSet } from './types';

export const hashOf = (text: string) =>
  createHash('sha256').update(text).digest('hex').slice(0, 12);

export const fingerprintOf = (set: DefinitionSet) => {
  const accepted = set.definitions
    .filter((d) => d.approvedAt)
    .map((d) => [d.id, d.formula, d.constants, d.groups, d.approvedAt]);
  const reads = {
    ...(set.profileId ? { profile: set.profileId } : {}),
    ...(set.acceptedKeys ? { keys: set.acceptedKeys } : {}),
  };
  return hashOf(
    JSON.stringify(
      Object.keys(reads).length ? { ...reads, accepted } : accepted,
    ),
  );
};

export const profileFingerprint = (profile: Omit<DataProfile, 'id'>) =>
  hashOf(
    JSON.stringify([profile.readId, profile.confirmedAt, profile.columns]),
  );

export const noRules = (text: string): DefinitionSet => ({
  hash: hashOf(text),
  version: '',
  intent: '',
  intentConfirmedAt: null,
  readId: null,
  foundAt: '',
  model: '',
  definitions: [],
});
