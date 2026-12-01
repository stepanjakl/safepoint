import type { DataShape } from './subject';
import { interpretCell, type FieldType } from '@/lib/sheets/field-types';

import type { KeptRead } from './records';
import { profileFingerprint } from './fingerprint';
import type {
  DataProfile,
  DefinitionProcess,
  DefinitionSet,
  ProfileColumn,
} from './types';

export const declaredType = (
  data: DataShape,
  header: string,
  path: string = header,
): FieldType | undefined => data.types[path] ?? data.types[header];

const blank = (raw: unknown) => raw === undefined || raw === null || raw === '';
const words = (name: string) => name.replaceAll('_', ' ');

function inferred(cells: unknown[]): FieldType | null {
  if (!cells.length) return null;
  const all = (type: FieldType) =>
    cells.every((raw) => !interpretCell(raw, type, false).issue);
  if (all({ kind: 'whole_number' })) return { kind: 'whole_number' };
  if (all({ kind: 'decimal' })) return { kind: 'decimal' };
  if (cells.every((raw) => typeof raw === 'boolean')) return { kind: 'yes_no' };
  return { kind: 'text' };
}

const withId = (profile: Omit<DataProfile, 'id'>): DataProfile => ({
  id: profileFingerprint(profile),
  ...profile,
});

export function profileOf(read: KeptRead, data: DataShape): DataProfile {
  const seen = new Map<
    string,
    { name: string; label: string; cells: unknown[]; blanks: boolean }
  >();
  const take = (tabName: string, key: string, prefix: string) => {
    const tab = read.tabs.find((t) => t.name === tabName);
    const [header = [], ...body] = tab?.values ?? [];
    const names = header.map((h) => String(h));
    const at = names.indexOf(key);
    if (at < 0) return;
    names.forEach((name, i) => {
      const column = `${prefix}${name}`;
      const entry = seen.get(column) ?? {
        name,
        label: words(prefix ? `${prefix.slice(0, -1)} ${name}` : name),
        cells: [],
        blanks: false,
      };
      for (const row of body) {
        if (blank(row[at])) continue;
        if (blank(row[i])) entry.blanks = true;
        else entry.cells.push(row[i]);
      }
      seen.set(column, entry);
    });
  };
  for (const tab of data.records.tabs) take(tab, data.records.key, '');
  for (const lookup of data.lookups)
    take(lookup.tab, lookup.key, `${lookup.as}.`);
  const columns: ProfileColumn[] = [...seen].map(([column, entry]) => {
    const declared = declaredType(data, entry.name, column) ?? null;
    return {
      column,
      type: declared ?? inferred(entry.cells),
      origin: declared ? 'declared' : 'inferred',
      label: entry.label,
      blanksSeen: entry.blanks,
      blank: null,
    };
  });
  return withId({ readId: read.id, confirmedAt: null, columns });
}

export function celTypeOf(
  type: FieldType,
): 'int' | 'double' | 'bool' | 'string' {
  switch (type.kind) {
    case 'whole_number':
    case 'money':
    case 'weekday':
    case 'time_of_day':
    case 'date':
    case 'datetime':
      return 'int';
    case 'decimal':
    case 'percent':
      return 'double';
    case 'yes_no':
      return 'bool';
    case 'key':
    case 'text':
    case 'one_of':
      return 'string';
  }
}

export const confirmProfile = (
  profile: DataProfile,
  at: string = new Date().toISOString(),
): DataProfile => {
  return withId({
    readId: profile.readId,
    confirmedAt: at,
    columns: profile.columns,
  });
};

function changed(
  profile: DataProfile,
  column: string,
  change: (entry: ProfileColumn) => ProfileColumn,
): DataProfile {
  const entry = profile.columns.find((c) => c.column === column);
  if (!entry) throw new Error(`The data profile has no ${column} column.`);
  const next = change(entry);
  if (JSON.stringify(next) === JSON.stringify(entry)) return profile;
  return withId({
    readId: profile.readId,
    confirmedAt: null,
    columns: profile.columns.map((c) => (c === entry ? next : c)),
  });
}

export const setColumnType = (
  profile: DataProfile,
  column: string,
  type: FieldType,
) =>
  changed(profile, column, (entry) => {
    if (entry.origin === 'declared')
      throw new Error(
        `The ${column} column's type is declared by the process, so it is changed there.`,
      );
    return JSON.stringify(entry.type) === JSON.stringify(type)
      ? entry
      : { ...entry, type, origin: 'person' };
  });

export const setColumnLabel = (
  profile: DataProfile,
  column: string,
  label: string,
) => {
  const words = label.trim();
  if (!words) throw new Error('A column needs words to be called by.');
  return changed(profile, column, (entry) => ({ ...entry, label: words }));
};

export const setColumnBlank = (
  profile: DataProfile,
  column: string,
  blank: ProfileColumn['blank'],
) => changed(profile, column, (entry) => ({ ...entry, blank }));

const baseOf = new WeakMap<DefinitionProcess, DefinitionProcess>();
const profiled = new WeakMap<
  DefinitionProcess,
  Map<string, DefinitionProcess>
>();

export function withProfile(
  owner: DefinitionProcess,
  profile: DataProfile | null,
): DefinitionProcess {
  const base = baseOf.get(owner) ?? owner;
  if (!profile) return base;
  let byId = profiled.get(base);
  if (!byId) profiled.set(base, (byId = new Map()));
  let made = byId.get(profile.id);
  if (!made) {
    made = {
      ...base,
      subject: {
        ...base.subject,
        data: { ...base.subject.data, profile },
      },
    };
    baseOf.set(made, base);
    byId.set(profile.id, made);
  }
  return made;
}

export function profiledFor(
  owner: DefinitionProcess,
  set: DefinitionSet,
): DefinitionProcess {
  if (!set.profileId) return withProfile(owner, null);
  if (owner.subject.data.profile?.id === set.profileId) return owner;
  throw new Error(
    `These rules were drafted on data profile ${set.profileId}, which was not loaded for them.`,
  );
}
