import { DAY_END, DAY_START, SNAP_MINUTES } from './timeline.js';

// Operations Planner — the look and small helpers the planner parts share.

export const C = {
  bg: '#f1f5f9',
  card: '#ffffff',
  border: '#e2e8f0',
  text: '#0f172a',
  muted: '#64748b',
  primary: '#5a67d8', // the admin indigo (same as FormModal / Navbar) — one accent per surface
  primaryLight: '#eef2ff',
  danger: '#ef4444',
  warning: '#f59e0b',
  success: '#22c55e',
};

export const PRESET_COLORS = [
  '#ef4444', '#f97316', '#f59e0b', '#84cc16', '#22c55e',
  '#14b8a6', '#06b6d4', '#3b82f6', '#6366f1', '#8b5cf6',
  '#a855f7', '#d946ef', '#ec4899', '#f43f5e', '#64748b',
];

export const TASK_CATEGORIES: Array<{ value: string; label: string }> = [
  { value: 'TEACHING', label: 'Teaching' },
  { value: 'ADMIN', label: 'Admin' },
  { value: 'DUTY', label: 'Duty' },
  { value: 'BREAK', label: 'Break' },
  { value: 'OTHER', label: 'Other' },
];


// ── Lengths (BR-PLAN-113; ADR 0057): the one list every lesson / task / block length picker offers ──

/** The shortest block, the step between lengths, and the longest lesson or task (the server's MIN / MAX_BLOCK_MINUTES). */
export const MIN_BLOCK_MINUTES = 15;
export const LENGTH_STEP_MINUTES = 15;
export const MAX_BLOCK_MINUTES = 240;

/** 15 min to 4 h, every 15 minutes. */
export const LENGTH_CHOICES: readonly number[] = Array.from({ length: (MAX_BLOCK_MINUTES - MIN_BLOCK_MINUTES) / LENGTH_STEP_MINUTES + 1 }, (_, i) => MIN_BLOCK_MINUTES + i * LENGTH_STEP_MINUTES);

/** The choices plus `current` when it's saved off the list (a 20-minute lunch part, a 5-hour lesson) — kept, never rounded (BR-PLAN-114). */
export function lengthChoicesWith(current: number | null | undefined): number[] {
  return current == null || LENGTH_CHOICES.includes(current) ? [...LENGTH_CHOICES] : [...LENGTH_CHOICES, current].sort((a, b) => a - b);
}

/** "15 min", "1 h", "1 h 15 min", "4 h" — how every length is written (never "1.5 hours"). */
export const lengthLabel = (m: number): string => [Math.floor(m / 60) ? `${Math.floor(m / 60)} h` : '', m % 60 ? `${m % 60} min` : ''].filter(Boolean).join(' ');

export function minutesToTime(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  const ampm = h >= 12 ? 'PM' : 'AM';
  const h12 = h > 12 ? h - 12 : h === 0 ? 12 : h;
  return `${h12}:${m.toString().padStart(2, '0')} ${ampm}`;
}

export function generateTimeSlots(): number[] {
  const slots: number[] = [];
  for (let m = DAY_START; m < DAY_END; m += SNAP_MINUTES) slots.push(m);
  return slots;
}

export function hexToRgba(hex: string, alpha: number): string {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/** Compute column layout for overlapping blocks within a day */
export const inputStyle: React.CSSProperties = {
  width: '100%', padding: '8px 10px', fontSize: 13, border: `1px solid ${C.border}`,
  borderRadius: 6, outline: 'none', boxSizing: 'border-box',
};

export const selectStyle: React.CSSProperties = {
  ...inputStyle, appearance: 'auto' as const,
};

export const btnPrimary: React.CSSProperties = {
  padding: '8px 16px', fontSize: 13, fontWeight: 600, color: '#fff',
  background: C.primary, border: 'none', borderRadius: 6, cursor: 'pointer',
};

export const btnDanger: React.CSSProperties = {
  ...btnPrimary, background: C.danger,
};

export const btnGhost: React.CSSProperties = {
  padding: '8px 16px', fontSize: 13, fontWeight: 600, color: C.muted,
  background: 'transparent', border: `1px solid ${C.border}`, borderRadius: 6, cursor: 'pointer',
};

export const labelStyle: React.CSSProperties = {
  display: 'block', fontSize: 12, fontWeight: 600, color: C.muted, marginBottom: 4,
};

export const TASK_CATS_GLOBAL = ['TEACHING', 'ADMIN', 'DUTY', 'BREAK', 'OTHER'];
export const TASK_COLORS_GLOBAL: Record<string, string> = { TEACHING: '#ef4444', ADMIN: '#3b82f6', DUTY: '#f97316', BREAK: '#22c55e', OTHER: '#6b7280' };

