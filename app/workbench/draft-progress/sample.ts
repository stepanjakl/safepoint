import frozen from '@/e2e/fixtures/brunch-orders-rules.json';
import snapshot from '@/fixtures/brunch-orders/sheet-snapshot.json';
// eslint-disable-next-line @typescript-eslint/no-restricted-imports -- read by the server-rendered page only
import { definitionSetSchema } from '@/lib/engine/types';

export function sampleDraft() {
  const [, ...products] = snapshot.valueRanges[0]!.values;
  return {
    set: definitionSetSchema.parse(frozen),
    names: Object.fromEntries(
      products.map((row) => [String(row[0]), String(row[1])] as const),
    ),
  };
}
