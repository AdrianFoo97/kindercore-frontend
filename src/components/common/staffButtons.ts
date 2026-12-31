import type { CSSProperties } from 'react';
import { STAFF, STAFF_PRIMARY_PILL } from './staffTheme.js';

/** Filled primary: the staff primary pill, 48 high, full width. */
export const primaryButton: CSSProperties = {
  ...STAFF_PRIMARY_PILL,
  display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, width: '100%', minHeight: 48, textDecoration: 'none',
};

/** A control the viewer can't use: still there, greyed (not faded — fading fails contrast), with the reason in words under it. */
// Grey enough to read as a real button on the lilac page wash (user, 2026-12-30: the paler grey all but disappeared).
// Lilac-grey on the staff look, its words dusk at 5.96:1.
// Spread over primaryButton's `border: 'none'`, so the edge is a whole border; border-box keeps the button 48 high.
export const offStyle: CSSProperties = {
  background: '#E6E2EE', color: STAFF.dusk, border: '1px solid #CFC8DD', boxSizing: 'border-box', cursor: 'default',
};
