import type { Frequency, SendForPeriod, StaffCourse, StaffProof, TrainingCounts } from '../../api/externalTraining.js';
import { shortDayText } from '../../utils/malaysiaDate.js';
import { semesterText } from '../payIncentives/incentiveWords.js';
import { fullDayText } from '../medicalClaims/claimWords.js';
import { FREQUENCY_CHOICES, ONCE_ONLY, periodText } from './trainingWords.js';

// The staff's own external training pages' words (the designer's spec §10, words from §10.8). Pure, and no semester
// maths: every fact comes from the server's read; dates are plain YYYY-MM-DD strings compared as strings.


/** "12 Feb", with the year only when it isn't the shown semester's ("4 Feb 2025"). */
export const staffDate = (day: string, shownSemester: string): string => shortDayText(day, shownSemester);

/** "Once a semester" · "Once a year" · "Once only". */
export const frequencyWords = (frequency: Frequency): string => FREQUENCY_CHOICES.find(c => c.value === frequency)?.text ?? '';

/** Under the course's name: "Mandatory, once a year"; a course no longer on their list: how often alone. */
export function courseKindText(course: Pick<StaffCourse, 'mandatory' | 'frequency' | 'removed'>): string {
  const often = frequencyWords(course.frequency);
  if (course.removed) return often;
  return `${course.mandatory ? 'Mandatory' : 'Optional'}, ${often.charAt(0).toLowerCase()}${often.slice(1)}`;
}

/** A row's status word: "To do", "Waiting for approval", "Not approved", "Done 12 Feb", "Not done". */
export function statusWord(course: Pick<StaffCourse, 'status' | 'done'>, shownSemester: string): string {
  switch (course.status) {
    case 'TO_DO': return 'To do';
    case 'WAITING': return 'Waiting for approval';
    case 'NOT_APPROVED': return 'Not approved';
    case 'NOT_DONE': return 'Not done';
    case 'DONE': return course.done ? `Done ${staffDate(course.done.on, shownSemester)}` : 'Done';
  }
}

/** "Sent for Jan – Jun 2027, waiting" / "Sent for 2026, waiting": a proof waiting that counts for another period. */
export const waitingForText = (frequency: Frequency, waitingFor: string): string => `Sent for ${periodText(frequency, waitingFor)}, waiting`;

export const whyText = (reason: string): string => `Why: ${reason}`;

export const NO_LONGER_ON_LIST = 'No longer on your list';

/** The list's group headings: "This semester" / "This year" / "Once only" now; "Jul – Dec 2026" / "2026" earlier. */
export function groupHeading(frequency: Frequency, semester: string, isCurrent: boolean): string {
  if (frequency === 'ONCE') return ONCE_ONLY;
  if (isCurrent) return frequency === 'YEAR' ? 'This year' : 'This semester';
  return periodText(frequency, semester);
}

/** A proof's second meta line when it counts for another period: "Counts for 2026"; once only "Counts from Jan – Jun 2027". */
export const proofCountsText = (frequency: Frequency, proof: Pick<StaffProof, 'semester'>): string =>
  frequency === 'ONCE' ? `Counts from ${semesterText(proof.semester)}` : `Counts for ${periodText(frequency, proof.semester)}`;

export const PROOF_PILL: Record<StaffProof['status'], string> = { WAITING: 'Waiting', APPROVED: 'Approved', REJECTED: 'Not approved' };

/** View Staff App: "Viewing Aisyah’s training. Only Aisyah can send proof." */
export const viewingTrainingText = (firstName: string): string => `Viewing ${firstName}’s training. Only ${firstName} can send proof.`;

export const AFTER_LAST_DAY = 'You can’t send or withdraw proofs after your last working day.';

// ── My training's card (§10.6) ──────────────────────────────────────────────────────────────────────────────────────

export interface CardWords {
  /** "1 of 3 done" / "Done"; null with no mandatory course (then no bar either). */
  count: string | null;
  /** The bar's share done, 0–1; null with no bar. */
  share: number | null;
  finished: boolean;
  line: string;
  ariaLabel: string;
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** The card's words from the default read's summary, or null when there is no live course (no card, BR-TRN-25). */
export function cardWords({ mandatory, optional }: { mandatory: TrainingCounts; optional: TrainingCounts }): CardWords | null {
  if (mandatory.total > 0) {
    const finished = mandatory.done === mandatory.total;
    if (finished) return { count: 'Done', share: 1, finished, line: 'All attended', ariaLabel: `External training, all ${mandatory.total} done` };
    const left = [mandatory.toDo > 0 && `${mandatory.toDo} to do`, mandatory.waiting > 0 && `${mandatory.waiting} waiting`].filter(Boolean).join(', ');
    const count = `${mandatory.done} of ${mandatory.total} done`;
    return { count, share: mandatory.done / mandatory.total, finished, line: left, ariaLabel: `External training, ${count}` };
  }
  if (optional.total === 0) return null;
  const line = `${plural(optional.total, 'optional course', 'optional courses')}${optional.waiting > 0 ? `, ${optional.waiting} waiting` : ''}`;
  return { count: null, share: null, finished: false, line, ariaLabel: `External training, ${line}` };
}

// ── Send proof (§10.4) ──────────────────────────────────────────────────────────────────────────────────────────────

export type SendTone = 'error' | 'info';

/**
 * The line under the date attended, the first that applies: in the future, before the first day that may be sent, its
 * period already done, a proof for it already waiting (both + " Pick a date in ⟨the one open period⟩." when only one is
 * left), or — a good date for another period than the one shown — "Counts for ⟨period⟩.". Null for none. Never changes
 * the date.
 */
export function proofDateLine(day: string, o: { today: string; frequency: Frequency; sendFor: SendForPeriod[] | null }): { text: string; tone: SendTone } | null {
  if (!day) return null;
  if (day > o.today) return { text: 'The date can’t be in the future.', tone: 'error' };
  const first = o.sendFor?.[0]?.from;
  if (first && day < first) return { text: `Pick a date on or after ${fullDayText(first)}.`, tone: 'error' };
  const period = o.sendFor?.find(p => p.from <= day && day <= p.to);
  if (!period) return null;
  const name = periodText(o.frequency, period.semester);
  const open = [...new Set(o.sendFor!.filter(p => p.state === 'OPEN').map(p => periodText(o.frequency, p.semester)))];
  const tail = open.length === 1 ? ` Pick a date in ${open[0]}.` : '';
  if (period.state === 'DONE') return { text: `${name} is already done.${tail}`, tone: 'error' };
  if (period.state === 'WAITING') return { text: `A proof for ${name} is already waiting.${tail}`, tone: 'error' };
  return period.countsForShown ? null : { text: `Counts for ${name}.`, tone: 'info' };
}

/** Whether there is anything to send for the course now: live, To do or Not approved, and a period open (once only: always). */
export function canSendFor(course: Pick<StaffCourse, 'removed' | 'status'>, sendFor: SendForPeriod[] | null): boolean {
  if (course.removed || (course.status !== 'TO_DO' && course.status !== 'NOT_APPROVED')) return false;
  return sendFor === null || sendFor.some(p => p.state === 'OPEN');
}

export const PROOF_NOTE_MAX = 500;
