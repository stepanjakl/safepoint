import type { DayTime } from '@/lib/sheets/cycle';
import type { FieldType } from '@/lib/sheets/field-types';
import type { SourceKind } from '@/lib/sources/model';

export type DefinitionSubject = {
  record: { singular: string; plural: string };
  data: DataShape;
  proposal: {
    id: string;
    label: string;
    unit: string;
    none?: number;
    min?: number;
  }[];
  reader: string;
};

export type DataShape = {
  source?: SourceKind;
  records: { tabs: string[]; key: string; name: string };
  lookups: { tab: string; key: string; via: string; as: string }[];
  types: Record<string, FieldType>;
  profile?: DataProfileTypes;
  output?: { tab: string; key: string };
  timing?: {
    timeZone: string;
    opens?: DayTime;
    since: Record<string, TimeColumns>;
    until: Record<string, TimeColumns>;
    moments?: Record<string, Moment>;
  };
};

export type DataProfileTypes = {
  id: string;
  confirmedAt: string | null;
  columns: {
    column: string;
    type: FieldType | null;
    label: string;
    blanksSeen: boolean;
    blank: 'skip' | 'fail' | null;
  }[];
};

export type TimeColumns =
  | { day: string; time: string; at?: undefined }
  | { at: string; day?: undefined }
  | DatedOrWeeklyMoment;

export type WeeklyMoment = {
  day: string;
  time: string;
  kind: 'observed' | 'deadline' | 'next';
  label?: string;
  at?: undefined;
};

export type DatedMoment = { at: string; label?: string; day?: undefined };

export type DatedOrWeeklyMoment = {
  at: string;
  day: string;
  time: string;
  kind: 'observed' | 'deadline' | 'next';
  label?: string;
};

export type Moment = WeeklyMoment | DatedMoment | DatedOrWeeklyMoment;

export const isDated = (
  columns: TimeColumns | Moment,
): columns is { at: string; day?: undefined } =>
  'at' in columns && !('day' in columns);

export const isDatedOrWeekly = (
  columns: TimeColumns | Moment,
): columns is DatedOrWeeklyMoment => 'at' in columns && 'day' in columns;
