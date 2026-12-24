import { dayOfMonth, monthAbbr } from './eventDisplay.js';

// An event's date tile — month over day — the one copy for Home's Coming up (44) and the board / Past notices (36)
// (design: event rows; BR-EV-22). What it says is also in words beside it, so it's hidden from screen readers.

export type DateTileTone = 'upcoming' | 'accent' | 'today' | 'off' | 'ended';

const VIOLET = '#7c3aed';
const SIZES = { 44: { radius: 12, day: 18 }, 36: { radius: 10, day: 16 } } as const;

/**
 * `today`: violet, on the event's day(s). `accent`: an upcoming day — a violet month on a soft violet tile (Home).
 * `off`: postponed or cancelled — outlined, the day struck through, so it never
 * reads as a date still on. `ended`: outlined and grey (Past notices).
 */
export default function EventDateTile({ day, size, tone }: { day: string; size: 36 | 44; tone: DateTileTone }) {
  const { radius, day: dayPx } = SIZES[size];
  const outlined = tone === 'off' || tone === 'ended';
  const month = tone === 'today' || tone === 'accent' ? VIOLET : outlined ? '#64748b' : '#475569';
  const date = tone === 'today' ? VIOLET : outlined ? '#64748b' : '#0f172a';
  return (
    <span aria-hidden style={{
      width: size, height: size, flexShrink: 0, boxSizing: 'border-box', borderRadius: radius, display: 'flex', flexDirection: 'column',
      alignItems: 'center', justifyContent: 'center', fontVariantNumeric: 'tabular-nums',
      background: tone === 'today' || tone === 'accent' ? '#f5f3ff' : outlined ? '#ffffff' : '#f1f5f9', border: outlined ? '1px solid #e2e8f0' : 'none',
    }}>
      <span style={{ fontSize: 11, fontWeight: 800, color: month, lineHeight: 1 }}>{monthAbbr(day)}</span>
      <span style={{
        fontSize: dayPx, fontWeight: 800, color: date, lineHeight: 1.1,
        textDecoration: tone === 'off' ? 'line-through' : 'none', textDecorationThickness: tone === 'off' ? 2 : undefined,
      }}>{dayOfMonth(day)}</span>
    </span>
  );
}
