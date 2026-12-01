import { describe, expect, it } from 'vitest';

import {
  ANCHORED_ROLES,
  RELATIVE_STEPS,
  SURFACE_LAYERS,
  SURFACE_STEPS,
  THEMES,
  recessRoles,
} from './config.ts';

const stepsOf = (variable: string) =>
  SURFACE_STEPS.get(variable as `--${string}`) ??
  RELATIVE_STEPS.get(variable as `--${string}`)!;

const layers = Object.values(SURFACE_LAYERS);
const flush = new Set<string>(
  layers.flatMap((surface) =>
    'flush' in surface && 'highlight' in surface ? [surface.highlight] : [],
  ),
);

const edges = layers.flatMap((surface) => {
  const cut = recessRoles(surface.recess);
  const own =
    'on' in surface
      ? [
          [
            surface.ring,
            surface.highlight,
            surface.face,
            SURFACE_LAYERS[surface.on].face,
          ] as const,
        ]
      : [];
  return [...own, [cut.ring, cut.highlight, cut.face, surface.face] as const];
});

describe('surface stack', () => {
  it('lights every highlight lighter in light and darker in dark', () => {
    const pairs = [
      ...edges.map(([, highlight, face]) => [highlight, face] as const),
      ...[...ANCHORED_ROLES]
        .filter(([, role]) => 'highlightOf' in role)
        .map(
          ([variable, role]) =>
            [variable, (role as { highlightOf: string }).highlightOf] as const,
        ),
    ];
    expect(pairs.length).toBeGreaterThan(edges.length);
    for (const [highlight, face] of pairs) {
      const light = stepsOf(highlight).light;
      if (flush.has(highlight))
        expect(light, highlight).toBe(stepsOf(face).light);
      else expect(light, highlight).toBeLessThan(stepsOf(face).light);
      expect(stepsOf(highlight).dark, highlight).toBeGreaterThan(
        stepsOf(face).dark,
      );
    }
  });

  it('stands every ring off both its face and its ground', () => {
    for (const [ring, , face, ground] of edges) {
      for (const theme of THEMES) {
        const sides = [stepsOf(face)[theme], stepsOf(ground)[theme]];
        if (theme === 'light')
          expect(stepsOf(ring).light, ring).toBeGreaterThan(Math.max(...sides));
        else expect(stepsOf(ring).dark, ring).toBeLessThan(Math.min(...sides));
      }
    }
  });
});
