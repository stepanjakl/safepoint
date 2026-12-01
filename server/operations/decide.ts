import 'server-only';

import {
  dependentsOf,
  differencesBetween,
  review,
  settingOf,
  type Draft,
} from '@/lib/engine/checks';
import { fingerprintOf } from '@/lib/engine/fingerprint';
import { withProfile } from '@/lib/engine/profile';
import { recordsOf, sourceOf, type KeptRead } from '@/lib/engine/records';
import {
  formulaOf,
  sameShape,
  shapeProblems,
  unansweredBlanks,
  type Shape,
  type ShapeContext,
} from '@/lib/engine/shapes';
import {
  BLANKS_UNANSWERED,
  complete,
  type AppliesTo,
  type DataProfile,
  type Definition,
  type DefinitionProcess,
  type DefinitionSet,
  type WrittenVersion,
} from '@/lib/engine/types';
import {
  loadSet,
  ownerFor,
  putRevision,
  runOf,
  textOf,
  updateSet,
  type RuleDecision,
  type RulebookAt,
} from '@/server/storage/rules/rulebooks';

const by = (
  actor: string | null,
  decision: (before: DefinitionSet, after: DefinitionSet) => RuleDecision,
) => ({ actor, decision });

const refusalOf = (after: DefinitionSet, id: string) => {
  const d = after.definitions.find((each) => each.id === id);
  return d && !d.approvedAt ? (d.problem ?? 'Not accepted.') : null;
};

const changing = (
  s: DefinitionSet,
  id: string,
  change: (d: Definition) => Definition,
  others: (d: Definition) => Definition = (d) => d,
): DefinitionSet => ({
  ...s,
  definitions: s.definitions.map((d) => (d.id === id ? change(d) : others(d))),
});

const reviewedOf = (s: DefinitionSet, ids: string[]) =>
  JSON.stringify(
    ids.map((one) => {
      const d = s.definitions.find((each) => each.id === one);
      return d
        ? [
            d.result,
            d.consequence,
            d.formula,
            d.shape ?? null,
            d.constants,
            d.groups,
            d.examples.map(({ key, inputs, expect, why }) => [
              key,
              inputs,
              expect,
              why,
            ]),
            d.appliesTo ?? null,
            d.agreement?.status ?? null,
          ]
        : null;
    }),
  );

const WRITTEN_AGAIN =
  'This rule, or one it reads, was written again while you were deciding: look at it again before accepting it.';

async function keysOn(
  owner: DefinitionProcess,
  set: DefinitionSet,
  readOf: (id: string) => Promise<KeptRead | null>,
): Promise<string[] | null> {
  const read = set.readId ? await readOf(set.readId) : null;
  if (!read) return null;
  const records = recordsOf(read, (await ownerFor(owner, set)).subject.data);
  return records.problems.length ? null : [...records.keys].sort();
}

async function freezing(
  owner: DefinitionProcess,
  at: RulebookAt,
  saved: Promise<DefinitionSet | null>,
  readOf: (id: string) => Promise<KeptRead | null>,
): Promise<DefinitionSet | null> {
  const set = await saved;
  if (!set || !complete(set)) return set;
  const acceptedKeys = (await keysOn(owner, set, readOf)) ?? undefined;
  let same = false;
  const kept = await updateSet(owner, at, (s) => {
    same =
      complete(s) &&
      s.readId === set.readId &&
      fingerprintOf(s) === fingerprintOf(set);
    return same ? { ...s, acceptedKeys } : s;
  });
  if (kept && same)
    await putRevision(owner, kept, { reason: 'accepted', run: runOf(at) });
  return kept;
}

export const confirmIntent = (
  owner: DefinitionProcess,
  at: RulebookAt,
  readOf: (id: string) => Promise<KeptRead | null>,
  actor: string | null = null,
) =>
  freezing(
    owner,
    at,
    updateSet(
      owner,
      at,
      (s) => ({
        ...s,
        intentConfirmedAt: new Date().toISOString(),
      }),
      by(actor, () => ({ kind: 'confirm_intent' })),
    ),
    readOf,
  );

export async function deny(
  owner: DefinitionProcess,
  at: RulebookAt,
  id: string,
  note: string | undefined,
  actor: string | null = null,
): Promise<DefinitionSet | null> {
  const set = await loadSet(owner, at);
  if (!set?.definitions.some((d) => d.id === id)) return set;
  return updateSet(
    owner,
    at,
    (s) =>
      changing(s, id, (d) => ({
        ...d,
        approvedAt: null,
        deniedAt: new Date().toISOString(),
        denial: note?.trim() || null,
      })),
    by(actor, () => ({
      kind: 'deny',
      definitionId: id,
      note: note?.trim() || null,
    })),
  );
}

export async function choose(
  owner: DefinitionProcess,
  at: RulebookAt,
  id: string,
  index: number,
  actor: string | null = null,
): Promise<DefinitionSet | null> {
  const set = await loadSet(owner, at);
  if (!set?.definitions.some((d) => d.id === id)) return set;
  return updateSet(
    owner,
    at,
    (s) => {
      const dependents = dependentsOf(s, id);
      return changing(
        s,
        id,
        (d) => {
          const version = d.agreement?.versions[index];
          return version
            ? {
                ...d,
                shape: version.shape ?? null,
                unfit: version.unfit ?? null,
                formula: version.formula,
                constants: version.constants,
                groups: version.groups,
                uses: version.uses,
                examples: version.examples,
                model: version.model,
                problem: null,
                approvedAt: null,
                agreement: { ...d.agreement!, status: 'chosen' as const },
              }
            : d;
        },
        (d) => (dependents.has(d.id) ? { ...d, approvedAt: null } : d),
      );
    },
    by(actor, (before) => ({
      kind: 'choose',
      definitionId: id,
      versionIndex: index,
      refusal: before.definitions.find((d) => d.id === id)?.agreement?.versions[
        index
      ]
        ? null
        : 'There is no such version to choose.',
    })),
  );
}

export async function setAppliesTo(
  owner: DefinitionProcess,
  at: RulebookAt,
  id: string,
  value: AppliesTo,
  readOf: (id: string) => Promise<KeptRead | null>,
  actor: string | null = null,
): Promise<DefinitionSet | null> {
  const text = textOf(at);
  const set = await loadSet(owner, at);
  const definition = set?.definitions.find((d) => d.id === id);
  if (!set || !definition) return null;
  if (definition.result !== 'check') return set;
  owner = await ownerFor(owner, set);
  const read = set.readId ? await readOf(set.readId) : null;
  return updateSet(
    owner,
    at,
    (s) => {
      const dependents = dependentsOf(s, id);
      const relabelled = changing(s, id, (d) => ({ ...d, appliesTo: value }));
      const next = relabelled.definitions.find((d) => d.id === id)!;
      const moved = s.readId !== set.readId || s.profileId !== set.profileId;
      const reviewed =
        read && next.formula && !moved
          ? review(settingOf(owner, text, relabelled, read, next), {
              formula: next.formula,
              shape: next.shape,
              constants: next.constants,
              groups: next.groups,
              examples: next.examples,
            })
          : null;
      return changing(
        relabelled,
        id,
        (d) => {
          const { ran, problems } = reviewed ?? { ran: null, problems: [] };
          return {
            ...d,
            approvedAt: null,
            ...(ran ? { examples: ran.examples, uses: ran.uses } : {}),
            problem: !d.formula
              ? d.problem
              : moved
                ? WRITTEN_AGAIN
                : !reviewed
                  ? 'The read its examples were run on is no longer kept: write it again on a new read.'
                  : (ran?.problem ??
                    (problems.length ? problems.join(' ') : null)),
          };
        },
        (d) => (dependents.has(d.id) ? { ...d, approvedAt: null } : d),
      );
    },
    by(actor, () => ({
      kind: 'applies_to',
      definitionId: id,
      appliesTo: value,
    })),
  );
}

export async function accept(
  owner: DefinitionProcess,
  at: RulebookAt,
  id: string,
  readOf: (id: string) => Promise<KeptRead | null>,
  actor: string | null = null,
): Promise<DefinitionSet | null> {
  const text = textOf(at);
  const set = await loadSet(owner, at);
  const definition = set?.definitions.find((d) => d.id === id);
  if (!set || !definition) return null;
  owner = await ownerFor(owner, set);
  const read = set.readId ? await readOf(set.readId) : null;
  const decided = (
    change: (d: Definition) => Definition,
    reads: string[] = [],
  ) =>
    updateSet(
      owner,
      at,
      (s) => {
        const ids = [...new Set([id, ...definition.uses, ...reads])];
        const same =
          s.readId === set.readId &&
          s.profileId === set.profileId &&
          reviewedOf(s, ids) === reviewedOf(set, ids);
        return same
          ? changing(s, id, change)
          : changing(s, id, (d) => ({
              ...d,
              approvedAt: null,
              problem: WRITTEN_AGAIN,
            }));
      },
      by(actor, (_, after) => ({
        kind: 'accept',
        definitionId: id,
        refusal: refusalOf(after, id),
      })),
    );
  const refuse = (problem: string) =>
    decided((d) => ({ ...d, approvedAt: null, problem }));
  if (!definition.formula)
    return refuse('Nothing is written to accept yet: write it first.');
  if (definition.agreement?.status === 'split')
    return refuse(
      'The versions written disagree: choose one before accepting it.',
    );
  if (!read)
    return refuse(
      'The read its examples were run on is no longer kept: write it again on a new read.',
    );
  if (recordsOf(read, owner.subject.data).problems.length)
    return refuse(
      `The read its examples were run on does not fit what this process reads: fix the ${sourceOf(owner.subject.data).noun}, read it again, and write it again.`,
    );
  if (definition.shape) {
    const context: ShapeContext = {
      subject: owner.subject,
      records: recordsOf(read, owner.subject.data),
      read,
      consequence: definition.consequence,
      constants: definition.constants,
      groups: definition.groups,
      earlier: set.definitions.slice(0, set.definitions.indexOf(definition)),
    };
    const unsaid = shapeProblems(definition.shape, context);
    if (unsaid.length)
      return refuse(
        `The rule as written no longer reads on this data (${unsaid.join(' ')}): write it again.`,
      );
    let written: string | null;
    try {
      written = formulaOf(definition.shape, context);
    } catch {
      written = null;
    }
    if (written !== definition.formula)
      return refuse(
        'The formula kept is not the one the rule as written gives: write it again.',
      );
    const open = unansweredBlanks(definition.shape, context);
    if (open.length)
      return refuse(
        `${BLANKS_UNANSWERED}: ${open.map((c) => `the ${c.label}`).join(', ')}. Does a rule reading one not apply, or fail?`,
      );
  }
  const { problems, ran } = review(
    settingOf(owner, text, set, read, definition),
    {
      formula: definition.formula,
      shape: definition.shape,
      constants: definition.constants,
      groups: definition.groups,
      examples: definition.examples,
    },
  );
  if (!ran || problems.length)
    return decided(
      (d) => ({
        ...d,
        approvedAt: null,
        ...(ran ? { examples: ran.examples, uses: ran.uses } : {}),
        problem: ran?.problem ?? `Not accepted: ${problems.join(' ')}`,
      }),
      ran?.uses,
    );
  const accepted = decided(
    (d) => ({
      ...d,
      examples: ran.examples,
      uses: ran.uses,
      problem: null,
      approvedAt: new Date().toISOString(),
      deniedAt: null,
      denial: null,
    }),
    ran.uses,
  );
  return freezing(owner, at, accepted, readOf);
}

export async function rebaseSet(
  owner: DefinitionProcess,
  at: RulebookAt,
  read: KeptRead,
  profile: DataProfile,
): Promise<DefinitionSet | null> {
  const text = textOf(at);
  if (!profile.confirmedAt)
    throw new Error('Only a confirmed data profile can be drafted on.');
  return updateSet(owner, at, (set) => {
    const profiled = withProfile(owner, profile);
    const records = recordsOf(read, profiled.subject.data);
    if (records.problems.length)
      throw new Error(
        `The read does not fit the data profile: ${records.problems.slice(0, 3).join(' ')}`,
      );
    const definitions: Definition[] = [];
    const unapproved = new Set<string>();
    for (const definition of set.definitions) {
      const earlier = [...definitions];
      const contextOf = (
        written: Pick<Definition, 'constants' | 'groups'>,
      ): ShapeContext => ({
        subject: profiled.subject,
        records,
        read,
        consequence: definition.consequence,
        constants: written.constants,
        groups: written.groups,
        earlier,
      });
      const rewritten = (
        written: Pick<Definition, 'constants' | 'groups' | 'formula'> & {
          shape?: Shape | null;
        },
      ) => {
        const { shape } = written;
        if (!shape || shape.if_blank || !written.formula)
          return written.formula;
        const context = contextOf(written);
        return shapeProblems(shape, context).length
          ? written.formula
          : formulaOf(shape, context);
      };
      const formula = rewritten(definition);
      const versions = definition.agreement?.versions.map(
        (v): WrittenVersion => ({ ...v, formula: rewritten(v) ?? v.formula }),
      );
      let next: Definition = {
        ...definition,
        formula,
        ...(definition.agreement && versions
          ? { agreement: { ...definition.agreement, versions } }
          : {}),
      };
      const working = {
        ...set,
        profileId: profile.id,
        definitions: [...earlier, next],
      };
      const setting = settingOf(profiled, text, working, read, next);
      if (next.formula) {
        const { problems, ran } = review(setting, {
          formula: next.formula,
          shape: next.shape,
          constants: next.constants,
          groups: next.groups,
          examples: next.examples,
        });
        next = {
          ...next,
          ...(ran ? { examples: ran.examples, uses: ran.uses } : {}),
          problem:
            ran?.problem ?? (problems.length ? problems.join(' ') : null),
        };
        if (formula !== definition.formula || !ran || problems.length)
          unapproved.add(next.id);
      }
      const agreement = next.agreement;
      if (
        agreement &&
        (agreement.status === 'agreed' || agreement.status === 'split') &&
        agreement.versions.length === 2 &&
        agreement.versions.every((v) => v.formula)
      ) {
        const [a, b] = agreement.versions as [WrittenVersion, WrittenVersion];
        const draftOf = (v: WrittenVersion): Draft => ({
          formula: v.formula,
          shape: v.shape,
          constants: v.constants,
          groups: v.groups,
          examples: v.examples,
        });
        const differences =
          a.shape &&
          b.shape &&
          sameShape(
            { ...contextOf(a), shape: a.shape },
            { ...contextOf(b), shape: b.shape },
          )
            ? []
            : differencesBetween(setting, draftOf(a), draftOf(b));
        const status = differences.length ? 'split' : 'agreed';
        if (status !== agreement.status) unapproved.add(next.id);
        next = { ...next, agreement: { ...agreement, status, differences } };
      }
      definitions.push(next);
    }
    const rebased: DefinitionSet = {
      ...set,
      profileId: profile.id,
      readId: read.id,
      definitions,
    };
    const cleared = new Set(unapproved);
    for (const id of unapproved)
      for (const dependent of dependentsOf(rebased, id)) cleared.add(dependent);
    return {
      ...rebased,
      definitions: definitions.map((d) =>
        cleared.has(d.id) ? { ...d, approvedAt: null } : d,
      ),
    };
  });
}
