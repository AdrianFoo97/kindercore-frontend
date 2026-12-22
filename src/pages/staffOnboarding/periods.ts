// Staff onboarding by period (FB-109; ADR 0043; UI-CONVENTIONS §5 "Staff onboarding"): the words for a period's name,
// its dates and its count, shared by HR's page, My onboarding, the Home card and HR's list. The server works out the
// periods and dates; this only says them. Pure, unit-tested.

import type { CurrentPeriod, DatedTask, GroupKey, MyOnboardingPageData, OnboardingGroup, OnboardingSummary, When, WhenPeriod } from '../../api/staffOnboarding.js';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

const PERIOD_NAMES: Record<WhenPeriod, string> = {
  beforeStart: 'Before start', firstDay: 'First day', week1: 'Week 1', week2: 'Week 2',
  month1: 'Month 1', month2: 'Month 2', month3: 'Month 3',
};

/** "Week 2", "Day 45", "Any time". */
export function periodName(key: GroupKey): string {
  if (key === 'any') return 'Any time';
  if (typeof key === 'number') return `Day ${key}`;
  return PERIOD_NAMES[key];
}

const parts = (day: string) => { const [y, m, d] = day.split('-').map(Number); return { y, m: m - 1, d }; };
const yearOf = (day: string) => Number(day.slice(0, 4));

/** "10 Jan", or "10 Jan 2028" when it isn't this year (no `today`: always with the year). */
export function shortDay(day: string, today?: string): string {
  const p = parts(day);
  return `${p.d} ${MONTHS[p.m].slice(0, 3)}${!today || p.y !== yearOf(today) ? ` ${p.y}` : ''}`;
}

/** "17 January", or "17 January 2028" when it isn't this year. */
export function longDay(day: string, today: string): string {
  const p = parts(day);
  return `${p.d} ${MONTHS[p.m]}${p.y !== yearOf(today) ? ` ${p.y}` : ''}`;
}

/** "4 January 2027" — always with the year (start dates). */
export function fullDay(day: string): string {
  const p = parts(day);
  return `${p.d} ${MONTHS[p.m]} ${p.y}`;
}

/** "11 – 17 Jan", "28 Jan – 3 Feb", "28 Dec 2026 – 3 Jan 2027" (the year only when it isn't this year). */
function range(start: string, end: string, today: string): string {
  const a = parts(start), b = parts(end);
  const thisYear = yearOf(today);
  if (a.y !== b.y) return `${shortDay(start)} – ${shortDay(end)}`;
  const year = b.y !== thisYear ? ` ${b.y}` : '';
  if (a.m === b.m) return `${a.d} – ${b.d} ${MONTHS[b.m].slice(0, 3)}${year}`;
  return `${a.d} ${MONTHS[a.m].slice(0, 3)} – ${b.d} ${MONTHS[b.m].slice(0, 3)}${year}`;
}

/**
 * The dates beside a period's name: overdue "Was due 10 Jan"; Any time "No due date"; a one-day period "4 Jan"; Before
 * start and a day number "Due 3 Jan"; a span "11 – 17 Jan".
 */
export function periodDates(g: Pick<OnboardingGroup, 'key' | 'state' | 'start' | 'due'>, today: string): string {
  if (!g.due) return 'No due date';
  if (g.state === 'overdue') return `Was due ${shortDay(g.due, today)}`;
  if (g.key === 'beforeStart' || typeof g.key === 'number') return `Due ${shortDay(g.due, today)}`;
  if (!g.start || g.start === g.due) return shortDay(g.due, today);
  return range(g.start, g.due, today);
}

/** The count at a period's right: "2 overdue", "All 3 done", "1 of 3 done". */
export function periodCount(g: Pick<OnboardingGroup, 'state' | 'tasks'>): string {
  const total = g.tasks.length;
  const done = g.tasks.filter(t => t.done).length;
  if (g.state === 'done') return total === 1 ? 'Done' : `All ${total} done`;
  if (g.state === 'overdue') return `${g.tasks.filter(t => t.overdue).length} overdue`;
  return `${done} of ${total} done`;
}

/** Overdue, open now and Any time start open; later and all-ticked periods start folded (settled when the page opens). */
export const opensOpen = (g: Pick<OnboardingGroup, 'state'>) => g.state === 'overdue' || g.state === 'open' || g.state === 'any';

/** A stable id for a period on the page. */
export const groupId = (key: GroupKey) => `period-${String(key)}`;

/** HR's list and page: "Week 2", "Starts on 4 Jan 2027", "After Month 3". */
export function currentPeriodLabel(p: CurrentPeriod): string {
  if (p.kind === 'startsOn') return `Starts on ${shortDay(p.day)}`;
  if (p.kind === 'afterMonth3') return 'After Month 3';
  return PERIOD_NAMES[p.key];
}

/** "1 HR task, 2 of their own" — or null when nothing is overdue. */
export function overdueLine(s: Pick<OnboardingSummary, 'overdue'>): string | null {
  const { hr, own } = s.overdue;
  const bits = [hr ? `${hr} HR ${hr === 1 ? 'task' : 'tasks'}` : null, own ? `${own} of their own` : null].filter(Boolean);
  return bits.length ? bits.join(', ') : null;
}

/** What's left before onboarding can be completed: "2 HR tasks and 1 of their own left." / "Set up the HR tasks first." / null. */
export function leftToComplete(s: Pick<OnboardingSummary, 'done' | 'total'>): string | null {
  if (s.total.hr === 0) return 'Set up the HR tasks first.';
  const hr = s.total.hr - s.done.hr;
  const own = s.total.own - s.done.own;
  const bits = [hr ? `${hr} HR ${hr === 1 ? 'task' : 'tasks'}` : null, own ? `${own} of their own` : null].filter(Boolean);
  return bits.length ? `${bits.join(' and ')} left.` : null;
}

/** Both lists done (and HR's isn't empty): ready to complete. */
export const readyToComplete = (s: Pick<OnboardingSummary, 'done' | 'total'>) => leftToComplete(s) === null;

/** "HR tasks: 2 added, 1 removed." / "HR tasks: only the order, descriptions or links changed." */
export function updateLine(label: string, u: { added: number; removed: number }): string {
  const bits = [u.added ? `${u.added} added` : null, u.removed ? `${u.removed} removed` : null].filter(Boolean);
  return bits.length ? `${label}: ${bits.join(', ')}.` : `${label}: only the order, descriptions, links or times changed.`;
}

/** A setting's When, for the editor's dropdown and hint. */
export const WHEN_CHOICES: { value: WhenPeriod | 'any' | 'day'; label: string; hint: string }[] = [
  { value: 'any', label: 'Any time', hint: 'No due date, never overdue.' },
  { value: 'beforeStart', label: 'Before start', hint: 'Due the day before the start date.' },
  { value: 'firstDay', label: 'First day', hint: 'Due on the start date.' },
  { value: 'week1', label: 'Week 1', hint: 'Days 1 to 7.' },
  { value: 'week2', label: 'Week 2', hint: 'Days 8 to 14.' },
  { value: 'month1', label: 'Month 1', hint: 'Day 15 to the end of the first month.' },
  { value: 'month2', label: 'Month 2', hint: 'The second month.' },
  { value: 'month3', label: 'Month 3', hint: 'The third month.' },
  { value: 'day', label: 'A day number…', hint: 'The start date is day 1.' },
];

/** The dropdown's value for a stored When. */
export const whenChoiceOf = (w: When | undefined): WhenPeriod | 'any' | 'day' => (w === undefined ? 'any' : typeof w === 'number' ? 'day' : w);

/** Why a typed day number can't be saved — or null. Empty and wrong are told apart (BR-ONB-8). */
export function dayNumberProblem(text: string): { kind: 'empty' | 'wrong'; message: string } | null {
  const t = text.trim();
  if (!t) return { kind: 'empty', message: 'Enter a day number.' };
  if (!/^\d+$/.test(t) || Number(t) < 1 || Number(t) > 365) return { kind: 'wrong', message: 'Use a whole number from 1 to 365.' };
  return null;
}

/** One row on the Home card: the task, and the line under it ("Was due 10 Jan" / "Due 17 Jan"; Any time: none). */
export interface HomeCardRow { task: DatedTask; overdue: boolean; dueLine: string | null; dueLong: string | null }

/**
 * The Home card (BR-ONB-35; UI-CONVENTIONS §5 "Home card"): what's due now and unticked — overdue and open periods,
 * earliest due first (the server's order), then Any time. Before the start nothing is due yet, so everything unticked is
 * "more later". `laterCount` is every unticked task not shown.
 */
export function homeCardTasks(d: Pick<MyOnboardingPageData, 'groups' | 'today' | 'started' | 'dayOne'>): { rows: HomeCardRow[]; laterCount: number; startsOn: string } {
  const unticked = d.groups.flatMap(g => g.tasks.filter(t => !t.done));
  const now = d.started ? d.groups.filter(g => g.state === 'overdue' || g.state === 'open' || g.state === 'any') : [];
  const ordered = [...now.filter(g => g.key !== 'any'), ...now.filter(g => g.key === 'any')];
  const rows = ordered.flatMap(g => g.tasks.filter(t => !t.done).map(t => ({
    task: t,
    overdue: t.overdue,
    dueLine: !g.due ? null : t.overdue ? `Was due ${shortDay(g.due, d.today)}` : `Due ${shortDay(g.due, d.today)}`,
    dueLong: g.due ? `was due ${longDay(g.due, d.today)}` : null,
  })));
  return { rows, laterCount: unticked.length - rows.length, startsOn: fullDay(d.dayOne) };
}
