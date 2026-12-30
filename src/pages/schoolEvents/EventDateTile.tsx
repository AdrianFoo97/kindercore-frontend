import { STAFF, STAFF_RADIUS } from '../../components/common/staffTheme.js';
import { dayOfMonth, monthAbbr, monthShort } from './eventDisplay.js';

// An event's date tile — the one copy for Home's Coming up (44), the admin board (36) and the staff board / Past notices
// ('board', 40×44) (design: event rows; BR-EV-22). What it says is also in words beside it, so it's hidden from screen
// readers.

export type DateTileTone = 'upcoming' | 'accent' | 'today' | 'off' | 'ended';
/** 44: Home's Coming up. 36: a board row in the admin look. 'board': a staff board row (the v4 look). */
export type DateTileSize = 36 | 44 | 'board';

const VIOLET = '#7c3aed';
const SQUARE = { 44: { radius: 12, day: 18 }, 36: { radius: 10, day: 16 } } as const;

/**
 * `today`: violet, on the event's day(s). `accent`: an upcoming day — a violet month on a soft violet tile (Home).
 * `off`: postponed or cancelled — outlined, the day struck through, so it never
 * reads as a date still on. `ended`: outlined and grey (Past notices).
 */
export default function EventDateTile({ day, size, tone }: { day: string; size: DateTileSize; tone: DateTileTone }) {
  return size === 'board' ? <BoardDateTile day={day} tone={tone} /> : <SquareDateTile day={day} size={size} tone={tone} />;
}

const outlinedTone = (tone: DateTileTone) => tone === 'off' || tone === 'ended';
const struck = (tone: DateTileTone): React.CSSProperties =>
  tone === 'off' ? { textDecoration: 'line-through', textDecorationThickness: 2 } : {};

/** Home's and the admin board's tile: month over day, in a rounded square. */
function SquareDateTile({ day, size, tone }: { day: string; size: 36 | 44; tone: DateTileTone }) {
  const { radius, day: dayPx } = SQUARE[size];
  const outlined = outlinedTone(tone);
  const month = tone === 'today' || tone === 'accent' ? VIOLET : outlined ? '#64748b' : '#475569';
  const date = tone === 'today' ? VIOLET : outlined ? '#64748b' : '#0f172a';
  return (
    <span aria-hidden style={{
      width: size, height: size, flexShrink: 0, boxSizing: 'border-box', borderRadius: radius, display: 'flex', flexDirection: 'column',
      alignItems: 'center', justifyContent: 'center', fontVariantNumeric: 'tabular-nums',
      background: tone === 'today' || tone === 'accent' ? '#f5f3ff' : outlined ? '#ffffff' : '#f1f5f9', border: outlined ? '1px solid #e2e8f0' : 'none',
    }}>
      <span style={{ fontSize: 11, fontWeight: 800, color: month, lineHeight: 1 }}>{monthAbbr(day)}</span>
      <span style={{ fontSize: dayPx, fontWeight: 800, color: date, lineHeight: 1.1, ...struck(tone) }}>{dayOfMonth(day)}</span>
    </span>
  );
}

/** The staff board's tile fills and text, by tone: day first, then month. */
const BOARD_TONES: Record<DateTileTone, { bg: string; day: string; month: string }> = {
  today: { bg: STAFF.violet, day: '#ffffff', month: '#ffffff' },
  accent: { bg: STAFF.lilac, day: STAFF.violetText, month: STAFF.violetText },
  upcoming: { bg: STAFF.tileFill, day: STAFF.ink, month: STAFF.dusk },
  ended: { bg: STAFF.card, day: STAFF.dusk, month: STAFF.dusk },
  off: { bg: STAFF.card, day: STAFF.dusk, month: STAFF.dusk },
};

/** The staff board's soft tile, 40×44: the day big on top, the month small under it ("Jan"). */
function BoardDateTile({ day, tone }: { day: string; tone: DateTileTone }) {
  const c = BOARD_TONES[tone];
  return (
    <span aria-hidden style={{
      width: 40, height: 44, flexShrink: 0, boxSizing: 'border-box', borderRadius: STAFF_RADIUS.tile, display: 'flex', flexDirection: 'column',
      alignItems: 'center', justifyContent: 'center', fontVariantNumeric: 'tabular-nums', background: c.bg,
      border: outlinedTone(tone) ? `1px solid ${STAFF.outline}` : 'none',
    }}>
      <span style={{ fontSize: 16, fontWeight: 800, color: c.day, lineHeight: 1, ...struck(tone) }}>{dayOfMonth(day)}</span>
      <span style={{ fontSize: 11, fontWeight: 700, color: c.month, lineHeight: 1, marginTop: 2 }}>{monthShort(day)}</span>
    </span>
  );
}
