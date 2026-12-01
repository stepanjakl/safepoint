import { expect, test, type Page } from '@playwright/test';

import {
  at,
  crossingFaults,
  edgeFaults,
  edgeStrips,
  regionPixels,
  SAME,
  surfaceFaults,
} from '../support/edge-pixels';

test.use({
  deviceScaleFactor: 2,
  launchOptions: { args: ['--force-device-scale-factor=2'] },
});

async function open(page: Page, path: string, theme: string) {
  await page.addInitScript((value) => {
    localStorage.setItem('safepoint.dev.theme', value);
  }, theme);
  await page.goto(path);
  expect(await page.evaluate(() => devicePixelRatio)).toBe(2);
  await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
  await expect(page.locator('html')).toHaveAttribute('data-edges', 'retina');
  await page.evaluate(() => document.fonts.ready);
  await page.addStyleTag({
    content: '.sp-devctl { display: none !important; }',
  });
  await page.mouse.move(0, 0);
}

const TABS = [/^Runs$/, /^Instructions:/, /^Rules$/, /^Inputs:/, /^Outputs:/];

for (const theme of ['light', 'dark'] as const) {
  test(`the pane's sides and foot in every tab, ${theme}`, async ({ page }) => {
    await open(page, '/processes/brunch-orders', theme);
    const pane = page.locator('.shell-pane');
    for (const tab of TABS) {
      const button = page.getByRole('button', { name: tab });
      if (!(await button.count())) continue;
      await button.first().click();
      await page.mouse.move(0, 0);
      await expect(button.first()).toHaveAttribute('aria-current', 'true');
      const { top, header, turn, radius } = await pane.evaluate((element) => {
        const box = element.getBoundingClientRect();
        const head = element
          .querySelector('.process-header')!
          .getBoundingClientRect();
        const notch = element.querySelector('.process-header .notch');
        const probe = document.createElement('div');
        probe.style.inlineSize = 'var(--notch-corner)';
        element.append(probe);
        const corner = probe.getBoundingClientRect().width;
        probe.remove();
        return {
          top: box.top,
          header: head.bottom,
          turn: notch ? head.bottom - 1 + corner : head.bottom,
          radius: parseFloat(getComputedStyle(element).borderTopLeftRadius),
        };
      });
      const sides = await edgeStrips(page, pane);
      const y = (css: number) => Math.round((css - top) * 2);
      const clear = Math.ceil(radius * 2) + 6;
      const faults = Object.fromEntries(
        Object.entries({
          left: edgeFaults(
            sides.left,
            y(header) - 2,
            sides.length.down - clear,
          ),
          right: edgeFaults(sides.right, y(turn), sides.length.down - clear),
          bottom: edgeFaults(sides.bottom, clear, sides.length.across - clear, {
            content: true,
          }),
        })
          .filter(([, found]) => found.length)
          .map(([side, found]) => [side, found.slice(0, 8)]),
      );
      expect(faults, `the pane in ${tab}`).toEqual({});
    }
  });
}

const DIVIDED = [
  { tab: /^Runs$/, grid: '.process-runs' },
  { tab: /^Instructions:/, grid: '.process-panels[data-tab="instructions"]' },
];

for (const theme of ['light', 'dark'] as const) {
  test(`each column divider meets the rules it crosses, ${theme}`, async ({
    page,
  }) => {
    await open(page, '/processes/brunch-orders', theme);
    const faults: Record<string, string[]> = {};
    for (const { tab, grid } of DIVIDED) {
      await page.getByRole('button', { name: tab }).first().click();
      await page.mouse.move(0, 0);
      const sheet = page.locator(grid);
      await expect(sheet).toBeVisible();
      const { x, crossings } = await sheet.evaluate((element) => {
        const box = element.getBoundingClientRect();
        const style = getComputedStyle(element);
        const divider =
          box.left +
          parseFloat(style.paddingLeft) +
          parseFloat(style.gridTemplateColumns);
        const header = document
          .querySelector('.process-header')!
          .getBoundingClientRect();
        const found = new Map<
          number,
          {
            above: boolean;
            sides: ('left' | 'right')[];
            lit: ('left' | 'right')[];
          }
        >([
          [header.bottom, { above: false, sides: ['left', 'right'], lit: [] }],
        ]);
        for (const head of element.querySelectorAll('.sheet-head')) {
          const rect = head.getBoundingClientRect();
          if (!rect.height) continue;
          const side =
            Math.abs(rect.right - divider) < 2
              ? 'left'
              : Math.abs(rect.left - divider) < 2
                ? 'right'
                : null;
          if (!side) continue;
          const crossing = found.get(rect.bottom) ?? {
            above: true,
            sides: [],
            lit: [],
          };
          crossing.sides.push(side);
          if (
            head.nextElementSibling?.matches(
              '.sheet-list:has(> li:first-child > .sheet-row:is([data-current], :hover, :focus-visible, :focus-within))',
            )
          )
            crossing.lit.push(side);
          found.set(rect.bottom, crossing);
        }
        return { x: divider, crossings: [...found] };
      });
      expect(crossings.length, `${tab}: heads found`).toBeGreaterThan(0);
      for (const [bottom, crossing] of crossings) {
        const clip = {
          x: Math.floor(x) - 8,
          y: Math.floor(bottom) - 8,
          width: 16,
          height: 16,
        };
        const image = await regionPixels(page, clip);
        const found = crossingFaults(
          image,
          Math.round((x - clip.x) * 2) - 2,
          Math.round((bottom - clip.y) * 2) - 2,
          crossing,
        );
        if (found.length)
          faults[`${tab.source}, the rule at ${bottom}`] = found;
      }
    }
    expect(faults).toEqual({});
  });
}

for (const theme of ['light', 'dark'] as const) {
  test(`a lit row's fill meets the solid rows round it, ${theme}`, async ({
    page,
  }) => {
    await open(page, '/processes/brunch-orders', theme);
    await page
      .getByRole('button', { name: /^Instructions:/ })
      .first()
      .click();
    await page.mouse.move(0, 0);
    const row = page.locator('.process-panel-list .sheet-row[data-current]');
    await expect(row).toBeVisible();
    const head = page.locator('.process-panel-list > .sheet-head');
    await expect(
      page.locator(
        '.process-panel-list .sheet-list > li:first-child > .sheet-row',
      ),
    ).toHaveAttribute('data-current', '');
    const pane = (await page.locator('.shell-pane').boundingBox())!;
    const box = (await row.boundingBox())!;
    const top = (await head.boundingBox())!;
    const faults: string[] = [];
    const side = await regionPixels(page, {
      x: pane.x,
      y: box.y + box.height / 2,
      width: 3,
      height: 1,
    });
    const [ring, soft, fill] = [0, 1, 2].map((x) => at(side, x, 0));
    if (Math.abs(soft! - fill!) > SAME)
      faults.push(`beside the row: ${ring}/${soft}/${fill}`);
    for (const x of [top.x + 40, top.x + top.width - 6]) {
      const rule = await regionPixels(page, {
        x,
        y: top.y + top.height - 1,
        width: 1,
        height: 2,
      });
      const [solid, under, below] = [0, 1, 2].map((y) => at(rule, 0, y));
      if (Math.abs(under! - below!) > SAME)
        faults.push(
          `under the head's rule at ${x}: ${solid}/${under}/${below}`,
        );
    }
    expect(faults).toEqual([]);
  });
}

for (const theme of ['light', 'dark'] as const) {
  test(`a lit strip item's fill meets the solid rows round it, ${theme}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1000, height: 739 });
    await open(page, '/processes/brunch-orders', theme);
    await page
      .getByRole('button', { name: /^Instructions:/ })
      .first()
      .click();
    await page.mouse.move(0, 0);
    const strip = page.locator('.process-panel-list.sheet-strip');
    const item = strip.locator('.sheet-row[data-current]');
    await expect(item).toBeVisible();
    const { x, head, foot } = await strip.evaluate((element) => {
      const row = element
        .querySelector('.sheet-row[data-current]')!
        .getBoundingClientRect();
      return {
        x: row.x + row.width / 2,
        head: element.querySelector('.sheet-head')!.getBoundingClientRect()
          .bottom,
        foot: element.getBoundingClientRect().bottom,
      };
    });
    const column = async (y: number) =>
      regionPixels(page, { x: Math.floor(x), y: y - 2, width: 1, height: 4 });
    const above = await column(head);
    const below = await column(foot);
    const faults: string[] = [];
    const [solidTop, softTop, fillTop] = [2, 3, 5].map((y) => at(above, 0, y));
    if (Math.abs(softTop! - fillTop!) > SAME)
      faults.push(`under the head's rule: ${solidTop}/${softTop}/${fillTop}`);
    const [fillFoot, softFoot, solidFoot] = [1, 2, 3].map((y) =>
      at(below, 0, y),
    );
    if (Math.abs(softFoot! - fillFoot!) > SAME)
      faults.push(
        `over the strip's rule: ${fillFoot}/${softFoot}/${solidFoot}`,
      );
    expect(faults).toEqual([]);
  });
}

for (const theme of ['light', 'dark'] as const) {
  test(`section rules meet a card's edge, ${theme}`, async ({ page }) => {
    await open(page, '/workbench/section-rules', theme);
    expect(
      await surfaceFaults(page, page.locator('[data-rule="heavy"]')),
    ).toEqual({});
  });

  test(`a definition card's rules meet its edge, ${theme}`, async ({
    page,
  }) => {
    await open(page, '/workbench/draft-progress', theme);
    const cards = page.locator('.control-face:has(> .rule-below)');
    await expect(cards.first()).toBeVisible();
    for (let index = 0; index < Math.min(3, await cards.count()); index++)
      expect(
        await surfaceFaults(page, cards.nth(index)),
        `card ${index + 1}`,
      ).toEqual({});
  });
}
