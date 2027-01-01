import type { CourseProof, Frequency, RecordDone, TrainingCourse, WaitingProof } from '../../api/externalTraining.js';
import { malaysiaDay, shortDayText } from '../../utils/malaysiaDate.js';
import { firstNameOf } from '../hr/points/pointsHrUi.js';
import { semesterText } from '../payIncentives/incentiveWords.js';
import { fullDayText } from '../medicalClaims/claimWords.js';
import { tooLongByText } from '../../utils/tooLongText.js';

// External training's words (external-training.md; the designer's spec §7). Pure — one copy for the admin and staff
// screens.

export const FREQUENCY_CHOICES: { value: Frequency; text: string }[] = [
  { value: 'SEMESTER', text: 'Once a semester' },
  { value: 'YEAR', text: 'Once a year' },
  { value: 'ONCE', text: 'Once only' },
];

export const ALL_POSITIONS = 'All positions';
export const COUNTS_TOWARD = 'Counts toward the training allowance';

/**
 * The must-know line above Save when saved courses' frequency is being changed (BR-TRN-8, 20): their Done records stay,
 * and count by the new frequency. Null when none is.
 */
export function frequencyChangeText(
  saved: Pick<TrainingCourse, 'id' | 'name' | 'frequency'>[], drafts: { id?: string; frequency: Frequency }[],
): string | null {
  const changed = saved.filter(s => drafts.some(d => d.id === s.id && d.frequency !== s.frequency));
  if (changed.length === 0) return null;
  return changed.length === 1
    ? `Done marks already recorded for ${changed[0].name} will count by its new frequency.`
    : `Done marks already recorded for ${changed.length} courses will count by their new frequency.`;
}

/** "of the 2 optional courses that count" / "No optional course counts" — beside "At least [N]". */
export function countedOptionalText(counted: number): string {
  if (counted === 0) return 'No optional course counts';
  return counted === 1 ? 'of the 1 optional course that counts' : `of the ${counted} optional courses that count`;
}

// ── The staff record's Training section ─────────────────────────────────────────────────────────────────────────────

/** "This semester · Jan – Jun 2027" / "Jul – Dec 2026" — the heading of a semester's courses. */
export function semesterGroupText(semester: string, current: string, semesterName: string): string {
  return semester === current ? `This semester · ${semesterName}` : semesterName;
}

/** "This year · 2027" / "2026" — the heading of a year's courses, from `2027-S1`. */
export function yearGroupText(semester: string, current: string): string {
  const year = semester.slice(0, 4);
  return year === current.slice(0, 4) ? `This year · ${year}` : year;
}

export const ONCE_ONLY = 'Once only';
/** The heading of the courses kept as history: removed from the list, or no longer for their position, but Done. */
export const REMOVED_FROM_LIST = 'Removed from the list';

/** The courses of a record in the order the section shows them: by period (semester, year, once), mandatory first. */
export function recordGroups<T extends { frequency: Frequency; mandatory: boolean }>(courses: T[]): { frequency: Frequency; courses: T[] }[] {
  return FREQUENCY_CHOICES
    .map(({ value }) => ({ frequency: value, courses: courses.filter(c => c.frequency === value).sort((a, b) => Number(b.mandatory) - Number(a.mandatory)) }))
    .filter(g => g.courses.length > 0);
}

/** The band on someone's own record: why nothing can be changed or decided. */
export const OWN_TRAINING = 'This is your own training. Someone else records it and decides your proofs.';

/**
 * How a Done course was recorded, under its status: "Ticked by Lee, 3 Aug" (Malaysia time), "From proof, attended 12 Jul",
 * or, for a record older than this semester and the 5 before it, "Done Jan – Jun 2024, too long ago to change here". The
 * year shows only outside the year of the semester being looked at.
 */
export function recordedText(done: RecordDone, viewed: string): string {
  if (done.tooOld) return `Done ${semesterText(done.semester)}, too long ago to change here`;
  if (done.source === 'PROOF') return done.attendedOn ? `From proof, attended ${shortDayText(done.attendedOn, viewed)}` : 'From proof';
  const on = shortDayText(malaysiaDay(new Date(done.recordedAt)), viewed);
  // A recorder no longer in the system comes with no name.
  return done.recordedByName ? `Ticked by ${firstNameOf(done.recordedByName)}, ${on}` : `Ticked ${on}`;
}

/** The band when a semester's unsaved ticks were dropped because its record changed meanwhile (BR-DRAFT-11). */
export const trainingChangedText = (semester: string): string =>
  `The training for ${semesterText(semester)} was changed since you left it, so your ticks weren’t kept.`;

// ── Proofs on the staff record (the designer's spec §2 Card 1, §9.3 to §9.5) ─────────────────────────────────────────

/** A moment as a Malaysian day: "3 Mar", with the year only outside the year of `yearOf`. */
const sentDayText = (at: string, yearOf: string) => shortDayText(malaysiaDay(new Date(at)), yearOf);

/** The period a semester's record counts for: "2026" for a yearly course; "Jul – Dec 2026" for a semester's or a once-only one. */
export const periodText = (frequency: Frequency, semester: string): string =>
  frequency === 'YEAR' ? semester.slice(0, 4) : semesterText(semester);

/** Which period a proof is for: "For Jul – Dec 2026", "For 2026", or "Once only". */
const proofForText = (proof: Pick<WaitingProof, 'frequency' | 'semester'>) =>
  proof.frequency === 'ONCE' ? ONCE_ONLY : `For ${periodText(proof.frequency, proof.semester)}`;

/** A waiting proof's meta line: "For Jul – Dec 2026 · Attended 20 Dec 2026 · Sent 31 Dec 2026" (the year of the sending, from today's). */
export function waitingProofText(proof: Pick<WaitingProof, 'frequency' | 'semester' | 'attendedOn' | 'sentAt'>, current: string): string {
  return `${proofForText(proof)} · Attended ${fullDayText(proof.attendedOn)} · Sent ${sentDayText(proof.sentAt, current)}`;
}

/** Under a course whose proof waits: "Sent 3 Mar". */
export const proofSentText = (proof: Pick<CourseProof, 'sentAt'>, viewed: string) => `Sent ${sentDayText(proof.sentAt, viewed)}`;

/** Under a course whose proof was rejected: "Rejected by Siti, 2 Feb" ("Rejected 2 Feb" when the decider is gone). */
export function proofRejectedText(proof: Pick<CourseProof, 'decidedByName' | 'decidedAt'>, viewed: string): string {
  const on = proof.decidedAt ? sentDayText(proof.decidedAt, viewed) : '';
  if (!proof.decidedByName) return on ? `Rejected ${on}` : 'Rejected';
  return `Rejected by ${firstNameOf(proof.decidedByName)}${on ? `, ${on}` : ''}`;
}

/** Before Save, under a course ticked that has a proof waiting for the period: the save approves it (BR-TRN-17). */
export const tickApprovesText = (firstName: string) => `Saving approves ${firstName}’s proof.`;
/** Before Save, under a course Done from a proof that is unticked. */
export const UNTICK_PROOF = 'Saving makes it To do again. The proof stays in its history.';

export const rejectTitle = (firstName: string) => `Reject ${firstName}’s proof?`;
/** "First aid & CPR, attended 26 Feb 2027." */
export const rejectLine = (proof: Pick<WaitingProof, 'courseName' | 'attendedOn'>) => `${proof.courseName}, attended ${fullDayText(proof.attendedOn)}.`;
export const PROOF_REASON_MAX = 500;
/** The line under the reason: why Reject is off, or that the person sees it. */
export function rejectReasonText(firstName: string, reason: string): { text: string; tooLong: boolean } {
  const length = reason.trim().length;
  if (length > PROOF_REASON_MAX) return { text: tooLongByText(length, PROOF_REASON_MAX), tooLong: true };
  return { text: length === 0 ? `Add a reason. ${firstName} sees it.` : `${firstName} sees it.`, tooLong: false };
}

/** The bell opened a proof that was decided or withdrawn since. */
export const PROOF_NO_LONGER_WAITING = 'That proof is no longer waiting.';

/** An approval whose answer never came: it may have gone through, and pressing again can't approve it twice. */
export const APPROVE_UNCONFIRMED = 'We couldn’t confirm this. Try again. It won’t be approved twice.';
