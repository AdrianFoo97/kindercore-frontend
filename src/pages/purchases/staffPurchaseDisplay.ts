// The teacher app's Requests: how a request's submit time reads there. The admin Shopping List keeps fmtMoment's full
// date (purchaseDisplay.ts).

const MALAYSIA = 'Asia/Kuala_Lumpur';
const PARTS = new Intl.DateTimeFormat('en-GB', {
  weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', hourCycle: 'h12', timeZone: MALAYSIA,
});

/** A moment's date and time pieces on the Malaysian clock. */
function malaysianParts(at: Date): Record<string, string> {
  return Object.fromEntries(PARTS.formatToParts(at).map(p => [p.type, p.value]));
}

/** "Wed 30 Dec, 10:10 am" this Malaysian year; "Tue 30 Dec 2025, 10:10 am" another year. */
export function fmtSubmitted(iso: string, now = new Date()): string {
  const at = malaysianParts(new Date(iso));
  const year = at.year === malaysianParts(now).year ? '' : ` ${at.year}`;
  return `${at.weekday} ${at.day} ${at.month}${year}, ${at.hour}:${at.minute} ${at.dayPeriod.toLowerCase()}`;
}
