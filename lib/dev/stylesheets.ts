import { readFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';

export type Site = { file: string; line: number };

export type Declaration = Site & {
  name: string;
  value: string;
  selector: string;
};

export type Property = {
  property: string;
  value: string;
  line: number;
  when: string[];
};

export type Rule = Site & {
  source: string;
  selector: string;
  context: string[];
  reads: string[];
  properties: Property[];
  applies: string[];
};

export type Utility = Site & {
  name: string;
  reads: string[];
  properties: Property[];
  applies: string[];
};

export type Registered = Site & {
  name: string;
  inherits: boolean;
  initial?: string;
};

export type Stylesheets = {
  root: string;
  files: string[];
  declarations: Declaration[];
  rules: Rule[];
  utilities: Utility[];
  registered: Registered[];
};

function importedStylesheets(root: string) {
  const entry = join(root, 'app/styles/index.css');
  return [...readFileSync(entry, 'utf8').matchAll(/^@import '(\.[^']+)';$/gm)]
    .map(([, path]) => join(dirname(entry), path!))
    .map((path) => relative(root, path));
}

const readsOf = (text: string) => [
  ...new Set(
    [...text.matchAll(/var\(\s*(--[\w-]+)/g)].map(([, name]) => name!),
  ),
];

function nest(parent: string | null, prelude: string) {
  if (parent === null) return prelude;
  return prelude.includes('&')
    ? prelude.replaceAll('&', `:is(${parent})`)
    : `:is(${parent}) :is(${prelude})`;
}

const blank = (match: string) => match.replace(/[^\n]/g, ' ');
function mask(css: string, keepStrings = false) {
  return keepStrings
    ? css.replace(/\/\*[\s\S]*?\*\//g, blank)
    : css.replace(/\/\*[\s\S]*?\*\/|"[^"]*"|'[^']*'/g, blank);
}

const PREFLIGHT = 'node_modules/tailwindcss/preflight.css';

export function readStylesheets(
  root: string,
  { preflight = false } = {},
): Stylesheets {
  const files = [
    ...(preflight ? [PREFLIGHT] : []),
    ...importedStylesheets(root),
  ];
  const declarations: Declaration[] = [];
  const rules: Rule[] = [];
  const utilities: Utility[] = [];
  const registered: Registered[] = [];

  for (const file of files) {
    const css = readFileSync(join(root, file), 'utf8');
    const text = mask(css);
    const written = mask(css, true);
    const lineAt = (offset: number) => text.slice(0, offset).split('\n').length;
    type Open = {
      prelude: string;
      at: number;
      start: number;
      selector: string | null;
      properties: Property[];
      applies: string[];
    };
    const stack: Open[] = [];
    let boundary = 0;

    for (let index = 0; index < text.length; index += 1) {
      const char = text[index];
      if (char === '{') {
        const raw = written.slice(boundary, index);
        const prelude = raw.trim().replace(/\s+/g, ' ');
        const at = boundary + raw.length - raw.trimStart().length;
        const parent =
          stack.findLast((open) => open.selector !== null)?.selector ?? null;
        const selector = prelude.startsWith('@') ? null : nest(parent, prelude);
        stack.push({
          prelude,
          at,
          start: index,
          selector,
          properties: [],
          applies: [],
        });
        boundary = index + 1;
      } else if (char === '}') {
        statement(index);
        const open = stack.pop();
        boundary = index + 1;
        if (!open) continue;
        const inUtility = stack.some((outer) =>
          outer.prelude.startsWith('@utility '),
        );
        const property = /^@property (--[\w-]+)$/.exec(open.prelude);
        if (property) {
          const of = (name: string) =>
            open.properties.find((entry) => entry.property === name)?.value;
          registered.push({
            name: property[1]!,
            inherits: of('inherits') !== 'false',
            initial: of('initial-value'),
            file,
            line: lineAt(open.at),
          });
          continue;
        }
        const body = css.slice(open.start + 1, index);
        const utility = /^@utility ([\w-]+(?:-\*)?)$/.exec(open.prelude);
        if (utility) {
          utilities.push({
            name: utility[1]!,
            file,
            line: lineAt(open.at),
            reads: readsOf(mask(body)),
            properties: open.properties,
            applies: open.applies,
          });
        } else if (open.selector === null || inUtility) {
          const outer = stack.at(-1);
          if (outer) {
            for (const entry of open.properties) {
              outer.properties.push({
                ...entry,
                when: [open.prelude, ...entry.when],
              });
            }
            outer.applies.push(...open.applies);
          }
        } else {
          let own = mask(body);
          while (/\{[^{}]*\}/.test(own)) own = own.replace(/\{[^{}]*\}/g, '');
          rules.push({
            source: open.prelude,
            selector: open.selector,
            context: [
              ...(file === PREFLIGHT ? ['@layer base'] : []),
              ...stack
                .filter((outer) => outer.selector === null)
                .map((outer) => outer.prelude),
            ],
            file,
            line: lineAt(open.at),
            reads: readsOf(own),
            properties: open.properties,
            applies: open.applies,
          });
        }
      } else if (char === ';') {
        statement(index);
        boundary = index + 1;
      }
    }

    function statement(end: number) {
      const open = stack.at(-1);
      const written = text.slice(boundary, end);
      if (!open || !written.trim()) return;
      const apply = /^\s*@apply\s+([^;]+)$/.exec(written);
      if (apply) {
        open.applies.push(...apply[1]!.trim().split(/\s+/));
        return;
      }
      const match = /^\s*(-?-?[\w-]+)\s*:([\s\S]*)$/.exec(written);
      if (!match) return;
      const offset = boundary + written.indexOf(match[1]!);
      const value = css
        .slice(offset + match[1]!.length, end)
        .replace(/^\s*:/, '')
        .replace(/\s+/g, ' ')
        .trim();
      const line = lineAt(offset);
      open.properties.push({ property: match[1]!, value, line, when: [] });
      if (match[1]!.startsWith('--')) {
        declarations.push({
          name: match[1]!,
          value,
          selector: open.prelude,
          file,
          line,
        });
      }
    }
  }

  return { root, files, declarations, rules, utilities, registered };
}

function splitTopLevel(text: string, at: (char: string) => boolean) {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index]!;
    if (char === '(' || char === '[') depth += 1;
    else if (char === ')' || char === ']') depth -= 1;
    else if (depth === 0 && at(char)) {
      parts.push(text.slice(start, index));
      start = index + 1;
    }
  }
  return [...parts, text.slice(start)];
}

export function subjectClasses(selector: string) {
  const subjects = new Set<string>();
  for (const branch of splitTopLevel(selector, (char) => char === ',')) {
    const compounds = splitTopLevel(branch.trim(), (char) =>
      /[\s>+~]/.test(char),
    ).filter(Boolean);
    let last = compounds.at(-1) ?? '';
    while (/:(?:not|has)\([^()]*\)/.test(last)) {
      last = last.replace(/:(?:not|has)\([^()]*\)/g, '');
    }
    for (const inner of last.matchAll(/:(?:is|where)\(([^()]*)\)/g)) {
      for (const name of subjectClasses(inner[1]!)) subjects.add(name);
    }
    for (const [, name] of last
      .replace(/:(?:is|where)\([^()]*\)/g, '')
      .matchAll(/\.(-?[_a-zA-Z][\w-]*)/g)) {
      subjects.add(name!);
    }
  }
  return [...subjects];
}
