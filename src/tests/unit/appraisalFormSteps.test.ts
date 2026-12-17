import { describe, it, expect } from 'vitest';
import {
  NAME_MISSING, POSITIONS_MISSING, chainProblems, clashGroups, clashLine, clashProblem, firstStepToFix, formSteps, joinNames, liveHolders, positionClashProblems,
  saveBlocker, saveStatusText,
} from '../../pages/settings/appraisalForms/formSteps';

// The appraisal-form editor as three tabs (Basics — incl. who it's for ·
// What's scored · Who appraises): each says what it still needs, "Make live"
// is off until nothing is left, and the draft is saved with "Save draft".

const area = (scoring: string[] = [], approval: string[] = []) => ({ scoring, approval });

describe('Appraisal form editor — steps', () => {
  it('puts each thing to fix in the step it belongs to', () => {
    const stages = [{ name: 'Assessed by', kind: 'ASSESS' as const, positionIds: ['P-S'] }, { name: 'Signed off by', kind: 'SIGN_OFF' as const, positionIds: [] }];
    const steps = formSteps({ name: '', overWeight: [], positionCount: 1, stages, problemsByArea: area(['Add at least one section.']) });
    expect(steps.map(s => [s.number, s.title, s.issues.length])).toEqual([[1, 'Basics', 1], [2, 'What’s scored', 1], [3, 'Who appraises', 1]]);
    expect(steps[0].issues).toEqual([NAME_MISSING]);
  });

  it('needs at least one position it is for, counting what is picked on the page', () => {
    expect(formSteps({ name: 'Monthly', overWeight: [], positionCount: 0, stages: [], problemsByArea: area() })[0].issues).toEqual([POSITIONS_MISSING]);
    expect(formSteps({ name: 'Monthly', overWeight: [], positionCount: 2, stages: [], problemsByArea: area() })[0].issues).toEqual([]);
  });

  it('checks who appraises as positions are picked, before saving', () => {
    const chain = (assess: string[], signOff: string[]) => [
      { name: 'Assessed by', kind: 'ASSESS' as const, positionIds: assess },
      { name: 'Signed off by', kind: 'SIGN_OFF' as const, positionIds: signOff },
      { name: 'Acknowledged', kind: 'ACKNOWLEDGE' as const, positionIds: [] },
    ];
    expect(chainProblems(chain([], ['P-P']))).toEqual(['"Assessed by" needs at least one position to do it.']);
    expect(chainProblems(chain(['P-S', 'P-T'], ['P-P']))).toEqual(['Only one position can score it — pick one.']);
    // Picked on the page = fixed, even while the saved form still has the old problem.
    const steps = formSteps({ name: 'Monthly', overWeight: [], positionCount: 1, stages: chain(['P-S'], ['P-P']),
      problemsByArea: area([], ['"Assessed by" needs at least one position to do it.']) });
    expect(steps[2].issues).toEqual([]);
  });

  it('shows weights over 100% straight away, without repeating a problem the server also found', () => {
    const over = 'Sections add up to 120%, 20% too much.';
    const steps = formSteps({ name: 'Monthly', overWeight: [over], positionCount: 1, stages: [], problemsByArea: area([over, 'Add at least one section.']) });
    expect(steps[1].issues).toEqual([over, 'Add at least one section.']);
  });

  it('knows the first step that still needs fixing, and when nothing is left', () => {
    const steps = formSteps({ name: 'Monthly', overWeight: [], positionCount: 1, stages: [], problemsByArea: area([], ['A', 'B']) });
    expect(firstStepToFix(steps)?.key).toBe('approval');
    const done = formSteps({ name: 'Monthly', overWeight: [], positionCount: 1, stages: [], problemsByArea: area() });
    expect(firstStepToFix(done)).toBeNull();
  });

  it('says plainly whether the draft is saved, and why it can’t be saved yet', () => {
    expect(saveBlocker('', [])).toBe('give the form a name');
    expect(saveBlocker('Monthly', ['over'])).toBe('weights add up to more than 100%');
    expect(saveBlocker('Monthly', [])).toBeNull();
    expect(saveStatusText('saved')).toBe('All changes saved');
    expect(saveStatusText('pending')).toBe('Unsaved changes');
    expect(saveStatusText('error', 'Network down')).toBe('Couldn’t save — Network down');
  });
});

// Who it's for: only a LIVE form holds a position (appraisal-forms.md BR-AF-2, 3, 6, 10; ADR 0040). The editor works out
// the clash from the forms list as positions are ticked — same words as the server (appraisalForms.parity on the backend).
const form = (familyId: string, name: string, status: 'ACTIVE' | 'DRAFT' | 'RETIRED', positionIds: string[]) => ({ familyId, name, status, positionIds });
// The position list's order: Class Teacher, Senior EI, Junior EI.
const POSITIONS = [{ positionId: 'P-CT', name: 'Class Teacher' }, { positionId: 'P-SEN', name: 'Senior EI' }, { positionId: 'P-JUN', name: 'Junior EI' }];

describe('Appraisal form editor — a position another live form holds', () => {
  it('counts only other live forms as holding a position — never drafts, retired forms or the form’s own versions', () => {
    const forms = [
      form('f-live', 'Junior Teacher Appraisal', 'ACTIVE', ['P-JUN', 'P-SEN']),
      form('f-draft', 'Draft form', 'DRAFT', ['P-CT']),
      form('f-old', 'Old form', 'RETIRED', ['P-CT']),
      form('f-own', 'This form', 'ACTIVE', ['P-CT']),
    ];
    expect([...liveHolders(forms, 'f-own')]).toEqual([['P-JUN', 'Junior Teacher Appraisal'], ['P-SEN', 'Junior Teacher Appraisal']]);
    // An unsaved form ('') has no family: every live form counts.
    expect(liveHolders(forms, '').get('P-CT')).toBe('This form');
    expect(liveHolders([], 'f-own').size).toBe(0);
  });

  it('names the clashing positions one line per live form, in the position list’s order, singular or plural', () => {
    const held = new Map([['P-JUN', 'EI Appraisal'], ['P-SEN', 'EI Appraisal'], ['P-CT', 'Class Teacher Appraisal']]);
    expect(joinNames(['Senior EI', 'Junior EI'])).toBe('Senior EI and Junior EI');
    expect(joinNames(['A', 'B', 'C'])).toBe('A, B and C');
    // Picked out of order: named in the list's order. Only picked positions count.
    expect(clashGroups(['P-JUN', 'P-SEN'], held, POSITIONS)).toEqual([{ form: 'EI Appraisal', names: ['Senior EI', 'Junior EI'] }]);
    expect(positionClashProblems(['P-JUN', 'P-CT', 'P-SEN'], held, POSITIONS)).toEqual([
      'Class Teacher is on the live form “Class Teacher Appraisal” — untick it, or take it off that form first.',
      'Senior EI and Junior EI are on the live form “EI Appraisal” — untick them, or take them off that form first.',
    ]);
    expect(clashProblem({ form: 'EI Appraisal', names: ['Junior EI'] })).toBe('Junior EI is on the live form “EI Appraisal” — untick it, or take it off that form first.');
    expect(positionClashProblems(['P-CT'], new Map(), POSITIONS)).toEqual([]);
    // The forms list says the same thing in short.
    expect(clashLine({ form: 'EI Appraisal', names: ['Junior EI'] })).toBe('Junior EI is live on “EI Appraisal”');
    expect(clashLine({ form: 'EI Appraisal', names: ['Senior EI', 'Junior EI'] })).toBe('Senior EI and Junior EI are live on “EI Appraisal”');
  });

  it('puts a clash on Basics, where it keeps Make live off', () => {
    const clash = 'Junior EI is on the live form “EI Appraisal” — untick it, or take it off that form first.';
    const steps = formSteps({ name: 'Monthly', overWeight: [], positionCount: 1, clashes: [clash], stages: [], problemsByArea: area() });
    expect(steps[0].issues).toEqual([clash]);
    expect(firstStepToFix(steps)?.key).toBe('basics');
    // Listed after a missing name and a missing position.
    expect(formSteps({ name: '', overWeight: [], positionCount: 0, clashes: [clash], stages: [], problemsByArea: area() })[0].issues)
      .toEqual([NAME_MISSING, POSITIONS_MISSING, clash]);
  });
});
