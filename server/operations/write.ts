import 'server-only';

import type { Asking } from '@/lib/engine/find';
import { settingOf, type Setting } from '@/lib/engine/checks';
import { fitting, type KeptRead } from '@/lib/engine/records';
import type { DefinitionProcess, DefinitionSet } from '@/lib/engine/types';
import {
  keeping,
  writeOnce,
  writeUntilAgreed,
  type WriteRuns,
  type Written,
} from '@/lib/engine/write';
import type { Agreement } from '@/lib/engine/types';
import {
  loadSet,
  ownerFor,
  textOf,
  updateSet,
  type RulebookAt,
} from '@/server/storage/rules/rulebooks';

const settingFor = async (
  owner: DefinitionProcess,
  at: RulebookAt,
  read: KeptRead,
  id: string,
) => {
  const text = textOf(at);
  const set = await loadSet(owner, at);
  const reading = set ? await ownerFor(owner, set) : owner;
  fitting(read, reading.subject.data);
  const definition = set?.definitions.find((d) => d.id === id);
  return set && definition
    ? settingOf(reading, text, set, read, definition)
    : null;
};

const keep = (
  at: RulebookAt,
  setting: Setting,
  written: Written,
  agreement: Agreement | null,
  note: string | null = null,
) => updateSet(setting.owner, at, keeping(setting, written, agreement, note));

export async function writeDefinition(
  owner: DefinitionProcess,
  at: RulebookAt,
  read: KeptRead,
  id: string,
  asking: Asking = {},
): Promise<DefinitionSet | null> {
  const setting = await settingFor(owner, at, read, id);
  if (!setting) return null;
  return keep(at, setting, await writeOnce(setting, asking), null);
}

export async function writeAgreed(
  owner: DefinitionProcess,
  at: RulebookAt,
  read: KeptRead,
  id: string,
  options: Asking & WriteRuns = {},
): Promise<DefinitionSet | null> {
  const setting = await settingFor(owner, at, read, id);
  if (!setting) return null;
  const { written, agreement, note } = await writeUntilAgreed(setting, options);
  return keep(at, setting, written, agreement, note);
}
