import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import type { AutoPlanResult, MissedPreference } from '../../api/planner.js';
import {
  bannerText, byClassThenSubject, hasReport, lessonsPlaced, missedCount, missedSentence, missedWhy, unplacedCount, unplacedSentence,
} from '../../pages/planner/autoPlanReport.js';
import { AutoPlanBanner, AutoPlanResultModal } from '../../pages/planner/AutoPlanResult.js';

// What the Planner says after Auto-plan (FB-121; operations-planner.md BR-PLAN-84; ADR 0048; UI-CONVENTIONS §5 "Preferred
// days for a subject"): the server sends codes, these are the words — the banner, each class and subject that missed its
// preferred days with why, and the result pop-up with Show. Days: 0 = Monday … 4 = Friday.

const miss = (over: Partial<MissedPreference> = {}): MissedPreference => ({
  classId: 'n1', className: 'N1', subjectId: 'music', subjectName: 'Music', lessons: 1, preferred: [4], used: [2],
  reasons: [{ day: 4, code: 'NO_TEACHER_WORKS' }], blockIds: ['b1'], ...over,
});
const result = (over: Partial<AutoPlanResult> = {}): AutoPlanResult => ({ added: 0, load: [], unplaced: [], ...over });
const unplaced = (className: string, subjectName: string, missing: number) =>
  ({ classId: className, className, subjectId: subjectName, subjectName, missing, reason: 'No teacher at this branch is allowed to teach it.' });

describe('Auto-plan result — the banner’s words', () => {
  it('reports only when something couldn’t be placed or missed its preferred day — a clean run keeps the plain toast', () => {
    expect(hasReport(result({ added: 5, lessons: 5 }))).toBe(false);
    expect(hasReport(result({ added: 5, missedPreferences: [] }))).toBe(false);
    expect(hasReport(result({ unplaced: [unplaced('N1', 'Art', 1)] }))).toBe(true);
    expect(hasReport(result({ missedPreferences: [miss()] }))).toBe(true);
  });

  it('counts lessons only — a newer server’s lessons, or an older one’s total — and what couldn’t be placed or missed, by lessons', () => {
    expect(lessonsPlaced(result({ added: 44, lessons: 42, tasks: 2 }))).toBe(42);
    expect(lessonsPlaced(result({ added: 44 }))).toBe(44);
    expect(unplacedCount(result({ unplaced: [unplaced('N1', 'Art', 2), unplaced('N2', 'Art', 1)] }))).toBe(3);
    expect(missedCount(result({ missedPreferences: [miss({ lessons: 2 }), miss({ lessons: 1 })] }))).toBe(3);
    expect(missedCount(result())).toBe(0);
  });

  it('says what was planned, what couldn’t be placed and what isn’t on its preferred day, in one sentence', () => {
    const r = result({ added: 44, lessons: 42, completed: 3, unplaced: [unplaced('N1', 'Art', 2)], missedPreferences: [miss({ lessons: 3 })] });
    expect(bannerText(r)).toBe('Planned 42 lessons and filled in 3 locked. 2 couldn’t be placed, and 3 aren’t on their preferred day.');
    expect(bannerText(result({ lessons: 1, added: 1, missedPreferences: [miss()] }))).toBe('Planned 1 lesson. 1 isn’t on its preferred day.');
    expect(bannerText(result({ lessons: 0, unplaced: [unplaced('N1', 'Art', 1)] }))).toBe('Nothing planned. 1 couldn’t be placed.');
    expect(bannerText(result({ lessons: 3, added: 3 }))).toBe('Planned 3 lessons.');
  });
});

describe('Auto-plan result — each preference that missed', () => {
  it('says how many lessons went on which days instead of the preferred ones (BR-PLAN-84)', () => {
    expect(missedSentence(miss())).toBe('1 lesson on Wednesday, not Friday.');
    expect(missedSentence(miss({ lessons: 2, preferred: [0, 3], used: [1, 2], reasons: [{ day: 0, code: 'TIME_TAKEN' }, { day: 3, code: 'TIME_TAKEN' }] })))
      .toBe('2 lessons on Tuesday and Wednesday, not Monday or Thursday.');
    // Only the preferred days that weren't used to the full are named; with none named, all preferred ones are.
    expect(missedSentence(miss({ preferred: [0, 4], reasons: [{ day: 4, code: 'TIME_TAKEN' }] }))).toBe('1 lesson on Wednesday, not Friday.');
    expect(missedSentence(miss({ preferred: [0, 4], reasons: [] }))).toBe('1 lesson on Wednesday, not Monday or Friday.');
  });

  it('gives each reason in plain words, days with the same reason together', () => {
    const why = (code: MissedPreference['reasons'][number]['code'], days = [4]) => missedWhy(miss({ reasons: days.map(day => ({ day, code })) }));
    expect(why('CLASS_DAY_OFF')).toEqual(['N1 doesn’t run on Fridays.']);
    expect(why('BRANCH_CLOSED', [0, 4])).toEqual(['The branch is closed on Mondays or Fridays.']);
    expect(why('TIME_TAKEN')).toEqual(['N1’s Friday is already taken by other lessons or tasks.']);
    expect(why('TIME_TAKEN', [0, 3])).toEqual(['N1’s Monday and Thursday are already taken by other lessons or tasks.']);
    expect(why('NO_TEACHER_WORKS')).toEqual(['No teacher who may teach Music works on Fridays.']);
    expect(why('NO_TEACHER_FREE', [0, 4])).toEqual(['No teacher who may teach Music is free then on Monday or Friday.']);
    expect(why('FOR_OTHER_LESSONS')).toEqual(['Using Friday would have left other lessons unplaced.']);
    expect(missedWhy(miss({ reasons: [{ day: 0, code: 'TIME_TAKEN' }, { day: 4, code: 'NO_TEACHER_WORKS' }] })))
      .toEqual(['N1’s Monday is already taken by other lessons or tasks.', 'No teacher who may teach Music works on Fridays.']);
  });

  it('lists by class in number order, then subject A to Z, and says how many weren’t placed', () => {
    const rows = [miss({ className: 'N10', subjectName: 'Art' }), miss({ className: 'N2', subjectName: 'Music' }), miss({ className: 'N2', subjectName: 'Art' })];
    expect(byClassThenSubject(rows).map(r => `${r.className} ${r.subjectName}`)).toEqual(['N2 Art', 'N2 Music', 'N10 Art']);
    expect(unplacedSentence(1)).toBe('1 lesson not placed.');
    expect(unplacedSentence(3)).toBe('3 lessons not placed.');
  });
});

describe('Auto-plan result — on screen', () => {
  it('shows the banner with its sentence, opens the details and closes', () => {
    const onDetails = vi.fn(), onClose = vi.fn();
    render(<AutoPlanBanner result={result({ lessons: 2, added: 2, missedPreferences: [miss()] })} onDetails={onDetails} onClose={onClose} />);
    expect(screen.getByRole('status')).toHaveTextContent('Planned 2 lessons. 1 isn’t on its preferred day.');
    fireEvent.click(screen.getByRole('button', { name: 'Show details' }));
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect([onDetails.mock.calls.length, onClose.mock.calls.length]).toEqual([1, 1]);
  });

  it('lists what couldn’t be placed first, then each preference missed with why, and Show selects its lessons', () => {
    const onShow = vi.fn();
    const m = miss();
    render(<AutoPlanResultModal result={result({ unplaced: [unplaced('N1', 'Art', 1)], missedPreferences: [m] })} onClose={() => {}} onShow={onShow} canShow={() => true} />);
    const [first, second] = screen.getAllByRole('heading', { level: 3 }).map(h => h.textContent);
    expect([first, second]).toEqual(['Couldn’t place · 1', 'Not on the preferred day · 1']);
    expect(screen.getByText('1 lesson on Wednesday, not Friday.')).toBeInTheDocument();
    expect(screen.getByText('No teacher who may teach Music works on Fridays.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Show N1 · Music' }));
    expect(onShow).toHaveBeenCalledWith(m);
  });

  it('keeps Show visible but off, with the reason, when the lessons have changed since — it never selects nothing', () => {
    const onShow = vi.fn();
    render(<AutoPlanResultModal result={result({ missedPreferences: [miss()] })} onClose={() => {}} onShow={onShow} canShow={() => false} />);
    const show = screen.getByRole('button', { name: 'Show N1 · Music' });
    expect(show).toHaveAttribute('aria-disabled', 'true');
    expect(show).toHaveAccessibleDescription('These lessons have changed since.');
    fireEvent.click(show);
    expect(onShow).not.toHaveBeenCalled();
    // No unplaced section with nothing unplaced.
    expect(screen.queryByText(/Couldn’t place/)).toBeNull();
  });
});
