import { readFileSync } from 'node:fs';

import { DATA_TABS } from '@/lib/processes/brunch-orders/data';
import type { SheetRead } from '@/lib/sheets/composio';

import type { DataTab, KeptRead } from './records';

const snapshot = JSON.parse(
  readFileSync('fixtures/brunch-orders/sheet-snapshot.json', 'utf8'),
) as SheetRead;

export const capturedTabs = (): DataTab[] =>
  DATA_TABS.map((name) => ({
    name,
    values: structuredClone(
      (snapshot.valueRanges.find((vr) => vr.range.startsWith(name))?.values ??
        []) as unknown[][],
    ),
  }));

export const capturedRead = (tabs: DataTab[] = capturedTabs()): KeptRead => ({
  id: 'test',
  readAt: snapshot.readAt,
  source: 'captured',
  spreadsheet: { title: null, url: '' },
  tabs,
});
