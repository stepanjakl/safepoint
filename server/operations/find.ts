import 'server-only';

import { foundDefinitions, type Asking } from '@/lib/engine/find';
import type { KeptRead } from '@/lib/engine/records';
import type { DefinitionProcess, DefinitionSet } from '@/lib/engine/types';
import {
  runOf,
  saveSet,
  textOf,
  type RulebookAt,
} from '@/server/storage/rules/rulebooks';

export async function findDefinitions(
  owner: DefinitionProcess,
  at: RulebookAt,
  version: string,
  read: KeptRead | null,
  asking: Asking = {},
): Promise<DefinitionSet> {
  return saveSet(
    owner,
    await foundDefinitions(owner, textOf(at), version, read, asking),
    { run: runOf(at) },
  );
}
