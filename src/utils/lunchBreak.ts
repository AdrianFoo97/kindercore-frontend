// Lunch break: every teacher gets the default set in Settings → Operations →
// Working day, unless their own is set on Edit Teacher. It's taken off the
// time they can be planned each day (the same rule the server applies).
// Pure, unit-tested. (Payroll's hours have their own rule and don't use this.)

export const LUNCH_SETTING = 'planner_lunch_minutes';
export const DEFAULT_LUNCH_MINUTES = 60;
export const MAX_LUNCH_MINUTES = 240;

/** The default from the settings map — DEFAULT_LUNCH_MINUTES when unset or not a number. */
export function defaultLunch(settings: Record<string, unknown> | undefined): number {
  const v = settings?.[LUNCH_SETTING];
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN;
  return Number.isFinite(n) && n >= 0 ? n : DEFAULT_LUNCH_MINUTES;
}

/** Minutes as "7 h 30 min" — a teacher's time to plan each day. */
export const hoursLabel = (m: number) => {
  const h = Math.floor(Math.max(0, m) / 60), r = Math.max(0, m) % 60;
  return [h ? `${h} h` : '', r ? `${r} min` : '', !h && !r ? '0 h' : ''].filter(Boolean).join(' ');
};

/** A teacher's lunch: their own when set, else the default. */
export const lunchOf = (t: { lunchBreakMinutes?: number | null }, fallback: number) => t.lunchBreakMinutes ?? fallback;

/** What's wrong with a typed lunch length, or null. (Kept as typed — never clamped.) */
export function lunchProblem(text: string): string | null {
  if (text.trim() === '') return 'Enter the lunch break in minutes.';
  const n = Number(text);
  if (!Number.isInteger(n) || n < 0) return 'Use a whole number of minutes.';
  if (n > MAX_LUNCH_MINUTES) return `At most ${MAX_LUNCH_MINUTES} minutes.`;
  return null;
}
