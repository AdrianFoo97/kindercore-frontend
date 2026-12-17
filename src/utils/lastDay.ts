// A staff member's Last Working Day in words — the Planner's chip, HR's points list and the redemptions list. Days are
// Malaysian calendar dates ('YYYY-MM-DD'); `today` is too (todayInMalaysia()).

const DAY_MONTH = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const DAY_MONTH_YEAR = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

/** "31 Dec", or "2 Jan 2027" outside today's year. */
export function shortDay(day: string, today: string): string {
  const d = new Date(`${day}T00:00:00Z`);
  return (day.slice(0, 4) === today.slice(0, 4) ? DAY_MONTH : DAY_MONTH_YEAR).format(d);
}

/** The chip note: "Last day today", "Last day 31 Dec", or "Last day 2 Jan 2027" outside this Malaysian year. */
export function lastDayText(lastDay: string, today: string): string {
  return lastDay === today ? 'Last day today' : `Last day ${shortDay(lastDay, today)}`;
}

/** How long ago a Malaysian day was: "Today", "Yesterday", "17 days ago". */
export function daysAgoText(day: string, today: string): string {
  const days = Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${day}T00:00:00Z`)) / 86_400_000);
  if (days <= 0) return 'Today';
  if (days === 1) return 'Yesterday';
  return `${days} days ago`;
}

/** Someone whose Last Working Day has passed: "Left 27 Nov". */
export const leftDayText = (lastDay: string, today: string): string => `Left ${shortDay(lastDay, today)}`;
