import { readFileSync, readdirSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  DURATION_PANE,
  DURATION_STATE,
  EASE_OUT_EMPHASIZED,
  EASE_OUT_QUAD,
  cssTimeMs,
  pacedDuration,
} from './motion';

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

describe('motion tokens', () => {
  it('mirror the durations in app/styles/', () => {
    expect(DURATION_STATE).toBe(seconds(token('duration-state')));
    expect(DURATION_PANE).toBe(seconds(token('duration-pane')));
  });

  it('mirror the emphasized curve in app/styles/', () => {
    expect([...EASE_OUT_EMPHASIZED]).toEqual(
      bezier(token('ease-out-emphasized')),
    );
  });

  it('mirrors the quadratic curve in app/styles/', () => {
    expect([...EASE_OUT_QUAD]).toEqual(bezier(token('ease-out-quad')));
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
