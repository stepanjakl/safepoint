import { readFileSync, readdirSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as motion from './motion';
import { cssTimeMs, pacedDuration } from './motion';

const dir = new URL('../../app/styles/', import.meta.url);
const tokens = readdirSync(dir)
  .filter((file) => file.endsWith('.css'))
  .map((file) => readFileSync(new URL(file, dir), 'utf8'))
  .join('\n');

function token(name: string) {
  const value = tokens.match(new RegExp(`--${name}:\\s*([^;]+);`))?.[1];
  if (!value) throw new Error(`--${name} is not defined in app/styles/`);
  return value.trim();
}

function seconds(value: string) {
  const ms = value.match(/^(\d+(?:\.\d+)?)ms$/)?.[1];
  if (!ms) throw new Error(`expected a duration in ms, got ${value}`);
  return Number(ms) / 1000;
}

function bezier(value: string) {
  const points = value.match(/^cubic-bezier\(([^)]+)\)$/)?.[1];
  if (!points) throw new Error(`expected a cubic-bezier(), got ${value}`);
  return points.split(',').map(Number);
}

const mirrors = Object.entries(motion).filter(([name]) =>
  /^(DURATION|STAGGER|EASE)_/.test(name),
);
const tokenName = (name: string) => name.toLowerCase().replaceAll('_', '-');

describe('motion tokens', () => {
  it('mirror a token in app/styles/ for every timing and curve', () => {
    expect(mirrors.length).toBeGreaterThan(0);
    for (const [name, value] of mirrors) {
      const css = typeof value === 'string' ? '' : token(tokenName(name));
      if (typeof value === 'string')
        expect(value, name).toBe(
          tokenName(name).replace(/-(\w)/g, (_, letter: string) =>
            letter.toUpperCase(),
          ),
        );
      else if (name.startsWith('EASE_'))
        expect([...(value as readonly number[])], name).toEqual(bezier(css));
      else expect(value, name).toBe(seconds(css));
    }
  });
});

describe('pacedDuration', () => {
  afterEach(() => vi.unstubAllGlobals());

  function withTokens(tokens: Record<string, string>) {
    vi.stubGlobal('getComputedStyle', () => ({
      getPropertyValue: (name: string) => tokens[name] ?? '',
    }));
    return {} as Element;
  }
  const element = () =>
    withTokens({
      '--travel-pace': '0.5ms',
      '--travel-min': '100ms',
      '--travel-max': '300ms',
    });

  it('takes the pace for every px travelled, either way', () => {
    expect(pacedDuration(element(), 'travel', 400)).toBe(200);
    expect(pacedDuration(element(), 'travel', -400)).toBe(200);
  });

  it('holds a short travel to the minimum and a long one to the maximum', () => {
    expect(pacedDuration(element(), 'travel', 20)).toBe(100);
    expect(pacedDuration(element(), 'travel', 2000)).toBe(300);
  });

  it('reads the tokens it is named for', () => {
    const fold = withTokens({
      '--fold-pace': '1ms',
      '--fold-min': '0ms',
      '--fold-max': '50ms',
    });
    expect(pacedDuration(fold, 'fold', 30)).toBe(30);
  });

  it('reads the tokens as a minifier writes them, in seconds', () => {
    const minified = withTokens({
      '--fold-pace': '1.1ms',
      '--fold-min': '.2s',
      '--fold-max': '.35s',
    });
    expect(pacedDuration(minified, 'fold', 10)).toBe(200);
    expect(pacedDuration(minified, 'fold', 2000)).toBe(350);
  });
});

describe('cssTimeMs', () => {
  it('reads a CSS time in either unit as milliseconds', () => {
    expect(cssTimeMs('350ms')).toBe(350);
    expect(cssTimeMs(' .35s ')).toBe(350);
    expect(cssTimeMs('1.1ms')).toBe(1.1);
    expect(cssTimeMs('0s')).toBe(0);
    expect(cssTimeMs('640')).toBe(640);
  });

  it('refuses what is not a time', () => {
    expect(cssTimeMs('')).toBeNaN();
    expect(cssTimeMs('var(--fold-max)')).toBeNaN();
  });
});
