import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const SCREENS = [
  '/processes/brunch-orders',
  '/processes/brunch-orders-direct',
  '/workspace',
  '/workbench',
  '/no-such-page',
];

const LABEL_IN_NAME = 'label-content-name-mismatch';

async function seriousFindings(page: Page, where: string) {
  const { violations } = await new AxeBuilder({ page })
    .disableRules([LABEL_IN_NAME])
    .analyze();
  return violations
    .filter(({ impact }) => impact === 'serious' || impact === 'critical')
    .map(
      ({ id, nodes }) =>
        `${where}: ${id} at ${nodes.map(({ target }) => String(target)).join(', ')}`,
    );
}

async function openIn(page: Page, theme: string, path: string) {
  await page.addInitScript((value) => {
    localStorage.setItem('safepoint.dev.theme', value);
  }, theme);
  await page.goto(path);
  await expect(page.locator('main').first()).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

for (const theme of ['light', 'dark']) {
  for (const width of [1440, 390]) {
    test(`the main screens pass axe in ${theme} at ${width}px`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 900 });
      const found: string[] = [];
      for (const path of SCREENS) {
        await openIn(page, theme, path);
        found.push(...(await seriousFindings(page, path)));
      }
      await openIn(page, theme, SCREENS[0]!);
      await page
        .getByRole('button', { name: 'Assistant', exact: true })
        .first()
        .click();
      await expect(
        page.getByRole('textbox', { name: 'Message' }),
      ).toBeVisible();
      found.push(...(await seriousFindings(page, 'assistant')));
      expect(found).toEqual([]);
    });
  }
}
