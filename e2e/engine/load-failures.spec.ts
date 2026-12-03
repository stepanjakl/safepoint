import { expect, test } from '@playwright/test';

import { call, seedKeptRulebooks, startKeptRun } from '../support/kept-runs';

test('a run whose read fails to load says so, loads it again on request, and records nothing meanwhile', async ({
  page,
}) => {
  await seedKeptRulebooks(page);
  const run = await startKeptRun(page, 'brunch-orders');
  const read = await call<{ id: string }>(page, 'read.keep', {
    source: 'captured',
  });
  await call(page, 'runs.record', {
    process: 'brunch-orders',
    runId: run.id,
    readId: read.id,
  });

  const recorded: unknown[] = [];
  await page.route(
    (url) => url.pathname === '/api/trpc/runs.record',
    async (route) => {
      const progress = route.request().postDataJSON() as { status?: string };
      if (progress.status) recorded.push(progress.status);
      await route.fallback();
    },
  );
  let failing = true;
  const kept: string[] = [];
  await page.route(
    (url) => url.pathname === '/api/trpc/read.summary',
    (route) => (failing ? route.abort('failed') : route.fallback()),
  );
  await page.route(
    (url) => url.pathname === '/api/trpc/read.keep',
    async (route) => {
      kept.push(route.request().postData() ?? '');
      await route.abort('failed');
    },
  );

  await page.goto(`/processes/brunch-orders?run=${run.id}`);
  const alert = page.getByRole('alert').filter({
    hasText: 'Could not load this run’s read',
  });
  await expect(alert).toContainText('The server did not answer. Try again.');
  await expect(
    page.getByRole('button', { name: 'Read again', exact: true }),
  ).toHaveCount(0);
  expect(recorded).toEqual([]);

  failing = false;
  await page.getByRole('button', { name: /^Read the sheet/ }).click();
  await alert.getByRole('button', { name: 'Try again', exact: true }).click();
  await expect(alert).toHaveCount(0);
  expect(kept).toEqual([]);
  expect(recorded).not.toContain('failed');
});
