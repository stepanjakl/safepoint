'use client';

import { useMemo, useSyncExternalStore } from 'react';
import {
  createStoredRecord,
  isObject,
  oneOf,
  parseStored,
  recordOf,
} from '../stored-record';
import {
  WEEKDAYS,
  type ProcessSchedule,
  type Weekday,
} from '@/lib/shell/schedule';

type Override = Partial<{
  enabled: boolean;
  cadence: 'daily' | 'weekly';
  day: Weekday;
  time: string;
}>;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const isCadence = oneOf(['daily', 'weekly'] as const);
const isDay = oneOf(WEEKDAYS);
const isOverrides = recordOf(
  (value): value is Override =>
    isObject(value) &&
    (value.enabled === undefined || typeof value.enabled === 'boolean') &&
    (value.cadence === undefined || isCadence(value.cadence)) &&
    (value.day === undefined || isDay(value.day)) &&
    (value.time === undefined ||
      (typeof value.time === 'string' && TIME.test(value.time))),
);
const store = createStoredRecord<Record<string, Override>>(
  'safepoint.schedules.v1',
  'safepoint:schedules',
);
const parse = (value: string | null) => parseStored(isOverrides, value, {});

export function useProcessSchedule(id: string, fallback: ProcessSchedule) {
  const raw = useSyncExternalStore(store.subscribe, store.read, store.server);
  const schedule = useMemo(
    () => ({ ...fallback, ...parse(raw)[id] }),
    [raw, id, fallback],
  );
  const update = (change: Partial<Omit<ProcessSchedule, 'timezone'>>) => {
    const all = parse(store.read());
    store.save({ ...all, [id]: { ...all[id], ...change } });
  };
  return [schedule, update] as const;
}
