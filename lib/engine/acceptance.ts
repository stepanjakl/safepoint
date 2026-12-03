import type { Definition } from './types';

export const CONFIRM_FIRST =
  'Confirm the data first: the rules are checked against what its columns hold.';

export const BLANKS_UNANSWERED = 'Say what a blank cell means before accepting';

export const SCOPE_MISMATCH =
  'The scope written does not match how the instructions were read';

export const acceptable = (definition: Definition) =>
  definition.formula !== null &&
  definition.examples.length > 0 &&
  definition.examples.every((e) => e.agrees);

const plainWords = (text: string) =>
  text.toLowerCase().replace(/[\s"'‘’“”]+/g, ' ');
export const worksOutItself = (definition: Definition) =>
  definition.result === 'check' &&
  definition.constants.filter(
    (constant) =>
      definition.formula?.includes(`constants.${constant.id}`) &&
      !plainWords(definition.text).includes(plainWords(constant.quote)),
  ).length >= 2;

export const quotedFrom = (
  definitions: Definition[],
  sentence: string,
): Definition[] =>
  definitions.filter((definition) =>
    [...definition.constants, ...definition.groups].some((part) =>
      plainWords(sentence).includes(plainWords(part.quote)),
    ),
  );

export const canAccept = (definition: Definition) =>
  acceptable(definition) && definition.agreement?.status !== 'split';

export const readsName = (formula: string, name: string) =>
  new RegExp(`(?<![.\\w])${name}\\b`).test(
    formula.replace(/"[^"]*"|'[^']*'/g, ''),
  );

export function ignoresProposal(
  definition: Definition,
  definitions: Definition[],
  fields: string[],
): boolean {
  if (definition.result !== 'check' || !definition.formula) return false;
  const seen = new Set<string>();
  const reads = (d: Definition): boolean => {
    if (seen.has(d.id)) return false;
    seen.add(d.id);
    return (
      (d.formula !== null &&
        fields.some((field) => readsName(d.formula!, field))) ||
      d.uses.some((id) => {
        const used = definitions.find((one) => one.id === id);
        return used ? reads(used) : false;
      })
    );
  };
  return !reads(definition);
}
