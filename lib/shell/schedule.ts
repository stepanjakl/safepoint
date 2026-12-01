export const WEEKDAYS = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
] as const;

export type Weekday = (typeof WEEKDAYS)[number];

export type ProcessSchedule = {
  enabled: boolean;
  cadence: 'daily' | 'weekly';
  day: Weekday;
  time: string;
  timezone: string;
};

export function scheduleLabel(schedule: ProcessSchedule): string {
  if (!schedule.enabled) return 'Manual only. Runs when a person starts it.';
  const when =
    schedule.cadence === 'daily'
      ? `Daily · ${schedule.time}`
      : `Weekly · ${schedule.day} ${schedule.time}`;
  return `${when} · ${schedule.timezone}`;
}
