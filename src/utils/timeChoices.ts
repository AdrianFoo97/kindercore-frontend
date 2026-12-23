// The one list of times every hours picker offers — working hours, class hours,
// task windows, new hires, branch opening hours, the Planner's Details: 6 AM – 9 PM,
// every quarter hour (the same span the Planner's day covers; BR-PLAN-112, ADR 0057). Minutes from midnight.

export const TIME_CHOICES_FROM = 6 * 60;
export const TIME_CHOICES_TO = 21 * 60;
/** The Planner places and picks time in quarter hours. */
export const TIME_STEP_MINUTES = 15;

export const TIME_CHOICES: readonly number[] = Array.from({ length: (TIME_CHOICES_TO - TIME_CHOICES_FROM) / TIME_STEP_MINUTES + 1 }, (_, i) => TIME_CHOICES_FROM + i * TIME_STEP_MINUTES);

/** The choices plus `current` when it's already set off the quarter-hour grid (so it stays choosable, never rounded). */
export function timeChoicesWith(current: number | null | undefined): number[] {
  return current == null || TIME_CHOICES.includes(current) ? [...TIME_CHOICES] : [...TIME_CHOICES, current].sort((a, b) => a - b);
}
