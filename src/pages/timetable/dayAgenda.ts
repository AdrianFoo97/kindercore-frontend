// Staff app → Timetable on a phone → the List view (user's mock-up, 2026-12-27): one day as an agenda — each block in
// start-time order, the free time inside someone's working hours between them, and the end of the day last. Pure.

type Timed = { startMinute: number; durationMinutes: number };

/** Free time shorter than this isn't shown. */
export const MIN_FREE_MINUTES = 15;
/** Free time this long or longer is a tall box; shorter is a slim row. */
export const TALL_FREE_MINUTES = 60;
/** "Plan task" opens the new task for at most this long (and never longer than the free time). */
export const PLAN_MAX_MINUTES = 60;

export type AgendaRow<T> =
  | { kind: 'item'; startMinute: number; item: T }
  | { kind: 'free'; startMinute: number; durationMinutes: number }
  | { kind: 'end'; startMinute: number };

/**
 * The day's rows. `work` = the working hours to look for free time in (null: none — a class, a day they don't work, or
 * hours not set). Items outside the hours still show; free time never does. Overlapping items follow one another.
 */
export function dayAgenda<T extends Timed>(items: T[], work: { from: number; to: number } | null): AgendaRow<T>[] {
  const sorted = items.map((item, i) => ({ item, i })).sort((a, b) => a.item.startMinute - b.item.startMinute || a.i - b.i).map(x => x.item);
  const rows: AgendaRow<T>[] = sorted.map(item => ({ kind: 'item', startMinute: item.startMinute, item }));
  if (work && work.to > work.from) {
    let cursor = work.from;
    for (const it of sorted) {
      const start = Math.min(it.startMinute, work.to);
      if (start - cursor >= MIN_FREE_MINUTES) rows.push({ kind: 'free', startMinute: cursor, durationMinutes: start - cursor });
      cursor = Math.max(cursor, it.startMinute + it.durationMinutes);
    }
    if (work.to - cursor >= MIN_FREE_MINUTES) rows.push({ kind: 'free', startMinute: cursor, durationMinutes: work.to - cursor });
  }
  const lastEnd = Math.max(...sorted.map(it => it.startMinute + it.durationMinutes), work?.to ?? -Infinity);
  // Stable: an item and free time never start together, so start order alone places the free rows.
  rows.sort((a, b) => a.startMinute - b.startMinute);
  if (Number.isFinite(lastEnd)) rows.push({ kind: 'end', startMinute: lastEnd });
  return rows;
}

/** "30 min", "1 hour", "1 hour 30 min", "2 hours". */
export function durationText(minutes: number): string {
  const h = Math.floor(minutes / 60), m = minutes % 60;
  return [h ? `${h} hour${h > 1 ? 's' : ''}` : '', m ? `${m} min` : ''].filter(Boolean).join(' ');
}

/** The time column: "8:30" and "AM". */
export function columnTime(minute: number): { hm: string; half: 'AM' | 'PM' } {
  const h = Math.floor(minute / 60) % 24;
  return { hm: `${h % 12 || 12}:${String(minute % 60).padStart(2, '0')}`, half: h < 12 ? 'AM' : 'PM' };
}

/** "8:30–9:30 AM"; across noon "11:30 AM–12:30 PM". Whole hours drop ":00" ("9–10 AM"). */
export function shortRange(startMinute: number, durationMinutes: number): string {
  const end = startMinute + durationMinutes;
  const part = (m: number) => { const h = Math.floor(m / 60) % 24, mm = m % 60; return `${h % 12 || 12}${mm ? `:${String(mm).padStart(2, '0')}` : ''}`; };
  const half = (m: number) => (Math.floor(m / 60) % 24 < 12 ? 'AM' : 'PM');
  return half(startMinute) === half(end) ? `${part(startMinute)}–${part(end)} ${half(end)}` : `${part(startMinute)} ${half(startMinute)}–${part(end)} ${half(end)}`;
}
