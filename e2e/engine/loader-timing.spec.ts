import { expect, test, type Page } from '@playwright/test';
import { noRules } from '../support/rules';
import { mockProcedure } from '../support/trpc';
import {
  LOADER_DELAY_MS,
  LOADER_MIN_MS,
  LOADER_SLOW_MS,
} from '@/components/ui/working-mark';

const LOADING = 'Loading the rulebook…';

async function watchLoader(page: Page) {
  await page.addInitScript((text) => {
    const seen = { shown: null as number | null, gone: null as number | null };
    Object.assign(window, { loaderSeen: seen });
    new MutationObserver(() => {
      const present = document.body?.innerText.includes(text) ?? false;
      if (present && seen.shown === null) seen.shown = performance.now();
      if (!present && seen.shown !== null && seen.gone === null)
        seen.gone = performance.now();
    }).observe(document, { childList: true, subtree: true });
  }, LOADING);
  return () =>
    page.evaluate(
      () =>
        (
          window as unknown as {
            loaderSeen: { shown: number | null; gone: number | null };
          }
        ).loaderSeen,
    );
}

async function openRules(page: Page, replyAfter: number | null) {
  await mockProcedure(page, 'rules.get', async () => {
    if (replyAfter === null) await new Promise(() => {});
    else await new Promise((resolve) => setTimeout(resolve, replyAfter));
    return { data: noRules() };
  });
  await page.goto('/processes/brunch-orders');
  await page.getByRole('button', { name: 'Rules', exact: true }).click();
}

test('a quick reply never shows the loader', async ({ page }) => {
  const seen = await watchLoader(page);
  await openRules(page, LOADER_DELAY_MS / 3);
  await expect(page.getByText('Nothing is accepted yet.')).toBeVisible();
  expect((await seen()).shown).toBeNull();
});

test('a loader once shown stays its minimum', async ({ page }) => {
  const seen = await watchLoader(page);
  await openRules(page, LOADER_DELAY_MS + 100);
  await expect(page.getByText('Nothing is accepted yet.')).toBeVisible();
  const { shown, gone } = await seen();
  expect(shown).not.toBeNull();
  expect(gone! - shown!).toBeGreaterThanOrEqual(LOADER_MIN_MS - 20);
});

test('a long wait says so', async ({ page }) => {
  await page.clock.install();
  await openRules(page, null);
  const loader = (words: string) =>
    page.getByRole('status').filter({ hasText: words });
  await expect(loader(LOADING)).toBeVisible();
  await page.clock.runFor(LOADER_SLOW_MS);
  await expect(loader('Still loading the rulebook…')).toBeVisible();
});

test('content that ends a wait fades in; content already known does not', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.addInitScript(() => {
    const entries: number[] = [];
    Object.assign(window, { arrivals: entries });
    new MutationObserver((records) => {
      for (const record of records)
        for (const node of record.addedNodes) {
          if (!(node instanceof Element)) continue;
          const state = [node, ...node.querySelectorAll('[role=status]')].find(
            (el) =>
              el.getAttribute('role') === 'status' &&
              el.textContent?.includes('Nothing is accepted yet.'),
          );
          if (state) entries.push(Number(getComputedStyle(state).opacity));
        }
    }).observe(document, { childList: true, subtree: true });
  });
  const arrivals = () =>
    page.evaluate(() => (window as unknown as { arrivals: number[] }).arrivals);
  await openRules(page, LOADER_DELAY_MS / 3);
  await expect(page.getByText('Nothing is accepted yet.')).toBeVisible();
  await page.getByRole('button', { name: 'Runs', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    'No run selected',
  );
  await page.getByRole('button', { name: 'Rules', exact: true }).click();
  const state = page
    .getByRole('status')
    .filter({ hasText: 'Nothing is accepted yet.' });
  await expect(state).toBeVisible();
  await expect(state).toHaveCSS('opacity', '1');
  const seen = await arrivals();
  expect(seen).toHaveLength(1);
  expect(seen[0]).toBeLessThanOrEqual(0.001);
});
