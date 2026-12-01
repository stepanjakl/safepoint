import { readFileSync } from 'node:fs';

import { expect, test, type Page } from '@playwright/test';

import type { Proposal } from '@/lib/engine/types';

import { call } from '../support/kept-runs';
import { mockProcedure } from '../support/trpc';

const frozen = JSON.parse(
  readFileSync('e2e/fixtures/brunch-orders-proposal.json', 'utf8'),
) as {
  names: Record<string, string>;
  calculated: {
    calculations: { id: string; name: string }[];
    rows: Record<string, Record<string, number | null>>;
  };
  proposal: Proposal;
};

async function serveProposal(page: Page) {
  const proposed = {
    data: {
      kind: 'proposal' as const,
      fingerprint: frozen.proposal.fingerprint,
      names: frozen.names,
      calculated: frozen.calculated,
      proposal: frozen.proposal,
      progress: null,
    },
  };
  await mockProcedure(page, 'propose.get', proposed);
  await mockProcedure(page, 'propose.start', proposed);
}

test('a run started in one browser, and a decision made on it, are there in a fresh one', async ({
  page,
  browser,
  baseURL,
  colorScheme,
}) => {
  await serveProposal(page);
  await mockProcedure(page, 'read.keep', {
    data: await call(page, 'read.keep', { source: 'captured' }),
  });

  await page.goto('/processes/brunch-orders-direct');
  await page.getByRole('button', { name: 'Start run' }).first().click();
  await expect(page).toHaveURL(/run=run-/);
  const runId = new URL(page.url()).searchParams.get('run')!;
  await expect
    .poll(async () => {
      const runs = await call<{ id: string; readId: string | null }[]>(
        page,
        'runs.list',
        { process: 'brunch-orders-direct' },
      );
      return runs.find((run) => run.id === runId)?.readId ?? null;
    })
    .not.toBeNull();

  const kept = await page.request.post('/api/dev/test-proposal', {
    data: {
      process: 'brunch-orders-direct',
      runId,
      at: frozen.proposal.at,
      records: frozen.proposal.records,
    },
  });
  expect(kept.ok()).toBe(true);

  await page.reload();
  const table = page.getByRole('table', {
    name: 'What is proposed for every record',
  });
  await expect(table).toBeVisible({ timeout: 30_000 });
  const [key] = Object.entries(frozen.proposal.records).find(
    ([, record]) =>
      record.verdict === 'ready' && record.values && !record.unsure,
  )!;
  await table
    .getByRole('button', { name: `Approve ${key}`, exact: true })
    .click();
  const undoName = `Undo the decision on ${key}`;
  await expect(table.getByRole('button', { name: undoName })).toBeVisible();
  const total = Object.keys(frozen.proposal.records).length;
  await expect(
    page.locator('ol.thread').getByText(`1 of ${total} decided`).first(),
  ).toBeAttached();
  await expect
    .poll(async () => {
      const held = await call<{ decisions: Record<string, unknown> }>(
        page,
        'decisions.current',
        { process: 'brunch-orders-direct', runId },
      );
      return Object.keys(held.decisions);
    })
    .toEqual([key]);

  const second = await browser.newContext({
    baseURL,
    colorScheme,
    locale: 'en-GB',
    timezoneId: 'Europe/London',
    reducedMotion: 'reduce',
    viewport: { width: 1440, height: 1000 },
  });
  try {
    const other = await second.newPage();
    await serveProposal(other);
    await other.goto('/processes/brunch-orders-direct');
    expect(await other.evaluate(() => localStorage.length)).toBe(0);
    await other.locator(`.sheet-row[data-run-id="${runId}"]`).click();
    await expect(other).toHaveURL(new RegExp(`run=${runId}$`));
    const copy = other.getByRole('table', {
      name: 'What is proposed for every record',
    });
    await expect(copy).toBeVisible({ timeout: 30_000 });
    await expect(copy.getByRole('button', { name: undoName })).toBeVisible();
    await expect(
      other.locator('ol.thread').getByText(`1 of ${total} decided`).first(),
    ).toBeAttached();
  } finally {
    await second.close();
  }
});
