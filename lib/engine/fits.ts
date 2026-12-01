import { scopeOf, settingOf } from './checks';
import { checkFormula } from './formulas';
import { profiledFor } from './profile';
import type { KeptRead } from './records';
import { fingerprintOf } from './fingerprint';
import { complete, type DefinitionProcess, type DefinitionSet } from './types';

export type Misfit = { id: string; name: string; problem: string };

export function fitsRead(
  owner: DefinitionProcess,
  text: string,
  set: DefinitionSet,
  read: KeptRead,
): Misfit[] {
  owner = profiledFor(owner, set);
  return set.definitions.flatMap((definition) => {
    if (!definition.approvedAt || !definition.formula) return [];
    const problem = checkFormula(
      read,
      owner.subject,
      scopeOf(settingOf(owner, text, set, read, definition), definition),
      definition.result,
      definition.formula,
    );
    return problem
      ? [{ id: definition.id, name: definition.name, problem }]
      : [];
  });
}

export type Stale = {
  rulebook: string;
  problems: Misfit[];
  current: string | null;
};

export function staleness(
  owner: DefinitionProcess,
  text: string,
  set: DefinitionSet,
  current: DefinitionSet,
  read: KeptRead,
): Stale | null {
  const problems = fitsRead(owner, text, set, read);
  if (!problems.length) return null;
  const movable =
    current !== set &&
    fingerprintOf(current) !== fingerprintOf(set) &&
    complete(current) &&
    (!current.profileId ||
      current.profileId === owner.subject.data.profile?.id) &&
    !fitsRead(owner, text, current, read).length;
  return {
    rulebook: fingerprintOf(set),
    problems,
    current: movable ? fingerprintOf(current) : null,
  };
}
