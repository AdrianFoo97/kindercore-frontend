import { describe, it, expect } from 'vitest';
import { allowedToSave, choiceOn, subjectChoices, toggleChoice } from '../../pages/settings/teacherPlanning';

// Edit teacher → subjects by name across the branches they work at.

const BI = 'bukit-indah';
const SK = 'skudai';
const subjects = [
  { id: 'bi-chi', name: 'Chinese', color: '#84cc16', branchId: BI },
  { id: 'bi-eng', name: 'English', color: '#14b8a6', branchId: BI },
  { id: 'sk-chi', name: 'Chinese', color: '#84cc16', branchId: SK },
  { id: 'sk-math', name: 'Math', color: '#ef4444', branchId: SK },
];

describe('Edit teacher — subjects across branches', () => {
  it('shows each subject once by name, from the branches they work at only', () => {
    expect(subjectChoices(subjects, [BI, SK]).map(c => c.name)).toEqual(['Chinese', 'English', 'Math']);
    expect(subjectChoices(subjects, [BI]).map(c => c.name)).toEqual(['Chinese', 'English']);
    expect(subjectChoices(subjects, [BI, SK]).find(c => c.name === 'Chinese')?.ids).toEqual(['bi-chi', 'sk-chi']);
  });

  it('ticks a subject at every branch at once, and unticks it everywhere', () => {
    const chinese = subjectChoices(subjects, [BI, SK])[0];
    const on = toggleChoice(chinese, []);
    expect(on).toEqual(['bi-chi', 'sk-chi']);
    expect(choiceOn(chinese, on)).toBe(true);
    expect(toggleChoice(chinese, on)).toEqual([]);
  });

  it('saves each picked subject at every branch they work at now — adding a branch carries it over', () => {
    expect(allowedToSave(['bi-chi'], subjects, [BI, SK])).toEqual(['bi-chi', 'sk-chi']);
    expect(allowedToSave(['bi-chi', 'sk-chi'], subjects, [BI])).toEqual(['bi-chi']);
  });
});
