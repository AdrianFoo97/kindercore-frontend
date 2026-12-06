// A staff member's dates (staff-records.md §14): the confirmation date's rules — the server checks the same, in the same
// words (staffDates.logic) — and the time between two Career History dots. Days are 'YYYY-MM-DD'. Pure, unit-tested.

/** Why this confirmation date can't be saved with these other dates, or null. A missing confirmation date is fine. */
export function confirmationProblem(confirmed: string | null, joined: string | null, lastDay: string | null, today: string): string | null {
  if (!confirmed) return null;
  if (confirmed > today) return 'The confirmation date can’t be in the future.';
  if (joined && confirmed < joined) return 'The confirmation date can’t be before the join date.';
  if (lastDay && confirmed > lastDay) return 'The confirmation date can’t be after the last working day.';
  return null;
}

const parts = (day: string) => day.slice(0, 10).split('-').map(Number) as [number, number, number];
const dayNumber = (day: string) => { const [y, m, d] = parts(day); return Date.UTC(y, m - 1, d) / 86_400_000; };

/**
 * The time from one day to a later one, in completed calendar months (BR-STAFF-26): under a month in days ("Same day",
 * "1 day", "12 days"), under a year in months ("3 mo"), else "1 yr 2 mo" / "2 yr". `from` after `to` reads as "Same day".
 */
export function durationLabel(from: string, to: string): string {
  if (to <= from) return 'Same day';
  const [fy, fm, fd] = parts(from);
  const [ty, tm, td] = parts(to);
  const months = (ty - fy) * 12 + (tm - fm) - (td < fd ? 1 : 0);
  if (months < 1) {
    const days = dayNumber(to) - dayNumber(from);
    return days === 1 ? '1 day' : `${days} days`;
  }
  if (months < 12) return `${months} mo`;
  const years = Math.floor(months / 12);
  const rest = months % 12;
  return rest ? `${years} yr ${rest} mo` : `${years} yr`;
}

/**
 * Under the newest dot (BR-STAFF-27): how long they've been at it — up to today, or to their last working day once they've
 * left — "7 mo so far"; a dot dated ahead reads "Starts in 12 days".
 */
export function soFarLabel(newest: string, today: string, lastDay: string | null): string {
  if (newest > today) return `Starts in ${durationLabel(today, newest)}`;
  const until = lastDay && lastDay < today ? lastDay : today;
  return `${durationLabel(newest, until)} so far`;
}
