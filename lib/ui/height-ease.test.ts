import { describe, expect, it } from 'vitest';

import { bezierSlope, continuingCurve, parseBezier } from './height-ease';

const FOLD = [0.4, 0, 0.2, 1] as const;

describe('parseBezier', () => {
  it('reads a cubic-bezier() as written or computed', () => {
    expect(parseBezier('cubic-bezier(0.4, 0, 0.2, 1)')).toEqual(FOLD);
    expect(parseBezier(' cubic-bezier(.4,0,.2,1) ')).toEqual(FOLD);
  });

  it('refuses a keyword or a broken curve', () => {
    expect(parseBezier('ease-out')).toBeNull();
    expect(parseBezier('cubic-bezier(0.4, 0, 0.2)')).toBeNull();
  });
});

describe('bezierSlope', () => {
  it('starts the fold curve at rest and ends it at rest', () => {
    expect(bezierSlope(FOLD, 0)).toBeCloseTo(0, 3);
    expect(bezierSlope(FOLD, 1)).toBeCloseTo(0, 3);
  });

  it('is fastest mid-way', () => {
    expect(bezierSlope(FOLD, 0.4)).toBeGreaterThan(1);
  });
});

describe('continuingCurve', () => {
  it('keeps the fold curve when the height was at rest', () => {
    expect(continuingCurve(FOLD, 0)).toEqual(FOLD);
  });

  it('keeps the fold curve when the height reverses', () => {
    expect(continuingCurve(FOLD, -1.5)).toEqual(FOLD);
  });

  it('starts at the speed the interrupted ease had reached', () => {
    for (const slope of [0.5, 1.2, 4]) {
      expect(bezierSlope(continuingCurve(FOLD, slope), 0)).toBeCloseTo(
        slope,
        2,
      );
    }
  });

  it('settles as the fold curve does', () => {
    const curve = continuingCurve(FOLD, 2);
    expect(curve.slice(2)).toEqual(FOLD.slice(2));
    expect(bezierSlope(curve, 1)).toBeCloseTo(0, 3);
  });
});
