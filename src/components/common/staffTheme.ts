import type { CSSProperties } from 'react';

// The staff app's look, one copy for every staff page (the v4 look, Home's pass-b family; decided 2026-12-31): colours,
// radii and the shared type styles. Each staff page's own palette points here. Admin screens never use it. Every text
// pair was checked at 4.5:1 or more (figures below).

export const STAFF = {
  /** Headings, names, titles, labels, unread titles. 15.2:1 on white. */
  plum: '#2E1065',
  /** Body text, read titles, block times. 11.7:1 on white. */
  ink: '#3B3355',
  /** Secondary text, meta lines, hour labels, inactive day names. 7.6:1 on white, 6.4:1 on lilac. */
  dusk: '#57506B',
  /** Fills: the chosen day, the now line, primary buttons, the unread dot (white text on it 5.7:1). */
  violet: '#7C3AED',
  /** Small accent text: links, the whose pill, "Retry", "Add task". 7.1:1 on white, 6.0:1 on lilac. */
  violetText: '#6D28D9',
  /** The staff tab bar's lit tab, on its glass pill. */
  violetDeep: '#5B21B6',
  /** Soft fills: secondary buttons, icon circles, the segmented track. */
  lilac: '#EDE9FE',
  /** The softest fill. */
  lilacSoft: '#F5F3FF',
  /** A progress track's empty part (Home's way to the next rank). */
  track: '#DDD6FE',
  /** Lines inside white cards. */
  hairline: '#F0EBFD',
  /** An outlined tile's edge on white (a date that's off or ended) — firmer than the hairline, so the tile still reads. */
  outline: '#E2E8F0',
  /** A quiet tile's fill on white (an upcoming date). */
  tileFill: '#F3F1F8',
  /** Chevrons and decorative glyphs only, never text (3.6:1, enough for non-text). */
  chevron: '#8B84A0',
  card: '#FFFFFF',
  /** "Required", the Action required count (6.4:1). */
  amberText: '#92400E',
  amberBg: '#FEF3C7',
  errorText: '#B91C1C',
  errorBg: '#FEE2E2',
} as const;

export const STAFF_RADIUS = { hero: 28, group: 24, banner: 20, block: 14, tile: 14, pill: 999 } as const;

/** A staff page's title — 30 on a phone, 24 from 768 px: `--staff-h1-size`, set once in main.tsx's global style. */
export const STAFF_H1: CSSProperties = { margin: 0, fontSize: 'var(--staff-h1-size, 30px)', fontWeight: 800, letterSpacing: '-0.02em', lineHeight: 1.1, color: STAFF.plum };
/** A page's sections (Home). */
export const STAFF_H2: CSSProperties = { margin: '0 2px 12px', fontSize: 20, fontWeight: 800, letterSpacing: '-0.01em', lineHeight: 1.25, color: STAFF.plum };
/** A list's groups (Notices). */
export const STAFF_H3: CSSProperties = { margin: '0 2px 12px', fontSize: 17, fontWeight: 800, letterSpacing: '-0.01em', lineHeight: 1.3, color: STAFF.plum };
/** A group card: white on the wash, no border, no shadow. */
export const STAFF_CARD: CSSProperties = { background: STAFF.card, borderRadius: STAFF_RADIUS.group, overflow: 'hidden' };
/** The staff primary button's look: a violet pill, white 15/800. Each caller sets its own height, width and padding. */
export const STAFF_PRIMARY_PILL: CSSProperties = {
  border: 'none', borderRadius: STAFF_RADIUS.pill, background: STAFF.violet, color: '#fff',
  fontSize: 15, fontWeight: 800, fontFamily: 'inherit', cursor: 'pointer',
};

/**
 * Where something a teacher flagged stands, on a staff page (Around school): its text / dot colour and soft fill. Red is
 * kept for real problems (Urgent), never a status. Admin pages keep their own status colours.
 */
export type StaffStatusTone = 'waiting' | 'moving' | 'done' | 'off';
export const STAFF_STATUS: Record<StaffStatusTone, { fg: string; bg: string }> = {
  /** Open, Waiting for approval, Needs changes. */
  waiting: { fg: STAFF.amberText, bg: STAFF.amberBg },
  /** In progress, Parent informed, Approved, In review, On trial. */
  moving: { fg: STAFF.violetText, bg: STAFF.lilac },
  /** Resolved, Bought, an approved guide. */
  done: { fg: '#047857', bg: '#ECFDF5' },
  /** Not buying, Withdrawn, Not approved. */
  off: { fg: STAFF.dusk, bg: STAFF.tileFill },
};
