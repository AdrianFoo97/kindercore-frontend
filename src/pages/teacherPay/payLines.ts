// The pay lines' shared words: their status kinds, one line of a pay breakdown, and how ringgit is written. One copy for
// the admin compensation page and the staff app's My pay breakdown.

/** Status grammar — central palette so badges read identically across sections. */
export type RewardStatus =
  | 'guaranteed'         // Always paid — Basic Salary
  | 'confirmed-when-met' // Fixed amount, paid IF condition is met — KPI, Attendance, Training, Commission
  | 'variable'           // Variable amount, NOT guaranteed — Profit Sharing, Annual Bonus
  | 'earned'
  | 'in-progress'
  | 'pending'
  | 'unlocked'
  | 'locked'
  | 'eligible'
  | 'not-eligible'
  | 'achieved';

/** One line of a pay breakdown: Basic salary, an allowance (with its parts, for a parent allowance). */
export type BreakdownLine = {
  icon: any; label: string; amount: number; status: RewardStatus; accent: string;
  sub?: string; muted?: boolean; breakdownItems?: { name: string; amount: number }[];
};

/** "RM 2,400". */
export function rm(v: number): string {
  return `RM ${v.toLocaleString('en-MY')}`;
}
