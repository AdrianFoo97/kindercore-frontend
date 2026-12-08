import { describe, it, expect } from 'vitest';
import {
  MONTHS, anyTagsSaved, axisShares, bandRanges, colRanges, cutOffProblem, filterAvailability, filterPoints, formState, formTagsPayloadOf, gridDraftOf,
  gridPayloadOf, isMonthPeriod, matrixDraftProblem, monthLabel, needingTags, notAppraisedPhrase, periodFrom, positionsIn, rowRanges, sharesOf,
  tagIn, tagsChanged, tagsWithEdits, weightOf, type GridFilter, type MatrixDraft,
} from '../../pages/appraisals/analysis/talentMatrix.js';
import type { MatrixForm, MatrixSettingView } from '../../api/appraisalAnalysis.js';

// Talent matrix (appraisal-analysis.md Part B) — the page's own helpers: the exact score range each band covers,
// the settings form check, worded like the server (BR-AA-21), the branch / position / staff
// filters, which combine (BR-AA-8, 46), the Period words (BR-AA-50, 53, 56): reading the period from the address,
// "Nov 2026", "on this form in the last 12 months"; which filter pills are on or off and why (BR-AA-61: one choice stays
// on, none is off; no form ticked turns the who-filters off), each section's share of its axis (BR-AA-62), and Settings → Talent
// matrix's two drafts — what each page edits and sends, what is new, which forms need tags (BR-AA-15, 63; ADR 0030). Pure.

const NINE = ['Wild dog', 'Top middle', 'Star', 'Middle low', 'Bull', 'Middle high', 'Dog', 'Bottom middle', 'Rabbit'];
const draft = (over: Partial<MatrixDraft> = {}): MatrixDraft => ({ pMiddle: '60', pHigh: '80', vMiddle: '60', vHigh: '80', boxes: [...NINE], ...over });

describe('Talent matrix — band ranges', () => {
  it('words each band as an exact whole-number range — 60 / 80 is Low 0–59 · Middle 60–79 · High 80–100, 62 / 80 is Low 0–61 (AC-AA-34)', () => {
    expect(bandRanges({ low: 60, high: 80 })).toEqual({ low: '0–59', middle: '60–79', high: '80–100' });
    expect(bandRanges({ low: 62, high: 80 })).toEqual({ low: '0–61', middle: '62–79', high: '80–100' });
    expect(bandRanges({ low: 1, high: 2 })).toEqual({ low: '0–0', middle: '1–1', high: '2–100' });
  });

  it('says “none” for an empty Low band and just “100” for a High band starting at 100', () => {
    expect(bandRanges({ low: 0, high: 100 })).toEqual({ low: 'none', middle: '0–99', high: '100' });
  });

  it('lists rows top to bottom (High first) and columns left to right (Low first)', () => {
    expect(rowRanges({ low: 60, high: 80 })).toEqual(['80–100', '60–79', '0–59']);
    expect(colRanges({ low: 50, high: 70 })).toEqual(['0–49', '50–69', '70–100']);
  });
});

describe('Talent matrix — the filters', () => {
  const pts = [
    { teacherId: 'amy', name: 'Amy', branchIds: ['a'], position: 'Junior EI' },
    { teacherId: 'ben', name: 'Ben', branchIds: ['a', 'b'], position: 'Senior EI' },
    { teacherId: 'cat', name: 'Cat', branchIds: ['b'], position: null },
  ];
  const names = (f: Partial<GridFilter>) => filterPoints(pts, { branchId: null, position: null, staffIds: [], ...f }).map(o => o.name);

  it('shows everyone with no filter on, and narrows by branch (someone at two branches is at both) and by position', () => {
    expect(names({})).toEqual(['Amy', 'Ben', 'Cat']);
    expect(names({ branchId: 'b' })).toEqual(['Ben', 'Cat']);
    expect(names({ branchId: 'a', position: 'Senior EI' })).toEqual(['Ben']);
    expect(names({ position: 'Cook' })).toEqual([]);
  });

  it('narrows to the picked staff, and every filter must match — a pick at another branch drops out (BR-AA-46)', () => {
    expect(names({ staffIds: ['cat', 'amy'] })).toEqual(['Amy', 'Cat']);
    expect(names({ staffIds: ['amy', 'cat'], branchId: 'a' })).toEqual(['Amy']);
    expect(names({ staffIds: ['amy', 'cat'], branchId: 'a', position: 'Senior EI' })).toEqual([]);
    expect(names({ staffIds: ['nobody'] })).toEqual([]);
  });

  it('lists each position present once, A to Z, leaving out staff with none', () => {
    expect(positionsIn([...pts, { position: 'Assistant' }, { position: 'Junior EI' }])).toEqual(['Assistant', 'Junior EI', 'Senior EI']);
    expect(positionsIn([])).toEqual([]);
  });
});

describe('Talent matrix — checking the typed cut-offs', () => {
  it('treats a blank cut-off as a hint, not an error', () => {
    expect(cutOffProblem('Performance', '', '80')).toEqual({ text: 'Performance: enter both cut-offs.', blank: true });
    expect(cutOffProblem('Values', '60', '  ')).toEqual({ text: 'Values: enter both cut-offs.', blank: true });
  });

  it('refuses anything that isn’t a plain number from 0 to 100 — hex, exponents, signs, text — in the server’s words', () => {
    for (const typed of ['0x3C', '6e1', '-1', '101', '1000', 'sixty', '60.', '+60', 'Infinity']) {
      expect(cutOffProblem('Performance', typed, '80'), typed).toEqual({ text: 'Performance: enter cut-offs from 0 to 100.', blank: false });
    }
    expect(cutOffProblem('Values', '60', '100.5')).toEqual({ text: 'Values: enter cut-offs from 0 to 100.', blank: false });
  });

  it('refuses a decimal — 62.5 is “use whole numbers” — and a Middle that doesn’t start below High (AC-AA-6, 34)', () => {
    expect(cutOffProblem('Performance', '62.5', '80')).toEqual({ text: 'Performance: use whole numbers.', blank: false });
    expect(cutOffProblem('Values', '60', '79.9')).toEqual({ text: 'Values: use whole numbers.', blank: false });
    expect(cutOffProblem('Performance', '60.25', '80')).toEqual({ text: 'Performance: use whole numbers.', blank: false });
    expect(cutOffProblem('Performance', '85', '80')).toEqual({ text: 'Performance: Middle must start below High.', blank: false });
    expect(cutOffProblem('Values', '80', '80')).toEqual({ text: 'Values: Middle must start below High.', blank: false });
  });

  it('accepts whole numbers and the ends of the scale', () => {
    for (const [m, h] of [['60', '80'], ['0', '100'], ['62', '80'], [' 60 ', '80'], ['99', '100']] as const) {
      expect(cutOffProblem('Performance', m, h), `${m} / ${h}`).toBeNull();
    }
  });
});

describe('Talent matrix — checking the whole settings form', () => {
  it('reports the first problem in page order — Performance, then Values, then box names', () => {
    expect(matrixDraftProblem(draft({ pMiddle: '85', vMiddle: '90', boxes: Array(9).fill('') }))?.text).toBe('Performance: Middle must start below High.');
    expect(matrixDraftProblem(draft({ vMiddle: '90', boxes: Array(9).fill('') }))?.text).toBe('Values: Middle must start below High.');
    expect(matrixDraftProblem(draft())).toBeNull();
  });

  it('asks for all nine names, counting the blanks — eight named is still not enough (AC-AA-5)', () => {
    expect(matrixDraftProblem(draft({ boxes: Array(9).fill('') }))).toEqual({ text: 'Name all nine boxes (9 still blank).', blank: true });
    expect(matrixDraftProblem(draft({ boxes: [...NINE.slice(0, 8), '  '] }))).toEqual({ text: 'Name all nine boxes (1 still blank).', blank: true });
  });

  it('refuses a box name over 40 characters, saying how long it is — 40 is fine (AC-AA-6)', () => {
    expect(matrixDraftProblem(draft({ boxes: [...NINE.slice(0, 8), 'x'.repeat(41)] }))).toEqual({ text: 'Box names are 40 characters at most (one has 41).', blank: false });
    expect(matrixDraftProblem(draft({ boxes: [...NINE.slice(0, 8), 'x'.repeat(40)] }))).toBeNull();
    expect(matrixDraftProblem(draft({ boxes: [...NINE.slice(0, 8), '明星'] }))).toBeNull();
  });
});

describe('Talent matrix — the period and the forms in words', () => {
  it('reads the period from the address: “year” and a real month are kept, anything else is Latest appraisal (BR-AA-53)', () => {
    expect(periodFrom(null)).toBe('latest');
    expect(periodFrom('year')).toBe('year');
    expect(periodFrom('latest')).toBe('latest');
    for (const month of ['2026-11', '2026-01', '2025-12']) expect(periodFrom(month), month).toBe(month);
    for (const bad of ['2026-13', '2026-00', '2026-1', '26-11', '2026-11-01', 'Nov 2026', 'YEAR', '', ' 2026-11']) {
      expect(periodFrom(bad), bad).toBe('latest');
    }
  });

  it('tells a month apart from Latest appraisal and the 12-month average', () => {
    expect(isMonthPeriod('2026-11')).toBe(true);
    expect(isMonthPeriod('2026-12')).toBe(true);
    for (const other of ['latest', 'year', '2026-13', '2026-00']) expect(isMonthPeriod(other), other).toBe(false);
  });

  it('writes a month as “Nov 2026” — January and December included — with months counted 0 to 11 as appraisals store them', () => {
    expect(monthLabel('2026-11')).toBe('Nov 2026');
    expect(monthLabel('2026-01')).toBe('Jan 2026');
    expect(monthLabel('2025-12')).toBe('Dec 2025');
    expect(MONTHS).toHaveLength(12);
    expect([MONTHS[0], MONTHS[10], MONTHS[11]]).toEqual(['Jan', 'Nov', 'Dec']);
  });

  it('words “not appraised” for one form or several, and for the last 12 months or a month (BR-AA-33, 56)', () => {
    expect(notAppraisedPhrase(1, 'latest')).toBe('on this form in the last 12 months');
    expect(notAppraisedPhrase(1, 'year')).toBe('on this form in the last 12 months');
    expect(notAppraisedPhrase(2, 'latest')).toBe('on any of these forms in the last 12 months');
    expect(notAppraisedPhrase(1, '2026-11')).toBe('on this form in Nov 2026');
    expect(notAppraisedPhrase(3, '2026-01')).toBe('on any of these forms in Jan 2026');
  });
});

describe('Talent matrix — filters with few or no choices (always shown, with a reason)', () => {
  const ann = { name: 'Ann', position: 'Junior EI' }, ben = { name: 'Ben', position: 'Assistant' }, cal = { name: 'Cal', position: 'Junior EI' };
  /** A loaded matrix with every filter usable; `over` takes it away. */
  const avail = (over: Partial<Parameters<typeof filterAvailability>[0]> = {}) => filterAvailability({
    ready: true, branchesReady: true, formCount: 2, tickedForms: 1, branchCount: 3, positions: ['Assistant', 'Junior EI'], people: [ann, ben, cal], ...over,
  });
  const ON = { forms: false, branch: false, position: false, staff: false };
  const NO_REASON = { forms: null, branch: null, position: null, staff: null };

  it('leaves every filter on, with no reasons, when each has two or more choices (BR-AA-61)', () => {
    expect(avail()).toEqual({ disabled: ON, reason: NO_REASON, line: [] });
  });

  it('keeps a filter with one choice on — the one form, branch, person or position can still be picked — and says why (AC-AA-57)', () => {
    const one = avail({ formCount: 1, branchCount: 1, people: [ann], positions: ['Junior EI'] });
    expect(one.disabled).toEqual(ON);
    expect(one.reason).toEqual({ forms: 'Only one form is set up for the matrix.', branch: 'The school has one branch.', staff: 'Only Ann is on this form.', position: 'Only Ann is on this form.' });
    expect(one.line).toEqual(['Only one form is set up for the matrix.', 'The school has one branch.', 'Only Ann is on this form.']);
  });

  it('turns off only a filter with no choice at all, giving its reason (AC-AA-57)', () => {
    expect(avail({ branchCount: 0 })).toMatchObject({ disabled: { ...ON, branch: true }, reason: { branch: 'No branches are set up.' }, line: ['No branches are set up.'] });
    const nobody = avail({ people: [], positions: [] });
    expect(nobody.disabled).toEqual({ ...ON, staff: true, position: true });
    expect(nobody.reason).toMatchObject({ staff: 'No one is on this form yet.', position: 'No one is on this form yet.' });
    expect(nobody.line).toEqual(['No one is on this form yet.']);
    expect(avail({ formCount: 0 }).disabled.forms).toBe(true);
    expect(avail({ branchCount: 2 })).toEqual({ disabled: ON, reason: NO_REASON, line: [] });
  });

  it('says “these forms” with two or more ticked', () => {
    expect(avail({ people: [ann], positions: ['Junior EI'], tickedForms: 2 }).reason.staff).toBe('Only Ann is on these forms.');
    expect(avail({ people: [], positions: [], tickedForms: 3 }).reason.staff).toBe('No one is on these forms yet.');
    expect(avail({ people: [{ name: 'Ann', position: null }, { name: 'Ben', position: null }], positions: [], tickedForms: 2 }).reason.position).toBe('No one on these forms has a position.');
  });

  it('says why Position has little to pick only while Staff has plenty: one position for everyone (still on), or no positions (off)', () => {
    expect(avail({ people: [ann, cal], positions: ['Junior EI'] }))
      .toEqual({ disabled: ON, reason: { ...NO_REASON, position: 'Everyone’s position is Junior EI.' }, line: ['Everyone’s position is Junior EI.'] });
    expect(avail({ people: [{ name: 'Ann', position: null }, { name: 'Ben', position: null }], positions: [] }))
      .toMatchObject({ disabled: { position: true, staff: false }, reason: { staff: null, position: 'No one on this form has a position.' } });
    // One position, but someone has none: picking it still narrows the list — a real choice, no reason.
    expect(avail({ people: [ann, { name: 'Ben', position: null }], positions: ['Junior EI'] }).reason.position).toBeNull();
  });

  it('lists the reasons once each, in pill order — Forms, Branch, then Staff (or Position)', () => {
    expect(avail({ formCount: 1, branchCount: 0, people: [ann, cal], positions: ['Junior EI'] }).line)
      .toEqual(['Only one form is set up for the matrix.', 'No branches are set up.', 'Everyone’s position is Junior EI.']);
  });

  it('keeps Branch off with no reason until the branches are in — never a wrong “No branches are set up.”', () => {
    expect(avail({ branchesReady: false })).toEqual({ disabled: { ...ON, branch: true }, reason: NO_REASON, line: [] });
    expect(avail({ branchesReady: false, branchCount: 0 }).reason.branch).toBeNull();
  });

  it('turns Forms, Position and Staff off with no reason until the matrix is in, so a wrong “No one is on this form” never flashes', () => {
    expect(avail({ ready: false, people: [], positions: [] })).toEqual({ disabled: { forms: true, branch: false, position: true, staff: true }, reason: NO_REASON, line: [] });
    expect(avail({ ready: false, branchesReady: false }).disabled.branch).toBe(true);
    expect(avail({ ready: false, branchCount: 1 }).reason.branch).toBeNull();
  });

  it('with no form ticked, keeps Forms on and turns Branch, Position and Staff off — with no reason line, the grid says why (BR-AA-57)', () => {
    expect(avail({ tickedForms: 0, people: [], positions: [] }))
      .toEqual({ disabled: { forms: false, branch: true, position: true, staff: true }, reason: NO_REASON, line: [] });
    // Even with one form set up and one branch: nothing to say under the bar.
    expect(avail({ tickedForms: 0, formCount: 1, branchCount: 1, people: [], positions: [] }).line).toEqual([]);
  });
});

describe('Talent matrix — each section’s share of its axis', () => {
  it('turns weights into whole-number shares of their total — 30 and 20 are 60% and 40% (AC-AA-58)', () => {
    expect(sharesOf([30, 20])).toEqual([60, 40]);
    expect(sharesOf([50, 50])).toEqual([50, 50]);
    expect(sharesOf([40])).toEqual([100]);
  });

  it('always adds up to 100, giving the leftover to the largest remainders — thirds are 34, 33, 33', () => {
    expect(sharesOf([1, 1, 1])).toEqual([34, 33, 33]);
    expect(sharesOf([10, 20, 20])).toEqual([20, 40, 40]);
    expect(sharesOf([2, 1])).toEqual([67, 33]);
    // The leftover goes to the bigger remainder, wherever it is — not simply to the first section.
    expect(sharesOf([1, 2])).toEqual([33, 67]);
    expect(sharesOf([1, 6])).toEqual([14, 86]);
    for (const ws of [[1, 1, 1], [7, 3, 1], [5, 5, 5, 5, 5, 5, 5], [33, 33, 34], [1, 2, 3, 4, 5, 6]]) {
      const s = sharesOf(ws)!;
      expect([ws, s.reduce((a, b) => a + b, 0)]).toEqual([ws, 100]);
      expect(s.every(Number.isInteger)).toBe(true);
    }
  });

  it('keeps a weight-0 section at 0%, and has no shares at all when every weight is 0 (the axis can’t be scored)', () => {
    expect(sharesOf([30, 0, 20])).toEqual([60, 0, 40]);
    expect(sharesOf([0, 0])).toBeNull();
    expect(sharesOf([])).toBeNull();
  });
});

describe('Talent matrix — the two settings pages (ADR 0030)', () => {
  const FORM: MatrixForm = {
    familyId: 'fa', name: 'Monthly EI appraisal', status: 'ACTIVE', sections: ['KPI', 'Lesson', 'Core Values', 'Old habits'], olderOnly: ['Old habits'],
    weights: { KPI: 30, Lesson: 20, 'Core Values': 50, 'Old habits': 25 },
  };
  const setting = (over: Partial<MatrixSettingView['setting']> = {}): MatrixSettingView => ({
    setting: { performance: { low: 55, high: 75 }, values: { low: 60, high: 80 }, boxes: [...NINE], sections: {}, changedByName: null, changedAt: null, formChanges: {}, ...over },
    defaults: { performance: { low: 60, high: 80 }, values: { low: 60, high: 80 } }, forms: [FORM],
  });

  it('edits the saved cut-offs and box names as typed text, and sends them back as numbers and trimmed names — nothing else', () => {
    const view = setting({ sections: { fa: { KPI: 'PERFORMANCE' } } });
    const d = gridDraftOf(view);
    expect(d).toEqual({ pMiddle: '55', pHigh: '75', vMiddle: '60', vHigh: '80', boxes: NINE });
    d.boxes[0] = 'changed';
    expect(view.setting.boxes[0]).toBe('Wild dog'); // typing never touches what was loaded
    expect(gridPayloadOf({ ...draft(), pMiddle: ' 62 ', boxes: [' Star ', ...NINE.slice(1)] }))
      .toEqual({ performance: { low: 62, high: 80 }, values: { low: 60, high: 80 }, boxes: ['Star', ...NINE.slice(1)] });
  });

  it('sends every section name of a form, the untouched ones as Not counted, and no name the form doesn’t have', () => {
    expect(formTagsPayloadOf(FORM, { KPI: 'PERFORMANCE', Gone: 'VALUES' }))
      .toEqual({ KPI: 'PERFORMANCE', Lesson: 'NOT_COUNTED', 'Core Values': 'NOT_COUNTED', 'Old habits': 'NOT_COUNTED' });
  });

  it('reads a tag or weight only where one was really given — a section named “constructor” has neither', () => {
    expect([tagIn({ KPI: 'VALUES' }, 'KPI'), tagIn({ KPI: 'VALUES' }, 'constructor'), tagIn(undefined, 'KPI')]).toEqual(['VALUES', undefined, undefined]);
    expect([weightOf(FORM, 'KPI'), weightOf(FORM, 'constructor'), weightOf({ ...FORM, weights: { KPI: 0 } }, 'KPI')]).toEqual([30, undefined, 0]);
    expect(formTagsPayloadOf({ ...FORM, sections: ['constructor'] }, {})).toEqual({ constructor: 'NOT_COUNTED' });
    expect(formState({ ...FORM, sections: ['constructor'] }, {}, true).newNames).toEqual(['constructor']);
  });

  it('calls nothing new until any form’s tags have been saved — saving the cut-offs and names doesn’t count (AC-AA-2, BR-AA-15)', () => {
    expect(anyTagsSaved(setting({ changedByName: 'Hana', changedAt: '2026-12-06T02:00:00.000Z' }))).toBe(false);
    expect(anyTagsSaved(setting({ formChanges: { other: { changedByName: 'Hana', changedAt: '2026-12-06T02:00:00.000Z' } } }))).toBe(true);
    expect(formState(FORM, undefined, false)).toEqual({ newNames: [], allNew: false, hasP: false, hasV: false, oneAxis: false });
    expect(formState(FORM, undefined, true)).toMatchObject({ newNames: FORM.sections, allNew: true, oneAxis: false });
    expect(formState(FORM, { KPI: 'PERFORMANCE', Lesson: 'NOT_COUNTED', 'Core Values': 'VALUES' }, true)).toEqual({ newNames: ['Old habits'], allNew: false, hasP: true, hasV: true, oneAxis: false });
    expect(formState(FORM, { KPI: 'PERFORMANCE' }, false)).toMatchObject({ hasP: true, hasV: false, oneAxis: true });
    expect(formState(FORM, { KPI: 'VALUES' }, false)).toMatchObject({ hasP: false, hasV: true, oneAxis: true });
  });

  it('asks HR only for live or draft forms that are new, have a new section, or have only one axis — never a retired one (AC-AA-59)', () => {
    const whole = { KPI: 'PERFORMANCE', Lesson: 'NOT_COUNTED', 'Core Values': 'VALUES', 'Old habits': 'NOT_COUNTED' } as const;
    const f = (familyId: string, status: MatrixForm['status'] = 'ACTIVE') => ({ ...FORM, familyId, status });
    const forms = [f('done'), f('oneAxis'), f('newSection'), f('newForm', 'DRAFT'), f('retired', 'RETIRED')];
    const tags = { done: { ...whole }, oneAxis: { ...whole, KPI: 'NOT_COUNTED' as const }, newSection: { KPI: 'PERFORMANCE' as const, Lesson: 'VALUES' as const, 'Core Values': 'VALUES' as const } };
    expect(needingTags(forms, tags, true).map(x => x.familyId)).toEqual(['oneAxis', 'newSection', 'newForm']);
    expect(needingTags(forms, tags, false).map(x => x.familyId)).toEqual(['oneAxis']); // nothing is new yet
  });

  it('adds up an axis from the newest version’s tagged sections only — two or more of them — and says when they all weigh 0 (AC-AA-58)', () => {
    expect(axisShares(FORM, { KPI: 'PERFORMANCE', Lesson: 'PERFORMANCE', 'Core Values': 'VALUES', 'Old habits': 'PERFORMANCE' }, 'PERFORMANCE')).toEqual({ names: ['KPI', 'Lesson'], shares: [60, 40] });
    expect(axisShares(FORM, { KPI: 'PERFORMANCE', 'Old habits': 'PERFORMANCE' }, 'PERFORMANCE')).toBeNull(); // one today: it's the whole score
    expect(axisShares(FORM, {}, 'VALUES')).toBeNull();
    expect(axisShares({ ...FORM, weights: { KPI: 0, Lesson: 0 } }, { KPI: 'VALUES', Lesson: 'VALUES' }, 'VALUES')).toEqual({ names: ['KPI', 'Lesson'], shares: null });
  });

  it('shows a form’s saved tags with this person’s picks on top — only for sections the form still has — and changes neither', () => {
    const saved = { KPI: 'PERFORMANCE', 'Core Values': 'VALUES' } as const, picks = { KPI: 'VALUES', Lesson: 'PERFORMANCE', Gone: 'VALUES' } as const;
    expect(tagsWithEdits(FORM, saved, picks)).toEqual({ KPI: 'VALUES', Lesson: 'PERFORMANCE', 'Core Values': 'VALUES' });
    expect(tagsWithEdits(FORM, saved, {})).toEqual(saved);
    expect(saved).toEqual({ KPI: 'PERFORMANCE', 'Core Values': 'VALUES' });
    expect(Object.keys(tagsWithEdits({ ...FORM, sections: ['constructor'] }, {}, {}))).toEqual([]); // a name, not a pick
  });

  it('counts a tag as changed only when it differs from what is saved — Not counted on a section with no tag isn’t a change, nor a pick for a section that’s gone', () => {
    expect(tagsChanged(FORM, {}, {})).toBe(false);
    expect(tagsChanged(FORM, {}, { KPI: 'NOT_COUNTED' })).toBe(false);
    expect(tagsChanged(FORM, { KPI: 'VALUES' }, { KPI: 'VALUES' })).toBe(false);
    expect(tagsChanged(FORM, {}, { Gone: 'VALUES' })).toBe(false);
    expect(tagsChanged(FORM, {}, { KPI: 'VALUES' })).toBe(true);
    expect(tagsChanged(FORM, { KPI: 'VALUES' }, { KPI: 'NOT_COUNTED' })).toBe(true);
    expect(tagsChanged({ ...FORM, sections: ['constructor'] }, {}, {})).toBe(false);
  });
});
