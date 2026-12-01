import { readFileSync } from 'node:fs';

import { TRPCError } from '@trpc/server';

import { hashOf } from '@/lib/engine/fingerprint';
import { keepText, TEXT } from '@/lib/engine/set.fixture';
import { definitionSetSchema, type DefinitionSet } from '@/lib/engine/types';
import { BRUNCH_ORDERS_DEFINITIONS as owner } from '@/lib/processes/brunch-orders/process';
import { saveSet } from '@/server/storage/rules/rulebooks';

import { appRouter } from './root';

export const caller = () =>
  appRouter.createCaller({
    request: new Request('http://localhost:3000/api/trpc'),
  });

export async function failure(promise: Promise<unknown>) {
  const error = await promise.then(
    () => null,
    (thrown: unknown) => thrown,
  );
  if (!(error instanceof TRPCError)) throw new Error('Expected a TRPCError.');
  return { code: error.code, message: error.message };
}

export const accepted: DefinitionSet = {
  ...definitionSetSchema.parse(
    JSON.parse(
      readFileSync('e2e/fixtures/brunch-orders-accepted.json', 'utf8'),
    ),
  ),
  hash: hashOf(TEXT),
};

export const outdated: DefinitionSet = {
  ...accepted,
  definitions: accepted.definitions.map((d) =>
    d.formula?.includes('record.ripe')
      ? {
          ...d,
          formula: d.formula.replace('!record.ripe', '!(record.ripe == "yes")'),
        }
      : d,
  ),
};

export const keepAsCurrent = async (set: DefinitionSet) => {
  await keepText();
  return saveSet(owner, set);
};
