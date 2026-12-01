import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

import type { Page } from '@playwright/test';
import type { inferRouterOutputs } from '@trpc/server';

import { hashOf } from '@/lib/engine/fingerprint';
import {
  BRUNCH_ORDERS_ID,
  brunchOrdersProcess,
} from '@/lib/processes/brunch-orders/process';
import type { AppRouter } from '@/server/api/root';

type Outputs = inferRouterOutputs<AppRouter>;

export async function call<T>(
  page: Page,
  path: string,
  input: unknown,
): Promise<T> {
  const response = await page.request.post(`/api/trpc/${path}`, {
    data: input ?? {},
  });
  const body = (await response.json()) as {
    result?: { data: T };
    error?: { message: string };
  };
  if (!body.result) throw new Error(`${path}: ${body.error?.message}`);
  return body.result.data;
}

function keptRulebook(): string {
  const hash = hashOf(brunchOrdersProcess.instructions.text);
  const folder = path.join('fixtures', BRUNCH_ORDERS_ID, 'rulebooks');
  const version = readdirSync(folder).find((entry) =>
    entry.endsWith(`-${hash}`),
  );
  if (!version)
    throw new Error(`No rulebook is kept for instructions ${hash}.`);
  const { head } = JSON.parse(
    readFileSync(path.join(folder, version, 'revisions.json'), 'utf8'),
  ) as { head: string };
  return head;
}

export function asKeptRulebook<T>(frozen: T, fingerprint: string): T {
  return JSON.parse(
    JSON.stringify(frozen).replaceAll(fingerprint, keptRulebook()),
  ) as T;
}

export async function seedKeptRulebooks(page: Page): Promise<void> {
  await call(page, 'rules.get', {
    text: brunchOrdersProcess.instructions.text,
  });
}

export async function startKeptRun(
  page: Page,
  process: 'brunch-orders' | 'brunch-orders-direct',
  additionalInstructions: string | null = null,
): Promise<Outputs['runs']['start']> {
  const { versions } = await call<Outputs['instructions']['list']>(
    page,
    'instructions.list',
    { process },
  );
  return call(page, 'runs.start', {
    process,
    instructions: versions.at(-1)!.hash,
    additionalInstructions,
  });
}
