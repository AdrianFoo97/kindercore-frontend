import type { SopObservationStatus, TrainingItem } from '../../api/sop-observations.js';

// Teacher app → My training: SOP observations, as trainee and as trainer. Pure helpers.

/** What each status means — for the trainee, and for the trainer (whose job the first step is). */
export const TRAINING_STATUS: Record<SopObservationStatus, { trainee: string; trainer: string; done: boolean }> = {
  PENDING_TRAINER: { trainee: 'Training to do', trainer: 'To train', done: false },
  PENDING_ASSESSOR: { trainee: 'Waiting to be assessed', trainer: 'Trained — waiting for the assessor', done: false },
  CERTIFIED: { trainee: 'Certified', trainer: 'Certified', done: true },
};

/** Still open first (oldest first — waiting longest), then the certified ones, newest first. */
export function sortTraining(items: TrainingItem[]): TrainingItem[] {
  const open = items.filter(i => i.status !== 'CERTIFIED').sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const done = items.filter(i => i.status === 'CERTIFIED').sort((a, b) => (b.assessorAt ?? b.createdAt).localeCompare(a.assessorAt ?? a.createdAt));
  return [...open, ...done];
}

/** Today as YYYY-MM-DD, on this device's clock. */
export function todayDay(now: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

const DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** Why the training day can't be recorded yet — or null when it can (the server checks the same). */
export function trainedOnProblem(trainedOn: string, today: string): string | null {
  if (!DAY_PATTERN.test(trainedOn)) return 'Pick the day you gave the training.';
  if (trainedOn > today) return 'The training day can’t be in the future.';
  return null;
}

/** Why the assessor can't certify yet — or null (the server checks the same). */
export function certifyProblem(marks: ('PASS' | 'FAIL' | 'NA')[]): string | null {
  if (marks.some(m => m === 'FAIL')) return 'A step failed — send it back for more training instead.';
  if (!marks.some(m => m === 'PASS')) return 'Mark at least one step passed to certify.';
  return null;
}

/** Training waiting for them to give (as the trainer) — the count on Home's "My training" tile. */
export const trainingToGive = (t: { asTrainer: TrainingItem[] }): number => t.asTrainer.filter(i => i.status === 'PENDING_TRAINER').length;

/** My training's segments: Onboarding (only for a joiner still onboarding, with tasks of their own), Trainee, Trainer. */
export type TrainingTab = 'onboarding' | 'trainee' | 'trainer';

/** The onboarding answer as far as the segments care: `undefined` while it loads or when it failed. */
interface OnboardingSummary { status: string; groups: { tasks: { done: boolean }[] }[] }

/** Whether My training shows its Onboarding segment: still onboarding, with at least one task of their own. */
export function showsOnboarding(o: OnboardingSummary | undefined): boolean {
  return !!o && o.status === 'onboarding' && o.groups.some(g => g.tasks.length > 0);
}

/** The segment My training opens on when the address asks for none: Onboarding while any task is unticked, else Trainee. */
export function defaultTab(o: OnboardingSummary | undefined): TrainingTab {
  return showsOnboarding(o) && o!.groups.some(g => g.tasks.some(t => !t.done)) ? 'onboarding' : 'trainee';
}

/**
 * The segment shown: the address's `?tab=` when that segment is there (an `onboarding` the person no longer has is
 * ignored), else `fallback` (the default worked out when the page opened) — never an Onboarding segment that has gone.
 */
export function pickTab(asked: string | null, fallback: TrainingTab, o: OnboardingSummary | undefined): TrainingTab {
  if (asked === 'trainee' || asked === 'trainer') return asked;
  const onboarding = showsOnboarding(o);
  if (asked === 'onboarding' && onboarding) return 'onboarding';
  return fallback === 'onboarding' && !onboarding ? 'trainee' : fallback;
}
