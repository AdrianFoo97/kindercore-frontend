// The one list of times every hours picker offers — working hours, class hours,
// task windows, new hires, the Planner's Details: 6 AM – 9 PM, every half hour
// (the same span the Planner's day covers). Minutes from midnight.

export const TIME_CHOICES_FROM = 6 * 60;
export const TIME_CHOICES_TO = 21 * 60;

export const TIME_CHOICES: readonly number[] = Array.from({ length: (TIME_CHOICES_TO - TIME_CHOICES_FROM) / 30 + 1 }, (_, i) => TIME_CHOICES_FROM + i * 30);

/** The choices plus `current` when it's already set off the half-hour grid (so it stays choosable). */
export function timeChoicesWith(current: number | null | undefined): number[] {
  return current == null || TIME_CHOICES.includes(current) ? [...TIME_CHOICES] : [...TIME_CHOICES, current].sort((a, b) => a - b);
}
