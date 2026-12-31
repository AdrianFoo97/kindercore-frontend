import type { Frequency, TrainingCourse } from '../../api/externalTraining.js';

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
