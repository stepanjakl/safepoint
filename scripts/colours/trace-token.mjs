import { fileURLToPath } from 'node:url';

import { readStylesheets } from '../../lib/dev/stylesheets.ts';

const root = fileURLToPath(new URL('../..', import.meta.url));
const args = process.argv.slice(2);
const familyAt = args.indexOf('--neutral');
const family = familyAt === -1 ? null : args[familyAt + 1];
const flagged = familyAt === -1 ? [] : [familyAt, familyAt + 1];
const names = args
  .filter((_, index) => !flagged.includes(index))
  .map((arg) => (arg.startsWith('--') ? arg : `--sp-${arg}`));

if (names.length === 0) {
  process.stderr.write('usage: pnpm trace:token <role> [--neutral <family>]\n');
  process.exit(2);
}

const declarations = new Map();
const grounds = new Map();
for (const found of readStylesheets(root).declarations) {
  const utility = /^@utility (ground-[\w-]+)$/.exec(found.selector)?.[1];
  if (utility) {
    grounds.set(found.name, [
      ...(grounds.get(found.name) ?? []),
      { utility, value: found.value, where: `${found.file}:${found.line}` },
    ]);
    continue;
  }
  const scoped = /\[data-neutral='([a-z]+)'\]/.exec(found.selector)?.[1];
  const global =
    found.selector === ':root' || found.selector === '@theme inline';
  if (!global && !(scoped && scoped === family)) continue;
  declarations.set(found.name, {
    value: found.value,
    where: `${found.file}:${found.line}`,
  });
}

function themes(value) {
  const match = /^light-dark\((.*)\)$/s.exec(value);
  if (!match) return null;
  let depth = 0;
  for (let index = 0; index < match[1].length; index += 1) {
    const char = match[1][index];
    if (char === '(') depth += 1;
    else if (char === ')') depth -= 1;
    else if (char === ',' && depth === 0) {
      return [
        match[1].slice(0, index).trim(),
        match[1].slice(index + 1).trim(),
      ];
    }
  }
  return null;
}

const isStep = (name) => /^--(sp-neutral|radix-[a-z]+(-dark)?)-\d+$/.test(name);

function trace(expression, indent, seen) {
  const pad = '  '.repeat(indent);
  const split = themes(expression);
  if (split) {
    for (const [label, part] of [
      ['light', split[0]],
      ['dark', split[1]],
    ]) {
      process.stdout.write(`${pad}${label}: ${part}\n`);
      trace(part, indent + 1, seen);
    }
    return;
  }
  for (const [, name] of expression.matchAll(/var\(\s*(--[\w-]+)/g)) {
    const found = declarations.get(name);
    if (!found) {
      process.stdout.write(
        `${pad}${name}  (not on :root -- set by a utility or an element)\n`,
      );
      continue;
    }
    if (isStep(name)) {
      process.stdout.write(`${pad}${name} = ${found.value}  ${found.where}\n`);
      continue;
    }
    if (seen.has(name)) continue;
    process.stdout.write(`${pad}${name}: ${found.value}  ${found.where}\n`);
    trace(found.value, indent + 1, new Set(seen).add(name));
  }
}

for (const name of names) {
  trace(`var(${name})`, 0, new Set());
  for (const found of grounds.get(name) ?? []) {
    process.stdout.write(
      `inside ${found.utility}: ${found.value}  ${found.where}\n`,
    );
    trace(found.value, 1, new Set([name]));
  }
  if (names.length > 1) process.stdout.write('\n');
}
