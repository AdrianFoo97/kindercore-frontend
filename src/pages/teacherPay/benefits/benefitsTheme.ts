import { STAFF } from '../../../components/common/staffTheme.js';

// Look of the teacher Benefits & perks page: the staff app's colours (staffTheme.ts, the v4 look); gold for the top tier.
export const C = {
  bg: '#f8fafc', card: STAFF.card, border: 'transparent', divider: STAFF.hairline,
  text: STAFF.plum, body: STAFF.ink, muted: STAFF.dusk, accent: STAFF.violet, accentText: STAFF.violetText,
  accentSoft: STAFF.lilac, gold: '#B45309', goldSoft: '#FFFBEB', good: '#047857', goodSoft: '#DCFCE7',
  wait: '#B45309', waitSoft: STAFF.amberBg, track: STAFF.track,
};

/** The high-performer tier's premium gold — the Pay page's High Performer gold (#eab308). `deep` is its text (4.9:1). */
export const GOLD = {
  ring: '#eab308', deep: '#a16207', text: '#854d0e',
  border: '#f5d565', divider: '#fdf0c2', glow: '0 4px 16px rgba(234,179,8,0.16)',
  wash: 'linear-gradient(180deg, #fffbeb 0%, #ffffff 120px)',
  tile: 'linear-gradient(135deg, #fef9c3 0%, #fde68a 100%)', pill: '#fef9c3',
};
