import { expect, test } from '@playwright/test';

import {
  ALLOWLIST,
  DRIFT_DEFAULT,
  LEVEL_OPENERS,
  measureInPage,
} from '../../scripts/checks/rail-alignment/measure';

test.use({
  viewport: { width: 1440, height: 900 },
  deviceScaleFactor: 2,
  launchOptions: { args: ['--force-device-scale-factor=2'] },
});

for (const route of [
  '/processes/brunch-orders',
  '/processes/brunch-orders-direct',
]) {
  test(`the sidebar sits on its axes at ${route}`, async ({
    page,
    colorScheme,
  }) => {
    test.skip(colorScheme === 'dark', 'Geometry is theme-independent.');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.addInitScript(() => {
      try {
        localStorage.setItem('safepoint.dev.rail-guides', 'on');
      } catch {}
    });
    await page.goto(route);
    await expect(
      page.getByRole('button', { name: 'Search processes', exact: true }),
    ).toBeVisible();
    await page.evaluate(() => {
      document.documentElement.dataset.railGuides = 'on';
      return document.fonts.ready;
    });

    for (const level of [
      'processes',
      'search',
      'arrange',
      'workspace',
    ] as const) {
      const opener = LEVEL_OPENERS[level];
      if (opener) {
        await page.evaluate((selector) => {
          document.querySelector<HTMLElement>(selector)?.click();
        }, opener);
      }
      await page.evaluate(
        () =>
          new Promise((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(resolve)),
          ),
      );
      const report = await page.evaluate(measureInPage, {
        tolerance: 0.01,
        allowlist: ALLOWLIST,
        driftDefault: DRIFT_DEFAULT,
        selfTest: true,
        scale: 2,
      });
      expect(
        report.error,
        `${level}: the checker could not run`,
      ).toBeUndefined();
      expect(
        report.marks.length,
        `${level}: no marks measured`,
      ).toBeGreaterThan(0);
      const failing = report.marks.filter((mark) => mark.verdict === 'fail');
      expect(failing, `${level}: off its axis`).toEqual([]);
      for (const mark of report.marks.filter((m) => m.verdict === 'warn')) {
        test.info().annotations.push({
          type: 'rail warning',
          description: `${level}: ${JSON.stringify(mark)}`,
        });
      }
    }
  });
}
