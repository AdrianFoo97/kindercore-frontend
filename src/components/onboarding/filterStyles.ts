import type React from 'react';

// Filter bar styling for the onboarding pages (students and staff) — one
// floating card of chip rows, so every filter dimension reads as a sibling.

export const toolbarCard: React.CSSProperties = {
  display: 'flex', flexDirection: 'column', gap: 14,
  padding: '12px 14px', marginBottom: 16,
  background: '#fff',
  border: '1px solid #e2e8f0',
  borderRadius: 14,
  boxShadow: '0 1px 4px rgba(0,0,0,0.06)',
};

export const filterRow: React.CSSProperties = {
  display: 'flex', alignItems: 'center', gap: 8,
  overflowX: 'auto', WebkitOverflowScrolling: 'touch',
  scrollbarWidth: 'none', msOverflowStyle: 'none',
};

export const filterLabel: React.CSSProperties = {
  fontSize: 11, color: '#64748b', fontWeight: 600,
  whiteSpace: 'nowrap', textTransform: 'uppercase',
  letterSpacing: '0.06em', minWidth: 64,
};

export const clearFiltersBtn: React.CSSProperties = {
  marginLeft: 'auto',
  padding: '4px 10px', borderRadius: 6, fontSize: 12, fontWeight: 500,
  cursor: 'pointer', border: 'none', background: 'none', color: '#64748b',
  whiteSpace: 'nowrap', flexShrink: 0,
  display: 'flex', alignItems: 'center', gap: 5,
};

// A phone row: the label (and Clear filters) on a header line, the chips below
// running to the card's edges (the card has 14 px side padding). 4 px above and
// below keep each chip's 44 px touch area inside the scrolling row.
export const phoneFilterHeader: React.CSSProperties = {
  display: 'flex', justifyContent: 'space-between', alignItems: 'center',
};

export const phoneChipRow: React.CSSProperties = {
  ...filterRow,
  margin: '2px -14px -4px', padding: '4px 14px', scrollPaddingLeft: 14,
};

// Spread over chipStyle on a phone: about 36 px visible, 44 px to touch.
export const phoneChipSize: React.CSSProperties = { padding: '8px 12px', fontSize: 13 };

export function chipStyle(active: boolean, color: string, bg: string, muted: boolean): React.CSSProperties {
  return {
    padding: '5px 11px', borderRadius: 8, fontSize: 12, fontWeight: 600,
    cursor: 'pointer', border: '1px solid', transition: 'all 0.12s',
    whiteSpace: 'nowrap', flexShrink: 0,
    background: active ? color : muted ? '#f8fafc' : bg,
    color: active ? '#fff' : muted ? '#64748b' : color,
    borderColor: active ? color : 'transparent',
    display: 'flex', alignItems: 'center', gap: 6,
  };
}

export function chipCount(active: boolean, color: string, muted = false): React.CSSProperties {
  return {
    fontSize: 11, fontWeight: 700,
    padding: '0 6px', borderRadius: 8,
    background: active ? 'rgba(255,255,255,0.22)' : 'rgba(0,0,0,0.06)',
    color: active ? '#fff' : muted ? '#64748b' : color,
    fontVariantNumeric: 'tabular-nums',
  };
}
