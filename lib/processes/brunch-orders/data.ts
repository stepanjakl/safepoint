import type { DataShape, DefinitionSubject } from '@/lib/engine/subject';
import type { SystemLink } from '@/lib/shell/system-links';
import type { SourceUse } from '@/lib/sources/model';

const DATA = {
  records: {
    tabs: ['Products', 'Stock', 'Sales', 'Deliveries'],
    key: 'sku',
    name: 'product',
  },
  lookups: [
    { tab: 'Parameters', key: 'category', via: 'category', as: 'category' },
  ],
  types: {
    ripe: { kind: 'yes_no' },
    counted_day: { kind: 'weekday' },
    counted_time: { kind: 'time_of_day' },
    counted_at: { kind: 'datetime', timeZone: 'Europe/London' },
    delivery_day: { kind: 'weekday' },
    delivery_time: { kind: 'time_of_day' },
    cutoff_day: { kind: 'weekday' },
    cutoff_time: { kind: 'time_of_day' },
  },
  output: { tab: 'Orders', key: 'sku' },
  timing: {
    timeZone: 'Europe/London',
    opens: { day: 'Sat', minutes: 7 * 60 },
    since: {
      count_age_hours: {
        at: 'counted_at',
        day: 'counted_day',
        time: 'counted_time',
        kind: 'observed',
      },
    },
    until: {
      hours_until_cutoff: { day: 'cutoff_day', time: 'cutoff_time' },
    },
    moments: {
      counted: {
        at: 'counted_at',
        day: 'counted_day',
        time: 'counted_time',
        kind: 'observed',
        label: 'stock count',
      },
      cutoff: {
        day: 'cutoff_day',
        time: 'cutoff_time',
        kind: 'deadline',
        label: 'supplier’s cutoff',
      },
      delivery: {
        day: 'delivery_day',
        time: 'delivery_time',
        kind: 'next',
        label: 'delivery',
      },
    },
  },
} satisfies DataShape;

export const DATA_TABS = [
  ...DATA.records.tabs,
  ...DATA.lookups.map((lookup) => lookup.tab),
];

export const SHEET_USE: SourceUse = {
  source: 'brunch-store-sheet',
  inputs: DATA_TABS,
  outputs: [DATA.output.tab],
};

export const SHEET_INPUTS: SystemLink[] = DATA_TABS.map((tab) => ({
  id: tab,
  label: tab,
  icon: 'sheet',
  direction: 'input',
  file: `Google Sheet · ${tab}`,
}));

export const SUBJECT: DefinitionSubject = {
  record: { singular: 'product', plural: 'products' },
  data: DATA,
  proposal: [{ id: 'order', label: 'order', unit: 'units', none: 0, min: 0 }],
  reader: 'store owner',
};

export const CAPTURED_READ = 'fixtures/brunch-orders/sheet-snapshot.json';
