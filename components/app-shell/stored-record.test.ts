import { describe, expect, it } from 'vitest';

import { parseSidebarPreferences } from './sidebar-preferences';
import { isNullableText, oneOf, parseStored, recordOf } from './stored-record';

const isTabs = recordOf(oneOf(['runs', 'rules'] as const));

describe('stored records', () => {
  it('keeps a record whose every entry passes', () => {
    expect(parseStored(isTabs, '{"a":"runs","b":"rules"}', {})).toEqual({
      a: 'runs',
      b: 'rules',
    });
  });

  it('falls back whole when one entry fails, or the text is not JSON', () => {
    expect(parseStored(isTabs, '{"a":"runs","b":"nope"}', {})).toEqual({});
    expect(parseStored(isTabs, '["runs"]', {})).toEqual({});
    expect(parseStored(isTabs, '{', {})).toEqual({});
    expect(parseStored(isTabs, null, {})).toEqual({});
  });

  it('reads a nullable text', () => {
    expect([null, '', 'x', 1, undefined].map(isNullableText)).toEqual([
      true,
      true,
      true,
      false,
      false,
    ]);
  });

  it('keeps sidebar preferences only with a positive width or none', () => {
    const fallback = { width: null, collapsed: true };
    expect(
      parseSidebarPreferences('{"width":280,"collapsed":false}', fallback),
    ).toEqual({ width: 280, collapsed: false });
    expect(
      parseSidebarPreferences('{"width":null,"collapsed":false}', fallback),
    ).toEqual({ width: null, collapsed: false });
    for (const stored of [
      '{"width":0,"collapsed":false}',
      '{"width":"280","collapsed":false}',
      '{"width":280}',
    ])
      expect(parseSidebarPreferences(stored, fallback)).toBe(fallback);
  });
});
