import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { spawnSync } from 'node:child_process';

import { readStylesheets, subjectClasses } from '../../lib/dev/stylesheets.ts';

const root = new URL('../..', import.meta.url).pathname;
const stylesheets = ['app', 'components'];
const sources = ['app', 'components', 'lib'];

function walk(dir, extensions) {
  const found = [];
  for (const entry of readdirSync(join(root, dir))) {
    const path = join(dir, entry);
    if (statSync(join(root, path)).isDirectory()) {
      found.push(...walk(path, extensions));
    } else if (extensions.some((extension) => entry.endsWith(extension))) {
      found.push(path);
    }
  }
  return found;
}

const read = (path) => readFileSync(join(root, path), 'utf8');
const cssFiles = stylesheets.flatMap((dir) => walk(dir, ['.css']));
const sourceFiles = sources.flatMap((dir) => walk(dir, ['.ts', '.tsx']));

const defined = new Set();

for (const path of cssFiles) {
  for (const [, name] of read(path).matchAll(/(--[\w-]+)\s*:/g)) {
    defined.add(name);
  }
}

const tailwind = readFileSync(
  new URL(import.meta.resolve('tailwindcss/theme.css')),
  'utf8',
);
for (const [, name] of tailwind.matchAll(/(--[\w-]+)\s*:/g)) {
  if (!name.startsWith('--color-')) defined.add(name);
}

const fromSource = [
  /['"](--[\w-]+)['"]\s*:/g,
  /setProperty\(\s*['"](--[\w-]+)['"]/g,
  /variable:\s*['"](--[\w-]+)['"]/g,
];
for (const path of sourceFiles) {
  const text = read(path);
  for (const pattern of fromSource) {
    for (const [, name] of text.matchAll(pattern)) defined.add(name);
  }
}

const internal = /^--tw-/;

const references = [];
for (const path of cssFiles) {
  read(path)
    .split('\n')
    .forEach((line, index) => {
      for (const [, name] of line.matchAll(/var\(\s*(--[\w-]+)\s*\)/g)) {
        if (defined.has(name) || internal.test(name)) continue;
        references.push({ path, line: index + 1, name });
      }
    });
}

const leftovers = [...new Set(references.map(({ name }) => name))];
const fromPackages = new Set();
if (leftovers.length > 0) {
  const grep = spawnSync(
    'grep',
    [
      '-rhoF',
      '--include=*.js',
      '--include=*.mjs',
      '--include=*.cjs',
      '--include=*.css',
      ...leftovers.flatMap((name) => ['-e', name]),
      'node_modules',
    ],
    { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 },
  );
  for (const name of grep.stdout.split('\n')) {
    if (name) fromPackages.add(name);
  }
}

const broken = references.filter(
  ({ name }) => name.startsWith('--color-') || !fromPackages.has(name),
);

if (broken.length > 0) {
  for (const { path, line, name } of broken) {
    process.stderr.write(
      `${relative('.', join(root, path))}:${line}  ${name} is referenced but never defined\n`,
    );
  }
  const count = broken.length;
  process.stderr.write(
    `\n${count} unresolved reference${count === 1 ? '' : 's'}. Define the ` +
      `property, or give the reference a fallback if it is meant to be optional.\n`,
  );
  process.exit(1);
}

const entry = 'app/styles/index.css';
const imported = new Set(
  [...read(entry).matchAll(/^@import '(\.[^']+)';$/gm)].map(([, path]) =>
    relative(root, join(root, 'app/styles', path)),
  ),
);
const orphans = cssFiles.filter(
  (path) => path !== entry && !imported.has(path),
);
if (orphans.length > 0) {
  for (const path of orphans) {
    process.stderr.write(`${path}  is not imported by ${entry}\n`);
  }
  process.stderr.write(
    `\n${orphans.length} stylesheet${orphans.length === 1 ? '' : 's'} the app ` +
      `never loads. Import ${orphans.length === 1 ? 'it' : 'them'} in cascade order.\n`,
  );
  process.exit(1);
}

const MAX_DEPTH = 2;
const roleValues = new Map();
for (const path of cssFiles) {
  for (const [, name, value] of read(path).matchAll(
    /(--sp-[\w-]+)\s*:\s*([^;]*);/g,
  )) {
    if (!roleValues.has(name)) roleValues.set(name, []);
    roleValues.get(name).push(value);
  }
}
const isStep = (name) =>
  /^--sp-neutral-\d+$/.test(name) ||
  /^--sp-state-[a-z]+-\d+$/.test(name) ||
  !name.startsWith('--sp-');
const chains = new Map();
function chainOf(name, seen = []) {
  if (isStep(name)) return [name];
  if (chains.has(name)) return chains.get(name);
  let longest = [name];
  for (const value of roleValues.get(name) ?? []) {
    for (const [, next] of value.matchAll(/var\(\s*(--[\w-]+)/g)) {
      if (seen.includes(next)) continue;
      const chain = [name, ...chainOf(next, [...seen, name])];
      if (chain.length > longest.length) longest = chain;
    }
  }
  chains.set(name, longest);
  return longest;
}
const deep = [...roleValues.keys()]
  .map((name) => chainOf(name))
  .filter((chain) => chain.length - 1 > MAX_DEPTH);
if (deep.length > 0) {
  for (const chain of deep) {
    process.stderr.write(`${chain.join(' → ')}\n`);
  }
  process.stderr.write(
    `\n${deep.length} role${deep.length === 1 ? '' : 's'} more than ` +
      `${MAX_DEPTH} reads from a step. Read the step, or alias a role that ` +
      `reads one directly.\n`,
  );
  process.exit(1);
}

const homes = new Map();
const { rules, utilities, declarations } = readStylesheets(root);
for (const { file, line, name } of utilities) {
  homes.set(name, [...(homes.get(name) ?? []), { file, line }]);
}
for (const { file, line, selector } of rules) {
  for (const name of subjectClasses(selector)) {
    homes.set(name, [...(homes.get(name) ?? []), { file, line }]);
  }
}
const scattered = [...homes].filter(([, sites]) => {
  const files = new Set(sites.map(({ file }) => file));
  return (
    files.size > 1 && [...files].every((file) => file.startsWith('components/'))
  );
});
if (scattered.length > 0) {
  for (const [name, sites] of scattered) {
    process.stderr.write(
      `.${name} is styled in ${sites.map(({ file, line }) => `${file}:${line}`).join(', ')}\n`,
    );
  }
  process.stderr.write(
    `\n${scattered.length} class${scattered.length === 1 ? '' : 'es'} styled ` +
      `by more than one component stylesheet. Move the rules beside the ` +
      `component the class belongs to.\n`,
  );
  process.exit(1);
}

const stripComments = (text) =>
  text.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/(^|[^:])\/\/.*$/gm, '$1');
const readInCss = new Set();
for (const path of cssFiles) {
  for (const [, name] of stripComments(read(path)).matchAll(
    /var\(\s*(--sp-[\w-]+)/g,
  )) {
    readInCss.add(name);
  }
}
const namedInSource = new Set();
for (const path of sourceFiles) {
  for (const [name] of stripComments(read(path)).matchAll(/--sp-[\w-]+/g)) {
    namedInSource.add(name);
  }
}
const isApi = (name) =>
  /^--sp-neutral-\d+$/.test(name) || /^--sp-state-[a-z]+-\d+$/.test(name);
const unread = new Map();
for (const { name, file, line } of declarations) {
  if (!name.startsWith('--sp-') || isApi(name)) continue;
  if (readInCss.has(name) || namedInSource.has(name)) continue;
  if (!unread.has(name)) unread.set(name, `${file}:${line}`);
}
if (unread.size > 0) {
  for (const [name, where] of unread) {
    process.stderr.write(
      `${where}  ${name} is declared but nothing reads it\n`,
    );
  }
  process.stderr.write(
    `\n${unread.size} role${unread.size === 1 ? '' : 's'} with no reader. ` +
      `Delete the declaration, or read it where it was meant to paint.\n`,
  );
  process.exit(1);
}

const FADED = [
  /rgba?\(\s*(?:255|0)\s*[, ]\s*(?:255|0)\s*[, ]\s*(?:255|0)\s*[,/]\s*[\d.]+%?\s*\)/,
  /#(?:fff|000)[0-9a-f]\b|#(?:ffffff|000000)[0-9a-f]{2}\b/i,
  /color-mix\([^;]*?(?<![\w-])(?:white|black|#fff(?:fff)?|#000(?:000)?)(?![\w-])/i,
];
const faded = [];
for (const path of [
  ...cssFiles,
  ...sourceFiles.filter((path) => !path.startsWith('components/dev/')),
]) {
  if (path.startsWith('app/styles/generated/')) continue;
  stripComments(read(path))
    .split('\n')
    .forEach((text, index) => {
      if (FADED.some((pattern) => pattern.test(text))) {
        faded.push(`${path}:${index + 1}  ${text.trim()}`);
      }
    });
}
if (faded.length > 0) {
  for (const entry of faded) process.stderr.write(`${entry}\n`);
  process.stderr.write(
    `\n${faded.length} pure white or black at partial strength. Use a step ` +
      `of the neutral ramp or of the hue's Radix scale instead.\n`,
  );
  process.exit(1);
}

const RAW = [
  [/(?<![\w.-])(\d*\.?\d+)m?s\b/g, 'duration'],
  [/cubic-bezier\(/g, 'curve'],
  [/font-weight:\s*\d/g, 'font weight'],
];
const maskDeclarations = (text) =>
  text.replace(/--[\w-]+\s*:[^;{}]*;/g, (match) =>
    match.replace(/[^\n]/g, ' '),
  );
const raw = [];
for (const path of cssFiles) {
  if (path.startsWith('app/styles/generated/')) continue;
  maskDeclarations(stripComments(read(path)))
    .split('\n')
    .forEach((text, index) => {
      for (const [pattern, kind] of RAW)
        for (const match of text.matchAll(pattern)) {
          if (kind === 'duration' && Number(match[1]) === 0) continue;
          raw.push(`${path}:${index + 1}  ${kind}: ${text.trim()}`);
        }
    });
}
if (raw.length > 0) {
  for (const entry of raw) process.stderr.write(`${entry}\n`);
  process.stderr.write(
    `\n${raw.length} raw duration, curve or weight. Name it as a custom ` +
      `property on what owns it, or use --ease-* and --font-weight-*.\n`,
  );
  process.exit(1);
}

const FENCED = [
  'app/workbench/history/',
  'components/prototype/',
  'lib/prototype/',
];
const motionSources = sourceFiles.filter(
  (path) =>
    !FENCED.some((fence) => path.startsWith(fence)) &&
    !/\.(test|fixture)\.tsx?$/.test(path),
);
const RAW_MOTION = [
  [
    /\b(?:duration|delay|repeatDelay|staggerChildren|delayChildren|endDelay)\s*:\s*([^,}\n]*)/g,
    'duration',
  ],
  [/(['"`])\s*(\d*\.?\d+)m?s\s*\1/g, 'duration'],
  [/\bease\s*:\s*\[/g, 'curve'],
  [/cubic-bezier\((?!\$\{)/g, 'curve'],
  [/(?<![\w-])(?:duration|delay)-\d/g, 'utility'],
  [/(?<![\w-])ease-\[/g, 'utility'],
];
const literalNumbers = (match) =>
  match
    .slice(1)
    .filter((group) => group !== undefined)
    .flatMap((group) => [...group.matchAll(/(?<![\w.$])(\d*\.?\d+)(?![\w.])/g)])
    .filter(
      ({ 0: number, index, input }) =>
        !(/^\d+$/.test(number) && /[*/]\s*$/.test(input.slice(0, index))),
    )
    .map(([number]) => Number(number));
const rawMotion = [];
for (const path of motionSources) {
  stripComments(read(path))
    .split('\n')
    .forEach((text, index) => {
      for (const [pattern, kind] of RAW_MOTION)
        for (const match of text.matchAll(pattern)) {
          const numbers = literalNumbers(match);
          if (kind === 'duration' && numbers.every((number) => number === 0))
            continue;
          rawMotion.push(`${path}:${index + 1}  ${kind}: ${text.trim()}`);
        }
    });
}
if (rawMotion.length > 0) {
  for (const entry of rawMotion) process.stderr.write(`${entry}\n`);
  process.stderr.write(
    `\n${rawMotion.length} raw duration, curve or motion utility in source. ` +
      `Use DURATION_*, STAGGER_* and EASE_* from lib/ui/motion.ts (each ` +
      `mirrors a token in app/styles/), duration-(--<token>) in markup, or ` +
      `read the component's token from its computed style.\n`,
  );
  process.exit(1);
}

const STATE_PACES = new Set(['var(--duration-state)', 'var(--duration-leave)']);
const STATE_CURVES = new Set([
  'ease-out',
  'ease-in',
  'linear',
  'var(--ease-out-emphasized)',
  '--theme(--ease-out-emphasized)',
]);
const splitTop = (text, separator) => {
  const parts = [];
  let depth = 0;
  let start = 0;
  for (let index = 0; index < text.length; index++) {
    const char = text[index];
    if (char === '(') depth++;
    else if (char === ')') depth--;
    else if (depth === 0 && separator.test(char)) {
      parts.push(text.slice(start, index));
      start = index + 1;
    }
  }
  parts.push(text.slice(start));
  return parts.map((part) => part.trim()).filter(Boolean);
};
const isTime = (word) =>
  /^(?:var\(--(?:duration|fold|stagger)[\w-]*\)|calc\(.*\)|-?\d*\.?\d+m?s)$/.test(
    word,
  );
const isCurve = (word) =>
  /^(?:ease(?:-in|-out|-in-out)?|linear|step-start|step-end|steps\(.*\)|cubic-bezier\(.*\)|var\(--ease[\w-]*\)|--theme\(--ease[\w-]*\))$/.test(
    word,
  );
function ownDeclarations(text) {
  const blocks = [];
  const stack = [];
  for (let index = 0; index < text.length; index++) {
    if (text[index] === '{') stack.push({ start: index + 1, own: '' });
    else if (text[index] === '}') {
      const block = stack.pop();
      if (block) blocks.push({ ...block, own: block.own });
    } else if (stack.length) stack[stack.length - 1].own += text[index];
  }
  return blocks;
}
const stateCurves = [];
for (const path of cssFiles) {
  if (path.startsWith('app/styles/generated/')) continue;
  if (FENCED.some((fence) => path.startsWith(fence))) continue;
  const text = stripComments(read(path));
  const lineOf = (offset) => text.slice(0, offset).split('\n').length;
  for (const { start, own } of ownDeclarations(text)) {
    const declarations = new Map(
      own
        .split(';')
        .map((declaration) => declaration.split(/:(.*)/s))
        .filter(([, value]) => value !== undefined)
        .map(([name, value]) => [
          name.trim(),
          value.replace(/\s+/g, ' ').trim(),
        ]),
    );
    const report = (detail) =>
      stateCurves.push(`${path}:${lineOf(start)}  ${detail}`);
    for (const property of ['transition', 'animation']) {
      const value = declarations.get(property);
      if (!value) continue;
      for (const part of splitTop(value, /,/)) {
        const words = splitTop(part, /\s/);
        if (!STATE_PACES.has(words.find(isTime))) continue;
        const curve = words.find(isCurve);
        if (curve === undefined && property === 'animation') continue;
        if (!STATE_CURVES.has(curve ?? 'ease'))
          report(`${property}: ${part} (${curve ?? 'ease, by default'})`);
      }
    }
    const durations = splitTop(
      declarations.get('transition-duration') ?? '',
      /,/,
    );
    if (durations.some((duration) => STATE_PACES.has(duration))) {
      const curves = splitTop(
        declarations.get('transition-timing-function') ?? 'ease',
        /,/,
      );
      durations.forEach((duration, index) => {
        const curve = curves[index % curves.length];
        if (STATE_PACES.has(duration) && !STATE_CURVES.has(curve))
          report(`transition-duration: ${duration} (${curve})`);
      });
    }
  }
}
for (const path of motionSources) {
  const text = stripComments(read(path));
  for (const match of text.matchAll(/\{[^{}]*\}/g)) {
    const [object] = match;
    if (
      !/\bDURATION_(?:STATE|LEAVE)\b/.test(object) ||
      !/\bease\s*:/.test(object)
    )
      continue;
    if (
      /\bEASE_OUT_QUAD\b|\bease\s*:\s*['"](?!easeOut|easeIn|linear)/.test(
        object,
      )
    )
      stateCurves.push(
        `${path}:${text.slice(0, match.index).split('\n').length}  ` +
          `${object.replace(/\s+/g, ' ')}`,
      );
  }
}
if (stateCurves.length > 0) {
  for (const entry of stateCurves) process.stderr.write(`${entry}\n`);
  process.stderr.write(
    `\n${stateCurves.length} motion at --duration-state or --duration-leave on another curve. ` +
      `Whatever runs at state pace eases with ease-out ('easeOut' in motion), ` +
      `or ease-in for a dismissal; travel keeps --ease-out-emphasized ` +
      `(STYLING-SYSTEM.md → Motion).\n`,
  );
  process.exit(1);
}

const HUE_RELATIVE = /\b(?:oklch|lch|hsl|hwb)\(\s*from\b/g;
const hueRelative = [];
for (const path of [...cssFiles, ...sourceFiles]) {
  const text = stripComments(read(path));
  for (const match of text.matchAll(HUE_RELATIVE)) {
    const line = text.slice(0, match.index).split('\n').length;
    hueRelative.push(`${path}:${line}  ${text.split('\n')[line - 1]?.trim()}`);
  }
}
if (hueRelative.length > 0) {
  for (const entry of hueRelative) process.stderr.write(`${entry}\n`);
  process.stderr.write(
    `\n${hueRelative.length} relative colour through a hue. Chromium 159 drops ` +
      `the hue of a pale colour there and paints it pink: write ` +
      `oklab(from <colour> calc(l + <lift>) a b), and cap chroma by scaling a and b.\n`,
  );
  process.exit(1);
}

const COLOR_SCHEME_RESET =
  /\bcolor-scheme\s*:\s*(inherit|unset|revert|revert-layer|normal)\b/g;
const colorSchemeResets = [];
for (const path of cssFiles) {
  const text = stripComments(read(path));
  for (const match of text.matchAll(COLOR_SCHEME_RESET)) {
    const line = text.slice(0, match.index).split('\n').length;
    colorSchemeResets.push(
      `${path}:${line}  ${text.split('\n')[line - 1]?.trim()}`,
    );
  }
}
if (colorSchemeResets.length > 0) {
  for (const entry of colorSchemeResets) process.stderr.write(`${entry}\n`);
  process.stderr.write(
    `\n${colorSchemeResets.length} color-scheme reset in CSS. Lightning CSS's ` +
      `production light-dark() polyfill does not clear --lightningcss-light/--lightningcss-dark ` +
      `for color-scheme: inherit/unset/revert/normal, so dev and production drift: ` +
      `exclude the child from the parent's color-scheme rule with :not(...) instead.\n`,
  );
  process.exit(1);
}

const shadowMismatches = [];
for (const path of cssFiles) {
  const text = stripComments(read(path));
  if (!/transition(?:-property)?\s*:[^;]*\bbox-shadow\b/.test(text)) continue;
  const layerCounts = new Map();
  for (const { start, own } of ownDeclarations(text)) {
    const match = own.match(/\bbox-shadow\s*:\s*([^;]+);/);
    if (!match) continue;
    const value = match[1].trim();
    if (value === 'none') continue;
    const before = text.slice(0, start - 1);
    const boundary = Math.max(
      before.lastIndexOf('}'),
      before.lastIndexOf('{'),
      before.lastIndexOf(';'),
    );
    const trimmed = before.slice(boundary + 1).trim();
    if (
      !trimmed ||
      trimmed.startsWith('@') ||
      /::(?:before|after)\b/.test(trimmed)
    )
      continue;
    const base = trimmed.match(/^\.([\w-]+)(?=$|[:[\s])/)?.[1];
    if (!base) continue;
    const count = splitTop(value, /,/).length;
    const line = text.slice(0, start).split('\n').length;
    const list = layerCounts.get(base) ?? [];
    list.push({ selector: trimmed.replace(/\s+/g, ' '), count, line });
    layerCounts.set(base, list);
  }
  for (const [base, entries] of layerCounts) {
    const counts = new Set(entries.map((entry) => entry.count));
    if (counts.size > 1) {
      shadowMismatches.push(
        `${path}  .${base} transitions box-shadow across mismatched layer counts: ` +
          entries.map((entry) => `L${entry.line} (${entry.count})`).join(', '),
      );
    }
  }
}
if (shadowMismatches.length > 0) {
  for (const entry of shadowMismatches) process.stderr.write(`${entry}\n`);
  process.stderr.write(
    `\n${shadowMismatches.length} transitioned box-shadow with mismatched layer counts. ` +
      `Keep the same number of shadow layers between resting and interactive states so ` +
      `transitions interpolate without snapping.\n`,
  );
  process.exit(1);
}

const provided = fromPackages.size;
process.stdout.write(
  `${cssFiles.length} stylesheets, ${defined.size} properties in scope` +
    (provided > 0 ? `, ${provided} provided by dependencies` : '') +
    `, all imported, no unresolved references, every role within ${MAX_DEPTH} reads of a step, ` +
    `every component class styled in one file, every role read, ` +
    `no faded white or black, every duration, curve and weight named in CSS and source, ` +
    `state-paced motion on ease-out, ` +
    `no relative colour through a hue, ` +
    `no color-scheme resets, consistent box-shadow transition layers\n`,
);
