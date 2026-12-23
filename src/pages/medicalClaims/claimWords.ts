import { formatMoney } from '../../utils/money.js';
import { malaysiaClock, malaysiaDay } from '../../utils/malaysiaDate.js';
import { MEDICAL_CLAIM_LIMITS, type Approval, type ClaimStatus, type HistoryLine, type Period, type StaffClaim } from '../../api/medicalClaims.js';

// Medical claims' words and form rules (medical-claims.md BR-MED-8 to 22; UI-CONVENTIONS §5 "Medical claims"). Pure:
// amounts, periods, what a claim approves, statuses, history lines, and why a form can't be saved yet. The limits come
// from api/medicalClaims.ts (mirrored from the server).

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "RM 1,234.50" from whole sen. */
export const senText = (sen: number): string => formatMoney(sen / 100);

/** "12 Dec" — a day this year; "12 Dec 2025" otherwise. */
export function dayText(day: string, today: string): string {
  const [y, m, d] = day.slice(0, 10).split('-').map(Number);
  return `${d} ${MONTHS[m - 1]}${String(y) === today.slice(0, 4) ? '' : ` ${y}`}`;
}

/** "3 Mar 2025" — always with the year. */
export function fullDayText(day: string): string {
  const [y, m, d] = day.slice(0, 10).split('-').map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
}

const PERIOD_WORD: Record<Period, string> = { MONTH: 'month', QUARTER: 'quarter', YEAR: 'year' };
/** "a quarter" — "RM 200.00 a quarter". */
export const perPeriod = (p: Period): string => `a ${PERIOD_WORD[p]}`;
/** "this quarter" — a short summary. */
export const thisPeriod = (p: Period): string => `this ${PERIOD_WORD[p]}`;
export const PERIOD_CHOICES: { key: Period; text: string }[] = [
  { key: 'MONTH', text: 'Monthly' }, { key: 'QUARTER', text: 'Quarterly' }, { key: 'YEAR', text: 'Yearly' },
];

/** BR-MED-12 in words, for a claim less was approved on — null when all of it was. */
export function approvalText(c: { amountSen: number; approvedSen: number; approval: Approval }): string | null {
  if (c.approval === 'FULL') return null;
  return `${senText(c.approvedSen)} of ${senText(c.amountSen)} approved: limit reached.`;
}

/** The form's "what it approves" notice (UC-MED-3 step 2), for what's left in the visit date's period. */
export function willApproveText(amountSen: number, leftSen: number): string {
  const approved = Math.min(amountSen, leftSen);
  if (approved === amountSen) return `${senText(amountSen)} will be approved.`;
  const capped = `${senText(approved)} of ${senText(amountSen)} will be approved: limit reached.`;
  return approved === 0 ? `${capped} Nothing to pay.` : capped;
}

/** HR's status pills (UI-CONVENTIONS §5): To pay amber (HR has something to do), Paid green, Nothing to pay grey. */
export const HR_STATUS: Record<ClaimStatus, { bg: string; color: string; label: string }> = {
  TO_PAY: { bg: '#fffbeb', color: '#b45309', label: 'To pay' },
  PAID: { bg: '#ecfdf5', color: '#047857', label: 'Paid' },
  NOTHING_TO_PAY: { bg: '#f1f5f9', color: '#475569', label: 'Nothing to pay' },
};

/** "Paid 10 Oct" / "To pay" / "Nothing to pay". */
export function hrStatusText(c: Pick<StaffClaim, 'status' | 'paidOn'>, today: string): string {
  return c.status === 'PAID' && c.paidOn ? `Paid ${dayText(c.paidOn, today)}` : HR_STATUS[c.status].label;
}

/** The staff member's words: "To be paid" (not HR's "To pay": they're the one being paid), "Paid 20 Dec", "Nothing to pay". */
export function staffStatusText(c: Pick<StaffClaim, 'status' | 'paidOn'>, today: string): string {
  if (c.status === 'PAID' && c.paidOn) return `Paid ${dayText(c.paidOn, today)}`;
  return c.status === 'TO_PAY' ? 'To be paid' : 'Nothing to pay';
}

// ── Money as typed ────────────────────────────────────────────────────────────────────────────────────────────────

/** Typed ringgit ("120", "120.5", "120.50") as whole sen, or null when it isn't a plain amount. Never rounds. */
export function senOf(text: string): number | null {
  const t = text.trim();
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return null;
  const [r, s = ''] = t.split('.');
  return Number(r) * 100 + Number(s.padEnd(2, '0'));
}

/** "200.00" — sen as the money box shows it. */
export const senInput = (sen: number): string => (sen / 100).toFixed(2);

/** Why a typed amount isn't one we take (`min` sen: 1 for a claim or the school's limit, 0 for an own limit), or null. */
export function amountProblem(text: string, min: number, empty: string): string | null {
  const t = text.trim();
  if (t === '') return empty;
  if (/^\d+\.$/.test(t)) return 'Add the sen, e.g. 15.50.';
  if (/^\d+\.\d{3,}$/.test(t)) return 'Use at most 2 decimal places.';
  const sen = senOf(t);
  if (sen === null) return 'Use numbers only, e.g. 15.00.';
  if (sen < min) return min === 0 ? 'Use RM 0.00 or more.' : 'Use more than RM 0.00.';
  if (sen > MEDICAL_CLAIM_LIMITS.maxSen) return `Use ${senText(MEDICAL_CLAIM_LIMITS.maxSen)} or less.`;
  return null;
}

/** Nothing yet, or half typed ("15."): the form says so in grey, not as an error. */
export const amountUnfinished = (text: string): boolean => /^(\d+\.)?$/.test(text.trim());

// ── The claim form ────────────────────────────────────────────────────────────────────────────────────────────────

export interface ClaimDraft { teacherId: string; visitDate: string; clinic: string; amount: string; note: string }

/** What a claim's visit date is checked against (BR-MED-9). */
export interface PersonDates { name: string; joinDate: string; lastWorkingDay: string | null }

/** Why Save is off: `missing` (grey, still to fill in) or `wrong` (red). Null when it can be saved. */
export type FormProblem = { text: string; tone: 'missing' | 'wrong' } | null;

/** A real calendar day, "YYYY-MM-DD". */
export const isDay = (d: string): boolean => /^\d{4}-\d{2}-\d{2}$/.test(d) && new Date(`${d}T00:00:00Z`).toISOString().slice(0, 10) === d;

/** Whether a visit date can't be: in the future, before the join date, after the last working day (BR-MED-9). */
export function visitDateProblem(day: string, who: PersonDates | null, today: string): string | null {
  if (day > today) return 'The date of visit can’t be in the future.';
  if (!who) return null;
  const first = who.name.split(' ')[0];
  if (day < who.joinDate) return `The visit is before ${first}’s join date, ${fullDayText(who.joinDate)}.`;
  if (who.lastWorkingDay && day > who.lastWorkingDay) return `The visit is after ${first}’s last working day, ${fullDayText(who.lastWorkingDay)}.`;
  return null;
}

/** The first thing keeping the claim form's Save off, in the form's order (UI-CONVENTIONS §5 "Record claim pop-up"). */
export function claimFormProblem(d: ClaimDraft, who: PersonDates | null, today: string): FormProblem {
  if (!d.teacherId) return { text: 'Choose who it’s for.', tone: 'missing' };
  if (!d.visitDate) return { text: 'Add the date of visit.', tone: 'missing' };
  if (!isDay(d.visitDate)) return { text: 'Add the date of visit.', tone: 'wrong' };
  const dateProblem = visitDateProblem(d.visitDate, who, today);
  if (dateProblem) return { text: dateProblem, tone: 'wrong' };
  if (!d.clinic.trim()) return { text: 'Add the clinic.', tone: 'missing' };
  if (d.clinic.trim().length > MEDICAL_CLAIM_LIMITS.clinicMax) return { text: `Use ${MEDICAL_CLAIM_LIMITS.clinicMax} characters or fewer for the clinic.`, tone: 'wrong' };
  const amount = amountProblem(d.amount, 1, 'Enter the amount.');
  if (amount) return { text: amount, tone: amountUnfinished(d.amount) ? 'missing' : 'wrong' };
  if (d.note.trim().length > MEDICAL_CLAIM_LIMITS.noteMax) return { text: `Use ${MEDICAL_CLAIM_LIMITS.noteMax} characters or fewer for the note.`, tone: 'wrong' };
  return null;
}

// ── History ───────────────────────────────────────────────────────────────────────────────────────────────────────

/** "12 Dec, 10:42 AM" — with the year when it isn't this one ("12 Dec 2025, 10:42 AM"). Malaysian day and time. */
const at = (iso: string, today: string) => {
  const d = new Date(iso);
  const { hour, minute } = malaysiaClock(d);
  return `${dayText(malaysiaDay(d), today)}, ${hour % 12 || 12}:${String(minute).padStart(2, '0')} ${hour < 12 ? 'AM' : 'PM'}`;
};
const num = (v: unknown) => (typeof v === 'number' ? v : 0);
const str = (v: unknown) => (typeof v === 'string' ? v : '');

/** One history step in words (UI-CONVENTIONS §5 "History"); an edit names each field it changed. */
export function historyText(line: HistoryLine, today: string): { text: string; when: string } {
  const when = at(line.at, today);
  const b = line.before ?? {};
  const a = line.after ?? {};
  switch (line.kind) {
    case 'RECORDED': return { text: `Recorded by ${line.byName}`, when };
    case 'PAID': {
      const ref = str(a.reference);
      return { text: `Marked paid by ${line.byName} · paid ${dayText(str(a.paidOn), today)}${ref ? ` · ref ${ref}` : ''}`, when };
    }
    case 'NOT_PAID': return { text: `Marked not paid by ${line.byName}: ${line.reason ?? ''}`, when };
    case 'DELETED': return { text: `Deleted by ${line.byName}`, when };
    case 'EDITED': {
      const changes: string[] = [];
      if (num(b.amountSen) !== num(a.amountSen)) changes.push(`Amount ${senText(num(b.amountSen))} → ${senText(num(a.amountSen))}`);
      if (str(b.visitDate) !== str(a.visitDate)) changes.push(`Date of visit ${dayText(str(b.visitDate), today)} → ${dayText(str(a.visitDate), today)}`);
      if (str(b.clinic) !== str(a.clinic)) changes.push(`Clinic ${str(b.clinic)} → ${str(a.clinic)}`);
      if (str(b.note) !== str(a.note)) changes.push('Note changed');
      if (num(b.approvedSen) !== num(a.approvedSen)) changes.push(`Approved ${senText(num(b.approvedSen))} → ${senText(num(a.approvedSen))}`);
      return { text: `Changed by ${line.byName}${changes.length ? `: ${changes.join(' · ')}` : ''}`, when };
    }
    default: return { text: `Changed by ${line.byName}`, when };
  }
}

/** The Pay hub row's summary: "RM 80.00 left this quarter" · "None left this quarter" · "Not covered" · "Not set up yet". */
export function leftSummary(current: { period: Period; limitSen: number; leftSen: number } | null): string {
  if (!current) return 'Not set up yet';
  if (current.limitSen === 0) return 'Not covered';
  return current.leftSen === 0 ? `None left ${thisPeriod(current.period)}` : `${senText(current.leftSen)} left ${thisPeriod(current.period)}`;
}

const firstOf = (name: string | null | undefined): string | null => name?.trim().split(/\s+/)[0] || null;

/** The Pay hub row for someone who isn't the owner: "Only Aisyah sees these". */
export const onlyOwnerSees = (name: string | null | undefined): string => `Only ${firstOf(name) ?? 'the staff member'} sees these`;

/** The staff page's band for someone who isn't the owner (no guessed pronoun). */
export const onlyOwnerSeesClaims = (name: string | null | undefined): string => `Only ${firstOf(name) ?? 'the staff member'} sees these medical claims here.`;
