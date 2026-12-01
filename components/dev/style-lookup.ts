import type {
  Declaration,
  Registered,
  Rule,
  Site,
  Stylesheets,
  Utility,
} from '@/lib/dev/stylesheets';

export const INSPECT_EVENT = 'safepoint:inspect-styles';

export function splitVariants(token: string) {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let index = 0; index < token.length; index += 1) {
    const char = token[index];
    if (char === '[' || char === '(') depth += 1;
    else if (char === ']' || char === ')') depth -= 1;
    else if (char === ':' && depth === 0) {
      parts.push(token.slice(start, index));
      start = index + 1;
    }
  }
  const base = token.slice(start).replace(/^!|!$/g, '');
  return { base, variants: parts };
}

const NAMESPACES = [
  'color',
  'shadow',
  'inset-shadow',
  'drop-shadow',
  'text',
  'font',
  'font-weight',
  'radius',
  'spacing',
  'tracking',
  'leading',
  'ease',
  'animate',
  'blur',
];

export type Lookup = ReturnType<typeof buildLookup>;

export function buildLookup(sheets: Stylesheets) {
  const utilities = new Map<string, Utility>();
  const functional: Utility[] = [];
  for (const utility of sheets.utilities) {
    if (utility.name.endsWith('-*')) functional.push(utility);
    else utilities.set(utility.name, utility);
  }
  const theme = new Map<string, Declaration>();
  for (const declaration of sheets.declarations) {
    if (
      declaration.selector.startsWith('@theme') &&
      declaration.value !== 'initial'
    ) {
      theme.set(declaration.name, declaration);
    }
  }
  const byName = new Map<string, Declaration[]>();
  for (const declaration of sheets.declarations) {
    byName.set(declaration.name, [
      ...(byName.get(declaration.name) ?? []),
      declaration,
    ]);
  }
  const registered = new Map<string, Registered>(
    sheets.registered.map((entry) => [entry.name, entry]),
  );
  const order = new Map(sheets.utilities.map((utility, i) => [utility, i]));
  return {
    root: sheets.root,
    utilities,
    functional,
    theme,
    registered,
    order,
    byName,
    sheets,
  };
}

export function utilityFor(base: string, lookup: Lookup) {
  return (
    lookup.utilities.get(base) ??
    lookup.functional.find((utility) =>
      base.startsWith(utility.name.slice(0, -1)),
    )
  );
}

export function themeFor(base: string, lookup: Lookup) {
  const name = base.replace(/\/[\w.[\]()-]+$/, '');
  for (let index = name.indexOf('-'); index !== -1;) {
    const rest = name.slice(index + 1);
    for (const namespace of NAMESPACES) {
      const found = lookup.theme.get(`--${namespace}-${rest}`);
      if (found) return found;
    }
    index = name.indexOf('-', index + 1);
  }
  return undefined;
}

export const arbitraryReads = (base: string) => [
  ...new Set(
    [...base.matchAll(/(?:\(|var\()(--[\w-]+)/g)].map(([, name]) => name!),
  ),
];

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function rulesNaming(classes: string[], rules: Rule[]) {
  const pattern = new RegExp(
    `\\.(?:${classes.map(escape).join('|')})(?![\\w-])`,
  );
  return classes.length === 0
    ? []
    : rules.filter((rule) => pattern.test(rule.source));
}

const PSEUDO_ELEMENT =
  /::?(before|after|placeholder|marker|backdrop|selection|file-selector-button|first-line|first-letter)\b/g;

function branchesOf(selector: string) {
  const branches: string[] = [];
  let depth = 0;
  let start = 0;
  for (let index = 0; index < selector.length; index += 1) {
    const char = selector[index];
    if (char === '(' || char === '[') depth += 1;
    else if (char === ')' || char === ']') depth -= 1;
    else if (char === ',' && depth === 0) {
      branches.push(selector.slice(start, index));
      start = index + 1;
    }
  }
  return [...branches, selector.slice(start)].map((branch) => branch.trim());
}

export function specificityOf(selector: string): number {
  let total = 0;
  let rest = '';
  for (let index = 0; index < selector.length; index += 1) {
    const functional = /^:(is|not|has|where|matches)\(/.exec(
      selector.slice(index),
    );
    if (!functional) {
      rest += selector[index];
      continue;
    }
    let depth = 0;
    let end = index + functional[0].length - 1;
    for (; end < selector.length; end += 1) {
      if (selector[end] === '(') depth += 1;
      else if (selector[end] === ')' && --depth === 0) break;
    }
    const inner = selector.slice(index + functional[0].length, end);
    if (functional[1] !== 'where') {
      total += Math.max(0, ...branchesOf(inner).map(specificityOf));
    }
    rest += ' ';
    index = end;
  }
  rest = rest.replace(/\[[^\]]*\]/g, () => {
    total += 1e3;
    return ' ';
  });
  total += (rest.match(/#(?:\\.|[\w-])+/g) ?? []).length * 1e6;
  total += (rest.match(/\.(?:\\.|[\w-])+/g) ?? []).length * 1e3;
  rest = rest.replace(/[.#](?:\\.|[\w-])+/g, ' ');
  total += (rest.match(/::[\w-]+/g) ?? []).length;
  rest = rest.replace(/::[\w-]+/g, ' ');
  total += (rest.match(/:[\w-]+/g) ?? []).length * 1e3;
  rest = rest.replace(/:[\w-]+/g, ' ');
  total += (rest.match(/(?:^|[\s>+~])[a-zA-Z][\w-]*/g) ?? []).length;
  return total;
}

export function matchOn(node: Element, selector: string) {
  let element = false;
  let specificity = 0;
  const pseudos = new Set<string>();
  for (const branch of branchesOf(selector)) {
    const names = [...branch.matchAll(PSEUDO_ELEMENT)].map((hit) => hit[1]!);
    let test = branch.replace(PSEUDO_ELEMENT, '').trim();
    if (!test || /[\s>+~]$/.test(test)) test += '*';
    try {
      if (!node.matches(test)) continue;
    } catch {
      continue;
    }
    if (names.length === 0) {
      element = true;
      specificity = Math.max(specificity, specificityOf(branch));
    }
    for (const name of names) pseudos.add(`::${name}`);
  }
  return { element, pseudos: [...pseudos], specificity };
}

export const shorten = (value: string) =>
  value
    .replace(/var\(\s*--(?:sp-)?([\w-]+)\s*\)/g, '$1')
    .replace(/\(\s+/g, '(')
    .replace(/\s+\)/g, ')');

export const readsOf = (value: string) => [
  ...new Set(
    [...value.matchAll(/var\(\s*(--[\w-]+)/g)].map(([, name]) => name!),
  ),
];

export const isStep = (name: string) =>
  /^--(sp-neutral-\d+|radix-[a-z]+(-dark)?-\d+)$/.test(name);

const COLOUR_PROPERTY: [RegExp, string][] = [
  [/^bg-/, 'background-color'],
  [/^text-/, 'color'],
  [/^border-([trblxyse])-/, 'border-$1-color'],
  [/^border-/, 'border-color'],
  [/^divide-/, 'border-color (children)'],
  [/^outline-/, 'outline-color'],
  [/^ring-/, '--tw-ring-color'],
  [/^inset-ring-/, '--tw-inset-ring-color'],
  [/^shadow-/, '--tw-shadow-color'],
  [/^fill-/, 'fill'],
  [/^stroke-/, 'stroke'],
  [/^decoration-/, 'text-decoration-color'],
  [/^accent-/, 'accent-color'],
  [/^caret-/, 'caret-color'],
  [/^(from|via|to)-/, '--tw-gradient-$1'],
];
const NAMESPACE_PROPERTY: Record<string, string> = {
  text: 'font-size',
  font: 'font-family',
  'font-weight': 'font-weight',
  radius: 'border-radius',
  shadow: 'box-shadow',
  'inset-shadow': 'box-shadow',
  'drop-shadow': 'filter',
  tracking: 'letter-spacing',
  leading: 'line-height',
  ease: 'transition-timing-function',
  animate: 'animation',
  blur: 'filter',
};

function themeProperty(base: string, theme: Declaration) {
  const namespace = /^--([a-z-]+?)-/.exec(theme.name)?.[1] ?? '';
  if (namespace === 'color') {
    for (const [prefix, property] of COLOUR_PROPERTY) {
      const match = prefix.exec(base);
      if (match) return property.replace('$1', match[1] ?? '');
    }
  }
  if (namespace === 'spacing') return base.replace(/-.*$/, '');
  return NAMESPACE_PROPERTY[namespace] ?? namespace;
}

const COMPANIONS: [string, string][] = [
  ['--line-height', 'line-height'],
  ['--letter-spacing', 'letter-spacing'],
  ['--font-weight', 'font-weight'],
];

export function themeDeclarations(
  base: string,
  theme: Declaration,
  lookup: Lookup,
) {
  const property = themeProperty(base, theme);
  const own = { property, value: `var(${theme.name})`, site: theme as Site };
  if (property !== 'font-size') return [own];
  return [
    own,
    ...COMPANIONS.flatMap(([suffix, companion]) => {
      const found = lookup.theme.get(`${theme.name}${suffix}`);
      return found
        ? [
            {
              property: companion,
              value: `var(${found.name})`,
              site: found as Site,
            },
          ]
        : [];
    }),
  ];
}

export function arbitraryProperty(base: string) {
  const match = /^\[(-?-?[\w-]+):(.+)\]$/.exec(base);
  return match
    ? { property: match[1]!, value: match[2]!.replace(/_/g, ' ') }
    : undefined;
}

function lightDarkAt(value: string, open: number) {
  let depth = 0;
  let comma = -1;
  for (let index = open; index < value.length; index += 1) {
    const char = value[index];
    if (char === '(') depth += 1;
    else if (char === ')') {
      depth -= 1;
      if (depth === 0) {
        return comma === -1
          ? undefined
          : {
              light: value.slice(open + 1, comma).trim(),
              dark: value.slice(comma + 1, index).trim(),
              end: index + 1,
            };
      }
    } else if (char === ',' && depth === 1) comma = index;
  }
  return undefined;
}

export function inScheme(value: string, scheme: 'light' | 'dark'): string {
  const start = value.indexOf('light-dark(');
  if (start === -1) return value;
  const found = lightDarkAt(value, start + 'light-dark'.length);
  if (!found) return value;
  return (
    value.slice(0, start) +
    inScheme(scheme === 'light' ? found.light : found.dark, scheme) +
    inScheme(value.slice(found.end), scheme)
  );
}
