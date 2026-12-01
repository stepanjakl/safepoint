import 'server-only';

import { staleness, type Stale } from '@/lib/engine/fits';
import { noRules } from '@/lib/engine/fingerprint';
import type { KeptRead } from '@/lib/engine/records';
import type { DefinitionProcess, DefinitionSet } from '@/lib/engine/types';
import type { RunProcess } from '@/server/operations/kept-processes';
import {
  loadRevision,
  loadSet,
  ownerFor,
  textOf,
  type RulebookAt,
} from '@/server/storage/rules/rulebooks';

export async function rulebookFor(
  { summary, runs }: RunProcess,
  at: RulebookAt,
  rulebook: string | undefined,
  read: KeptRead,
): Promise<{
  owner: DefinitionProcess;
  set: DefinitionSet;
  current: DefinitionSet;
  pinned: boolean;
  stale: Stale | null;
  published: string;
}> {
  const { definitions, evaluation } = runs;
  const text = textOf(at);
  if (evaluation === 'model') {
    const set = noRules(text);
    return {
      owner: definitions,
      set,
      current: set,
      pinned: false,
      stale: null,
      published: summary.instructions.text,
    };
  }
  const current = await loadSet(definitions, at);
  if (!current) throw new Error('No rules are kept for these instructions.');
  const revision = rulebook
    ? await loadRevision(definitions, text, rulebook)
    : null;
  const set = revision ?? current;
  const owner = await ownerFor(definitions, set);
  return {
    owner,
    set,
    current,
    pinned: revision !== null,
    stale: staleness(owner, text, set, current, read),
    published: summary.instructions.text,
  };
}
