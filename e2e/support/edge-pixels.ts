import type { Locator, Page } from '@playwright/test';

export const SAME = 3;

export type Pixels = { width: number; height: number; grey: number[] };

export async function pixels(page: Page, target: Locator): Promise<Pixels> {
  const image = await target.screenshot();
  return page.evaluate(async (bytes) => {
    const bitmap = await createImageBitmap(new Blob([new Uint8Array(bytes)]));
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const context = canvas.getContext('2d')!;
    context.drawImage(bitmap, 0, 0);
    const { data } = context.getImageData(0, 0, bitmap.width, bitmap.height);
    const grey: number[] = [];
    for (let index = 0; index < data.length; index += 4)
      grey.push(
        Math.round((data[index]! + data[index + 1]! + data[index + 2]!) / 3),
      );
    const { width, height } = bitmap;
    bitmap.close();
    return { width, height, grey };
  }, Array.from(image));
}

export const at = (image: Pixels, x: number, y: number) =>
  image.grey[Math.round(y) * image.width + Math.round(x)]!;

export type Edge = (depth: number, along: number) => number;

function usual(edge: Edge, depth: number, from: number, to: number) {
  const counts = new Map<number, number>();
  for (let along = from; along < to; along++) {
    const value = edge(depth, along);
    counts.set(value, (counts.get(value) ?? 0) + 1);
  }
  return [...counts].sort((a, b) => b[1] - a[1])[0]![0];
}

export function edgeFaults(
  edge: Edge,
  from: number,
  to: number,
  { content = false }: { content?: boolean } = {},
) {
  const ringShade = usual(edge, 0, from, to);
  const softShade = usual(edge, 1, from, to);
  const near = (value: number, shade: number) =>
    Math.abs(value - shade) <= SAME;
  const ringLike = (along: number) =>
    [3, 6, 9, 12, 15].every((depth) => near(edge(depth, along), ringShade));
  const isLine = (along: number) => {
    if (!ringLike(along)) return false;
    let start = along;
    let end = along;
    while (ringLike(start - 1) && along - start < 4) start--;
    while (ringLike(end + 1) && end - along < 4) end++;
    return end - start < 3;
  };
  const faults: string[] = [];
  for (let along = from; along < to; along++) {
    const solid = edge(0, along);
    if (!near(solid, ringShade))
      faults.push(`at ${along}: the solid row ${solid}, not ${ringShade}`);
    const value = edge(1, along);
    if (isLine(along)) {
      if (!near(value, ringShade) && !(content && near(value, softShade)))
        faults.push(`at ${along}: ${value}, not ${ringShade} (a line)`);
    } else if (!near(value, softShade) && !near(value, ringShade))
      faults.push(
        ringLike(along - 1) || ringLike(along + 1)
          ? `at ${along}: ${value}, beside a line: two soft rows`
          : `at ${along}: ${value}, not ${softShade}`,
      );
  }
  return faults;
}

export async function regionPixels(
  page: Page,
  clip: { x: number; y: number; width: number; height: number },
): Promise<Pixels> {
  const scroll = await page.evaluate(() => ({ x: scrollX, y: scrollY }));
  const bytes = await page.screenshot({
    clip: { ...clip, x: clip.x + scroll.x, y: clip.y + scroll.y },
    fullPage: true,
  });
  return page.evaluate(async (data) => {
    const bitmap = await createImageBitmap(new Blob([new Uint8Array(data)]));
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const context = canvas.getContext('2d')!;
    context.drawImage(bitmap, 0, 0);
    const pixels = context.getImageData(0, 0, bitmap.width, bitmap.height).data;
    const grey: number[] = [];
    for (let index = 0; index < pixels.length; index += 4)
      grey.push(
        Math.round(
          (pixels[index]! + pixels[index + 1]! + pixels[index + 2]!) / 3,
        ),
      );
    const { width, height } = bitmap;
    bitmap.close();
    return { width, height, grey };
  }, Array.from(bytes));
}

export async function edgeStrips(page: Page, target: Locator, deep = 10) {
  const box = (await target.boundingBox())!;
  const { x, y } = box;
  const [left, right, top, bottom] = await Promise.all([
    regionPixels(page, { x, y, width: deep, height: box.height }),
    regionPixels(page, {
      x: x + box.width - deep,
      y,
      width: deep,
      height: box.height,
    }),
    regionPixels(page, { x, y, width: box.width, height: deep }),
    regionPixels(page, {
      x,
      y: y + box.height - deep,
      width: box.width,
      height: deep,
    }),
  ]);
  return {
    length: {
      across: Math.round(box.width * 2),
      down: Math.round(box.height * 2),
    },
    left: ((depth, along) => at(left, depth, along)) as Edge,
    right: ((depth, along) =>
      at(right, right.width - 1 - depth, along)) as Edge,
    top: ((depth, along) => at(top, along, depth)) as Edge,
    bottom: ((depth, along) =>
      at(bottom, along, bottom.height - 1 - depth)) as Edge,
  };
}

export function crossingFaults(
  image: Pixels,
  x: number,
  y: number,
  {
    above,
    sides,
    lit = [],
  }: {
    above: boolean;
    sides: readonly ('left' | 'right')[];
    lit?: readonly ('left' | 'right')[];
  },
) {
  const pixel = (column: number, row: number) => at(image, column, row);
  const near = (a: number, b: number) => Math.abs(a - b) <= SAME;
  const faults: string[] = [];
  const away = 6;
  const rule = Object.fromEntries(
    sides.map((side) => {
      const column = side === 'left' ? x - away : x + 1 + away;
      return [side, [pixel(column, y), pixel(column, y + 1)] as const];
    }),
  ) as Partial<Record<'left' | 'right', readonly [number, number]>>;
  const below = [pixel(x, y + away), pixel(x + 1, y + away)] as const;
  if (rule.left && rule.right) {
    if (
      !near(rule.left[0], rule.right[0]) ||
      (!lit.length && !near(rule.left[1], rule.right[1]))
    )
      faults.push(
        `the rule is ${rule.left.join('/')} left of the divider, ${rule.right.join('/')} right of it`,
      );
  }
  if (above) {
    const over = [pixel(x, y - away), pixel(x + 1, y - away)] as const;
    if (!near(over[0], below[0]) || !near(over[1], below[1]))
      faults.push(
        `the divider is ${over.join('/')} above the rule, ${below.join('/')} below it`,
      );
  }
  const ring = below[0];
  for (const [column, row, what] of [
    [x, y, 'where they cross'],
    ...(sides.includes('right')
      ? ([
          [x + 1, y, "the rule's solid row over the divider's soft column"],
        ] as const)
      : []),
    [x, y + 1, "the divider's solid column over the rule's soft row"],
  ] as const)
    if (!near(pixel(column, row), ring))
      faults.push(`${what}: ${pixel(column, row)}, not ${ring}`);
  const softs = [
    below[1],
    ...Object.entries(rule)
      .filter(([side]) => !lit.includes(side as 'left' | 'right'))
      .map(([, shades]) => shades[1]),
  ];
  const corner = pixel(x + 1, y + 1);
  if (corner < Math.min(...softs) - SAME || corner > Math.max(...softs) + SAME)
    faults.push(
      `where the soft rows cross: ${corner}, outside ${Math.min(...softs)}–${Math.max(...softs)}`,
    );
  return faults;
}

export async function surfaceFaults(
  page: Page,
  target: Locator,
  {
    skip = [],
  }: { skip?: readonly ('left' | 'right' | 'top' | 'bottom')[] } = {},
) {
  const radius = await target.evaluate((element) =>
    parseFloat(getComputedStyle(element).borderTopLeftRadius),
  );
  const sides = await edgeStrips(page, target);
  const clear = Math.ceil(radius * 2) + 6;
  const faults: Record<string, string[]> = {};
  for (const side of ['left', 'right', 'top', 'bottom'] as const) {
    if (skip.includes(side)) continue;
    const length =
      side === 'left' || side === 'right'
        ? sides.length.down
        : sides.length.across;
    const found = edgeFaults(sides[side], clear, length - clear);
    if (found.length) faults[side] = found.slice(0, 12);
  }
  return faults;
}
