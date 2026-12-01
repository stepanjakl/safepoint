const ZONE = 'Europe/London';

const DAY_MONTH = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  timeZone: ZONE,
});

const FULL = new Intl.DateTimeFormat('en-GB', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  timeZone: ZONE,
});

const TIME = new Intl.DateTimeFormat('en-GB', {
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
  timeZone: ZONE,
});

const DAY_KEY = new Intl.DateTimeFormat('en-CA', {
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  timeZone: ZONE,
});

function dayKey(at: Date): string {
  return DAY_KEY.format(at);
}

function previousDayKey(key: string): string {
  const [year, month, day] = key.split('-').map(Number);
  return new Date(Date.UTC(year!, month! - 1, day! - 1))
    .toISOString()
    .slice(0, 10);
}

export function runDay(iso: string, now: Date = new Date()): string {
  const at = new Date(iso);
  const key = dayKey(at);
  if (key === dayKey(now)) return 'Today';
  if (key === previousDayKey(dayKey(now))) return 'Yesterday';
  const parts = Object.fromEntries(
    DAY_MONTH.formatToParts(at).map((part) => [part.type, part.value]),
  );
  return `${(parts.month ?? '').slice(0, 3)} ${parts.day}`;
}

export function runTime(iso: string): string {
  return TIME.format(new Date(iso));
}

export function runStamp(iso: string): string {
  const at = new Date(iso);
  const parts = Object.fromEntries(
    FULL.formatToParts(at).map((part) => [part.type, part.value]),
  );
  const month = (parts.month ?? '').slice(0, 3);
  return `${parts.weekday} ${parts.day} ${month} · ${TIME.format(at)}`;
}
