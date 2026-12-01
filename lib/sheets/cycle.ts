export const WEEKDAYS = [
  'Mon',
  'Tue',
  'Wed',
  'Thu',
  'Fri',
  'Sat',
  'Sun',
] as const;
export type Weekday = (typeof WEEKDAYS)[number];

export type LocalDate = { year: number; month: number; day: number };
export type DayTime = { day: Weekday; minutes: number };

const MINUTE = 60_000;

function parts(instant: number, timeZone: string) {
  const values = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      weekday: 'short',
    })
      .formatToParts(new Date(instant))
      .map((p) => [p.type, p.value]),
  );
  return {
    year: Number(values.year),
    month: Number(values.month),
    day: Number(values.day),
    minutes: Number(values.hour) * 60 + Number(values.minute),
    weekday: values.weekday as Weekday,
  };
}

function offsetAt(instant: number, timeZone: string) {
  const p = parts(instant, timeZone);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day) + p.minutes * MINUTE;
  return asUtc - Math.floor(instant / MINUTE) * MINUTE;
}

export function zonedInstant(
  date: LocalDate,
  minutes: number,
  timeZone: string,
): number {
  const wall = Date.UTC(date.year, date.month - 1, date.day) + minutes * MINUTE;
  const first = wall - offsetAt(wall, timeZone);
  return wall - offsetAt(first, timeZone);
}

function addDays(date: LocalDate, days: number): LocalDate {
  const d = new Date(Date.UTC(date.year, date.month - 1, date.day + days));
  return {
    year: d.getUTCFullYear(),
    month: d.getUTCMonth() + 1,
    day: d.getUTCDate(),
  };
}

export function mondayOf(instant: number, timeZone: string): LocalDate {
  const p = parts(instant, timeZone);
  return addDays(
    { year: p.year, month: p.month, day: p.day },
    -WEEKDAYS.indexOf(p.weekday),
  );
}

export function inWeek(
  monday: LocalDate,
  at: DayTime,
  timeZone: string,
): number {
  return zonedInstant(
    addDays(monday, WEEKDAYS.indexOf(at.day)),
    at.minutes,
    timeZone,
  );
}

export function latestAtOrBefore(
  at: DayTime,
  runAt: number,
  timeZone: string,
): number {
  const monday = mondayOf(runAt, timeZone);
  const thisWeek = inWeek(monday, at, timeZone);
  return thisWeek <= runAt
    ? thisWeek
    : inWeek(addDays(monday, -7), at, timeZone);
}

export function firstAfter(
  at: DayTime,
  runAt: number,
  timeZone: string,
): number {
  const monday = mondayOf(runAt, timeZone);
  const thisWeek = inWeek(monday, at, timeZone);
  return thisWeek > runAt ? thisWeek : inWeek(addDays(monday, 7), at, timeZone);
}

export function deadlineBefore(
  deadline: DayTime,
  opens: DayTime,
  runAt: number,
  timeZone: string,
): number {
  return latestAtOrBefore(
    deadline,
    firstAfter(opens, runAt, timeZone),
    timeZone,
  );
}

export function hoursBetween(from: number, to: number) {
  return (to - from) / 3_600_000;
}
