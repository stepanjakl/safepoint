import { expect, test } from '@playwright/test';

import { WORKBENCH_GROUPS } from '@/app/workbench/menu';

test.describe('workbench pages render', () => {
  test.use({ reducedMotion: 'no-preference' });

  test.beforeEach(({}, testInfo) => {
    test.skip(testInfo.project.name !== 'light', 'Theme-independent.');
  });

  async function opens(
    page: import('@playwright/test').Page,
    href: string,
    heading?: RegExp | string,
  ) {
    const problems: string[] = [];
    page.on('console', (message) => {
      if (message.type() === 'error') problems.push(message.text());
    });
    page.on('pageerror', (error) => problems.push(error.message));
    const response = await page.goto(href);
    expect(response?.status()).toBe(200);
    await expect(page.locator('main').first()).toBeVisible();
    if (heading) {
      await expect(
        page.getByRole('heading', { level: 1, name: heading }),
      ).toBeAttached();
    }
    await page.waitForLoadState('networkidle');
    expect(problems).toEqual([]);
  }

  test('the menu lists every page', async ({ page }) => {
    await opens(page, '/workbench', 'Workbench');
    for (const group of WORKBENCH_GROUPS) {
      await expect(
        page.getByRole('heading', { level: 2, name: group.title }),
      ).toBeVisible();
      for (const entry of group.entries) {
        await expect(
          page.locator(`a[href="${entry.href}"]`),
          entry.href,
        ).toBeVisible();
      }
    }
  });

  for (const group of WORKBENCH_GROUPS) {
    for (const entry of group.entries) {
      test(`${group.title}: ${entry.title}`, async ({ page }) => {
        await opens(page, entry.href, entry.framed ? /^Run,/ : undefined);
      });
    }
  }
});
