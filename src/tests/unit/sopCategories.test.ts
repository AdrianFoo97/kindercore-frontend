import { describe, it, expect } from 'vitest';
import {
  MAX_GUIDE_CATEGORY_NAME, MAX_GUIDE_CATEGORY_POSITIONS, deleteConsequence, guideCategoryNameProblem, guideCategoryPositionsProblem,
  guideCountText, guideCounts, namesLine, onlyCategoryCount, whoSeesText,
} from '../../pages/settings/sopCategories';
import type { CategoryPosition } from '../../api/sop-categories';

// Settings → How-to guides → Categories: the words and rules of the page and its pop-up (how-to-guides.md §6, ADR 0076;
// BR-GUIDE-2, 24; AC-GUIDE-22). Who sees each category, what deleting one does to its guides, and what may be saved.

const POSITIONS: CategoryPosition[] = [
  { positionId: 'p-jr', name: 'Junior EI', departmentId: 'ACA', departmentName: 'Academic' },
  { positionId: 'p-sr', name: 'Senior EI', departmentId: 'ACA', departmentName: 'Academic' },
  { positionId: 'p-lead', name: 'Team Lead', departmentId: 'ACA', departmentName: 'Academic' },
  { positionId: 'p-off', name: 'Office', departmentId: 'ADM', departmentName: 'Admin' },
  { positionId: 'p-cook', name: 'Cook', departmentId: null, departmentName: null },
];
const CATS = [{ id: 'c-safety', name: 'Safety' }, { id: 'c-office', name: 'Office  work' }];

describe('Guide categories — what may be saved', () => {
  it('asks for a name in grey when it is blank, and refuses one over 100 characters or the same as another’s, ignoring case and spaces', () => {
    expect(MAX_GUIDE_CATEGORY_NAME).toBe(100);
    expect(guideCategoryNameProblem('   ', CATS, null)).toEqual({ text: 'Add a name.', blank: true });
    expect(guideCategoryNameProblem('x'.repeat(101), CATS, null)).toEqual({ text: 'Keep the name to 100 characters.', blank: false });
    expect(guideCategoryNameProblem('x'.repeat(100), CATS, null)).toBeNull();
    expect(guideCategoryNameProblem(' SAFETY ', CATS, null)).toEqual({ text: 'There’s already a category called “Safety”.', blank: false });
    expect(guideCategoryNameProblem('office work', CATS, null)).toEqual({ text: 'There’s already a category called “Office  work”.', blank: false });
    expect(guideCategoryNameProblem('Hygiene', CATS, null)).toBeNull();
  });

  it('lets a category keep its own name when it is edited', () => {
    expect(guideCategoryNameProblem('Safety', CATS, 'c-safety')).toBeNull();
    expect(guideCategoryNameProblem('safety', CATS, 'c-office')).not.toBeNull();
  });

  it('takes up to 50 positions — the server’s limit — and refuses 51', () => {
    expect(MAX_GUIDE_CATEGORY_POSITIONS).toBe(50);
    const ids = (n: number) => Array.from({ length: n }, (_, i) => `p-${i}`);
    expect(guideCategoryPositionsProblem([])).toBeNull(); // none: hidden from staff, allowed
    expect(guideCategoryPositionsProblem(ids(50))).toBeNull();
    expect(guideCategoryPositionsProblem(ids(51))).toBe('Choose at most 50 positions — the most one category can list.');
  });
});

describe('Guide categories — who sees each, and how many guides it holds', () => {
  it('says “All positions”, the picked positions in the Positions order, or nothing (hidden from staff) when none are picked', () => {
    expect(whoSeesText({ allPositions: true, positionIds: ['p-jr'] }, POSITIONS)).toBe('All positions');
    expect(whoSeesText({ allPositions: false, positionIds: [] }, POSITIONS)).toBeNull();
    expect(whoSeesText({ allPositions: false }, POSITIONS)).toBeNull();
    expect(whoSeesText({ allPositions: false, positionIds: ['p-sr', 'p-jr'] }, POSITIONS)).toBe('Junior EI and Senior EI');
    expect(whoSeesText({ allPositions: false, positionIds: ['p-cook', 'p-off', 'p-lead', 'p-sr', 'p-jr'] }, POSITIONS)).toBe('Junior EI, Senior EI and 3 more');
    // A position since removed: nobody left to see it.
    expect(whoSeesText({ allPositions: false, positionIds: ['p-gone'] }, POSITIONS)).toBeNull();
  });

  it('counts the positions while their names are still loading', () => {
    expect(whoSeesText({ allPositions: false, positionIds: ['p-jr'] }, undefined)).toBe('1 position');
    expect(whoSeesText({ allPositions: false, positionIds: ['p-jr', 'p-sr'] }, undefined)).toBe('2 positions');
  });

  it('writes names as “A”, “A and B”, “A, B and 2 more”', () => {
    expect([namesLine([]), namesLine(['A']), namesLine(['A', 'B']), namesLine(['A', 'B', 'C', 'D'])]).toEqual(['', 'A', 'A and B', 'A, B and 2 more']);
  });

  it('counts each guide once per category, and says “No guides”, “1 guide”, “4 guides”', () => {
    const guides = [
      { categories: [{ id: 'c-safety' }, { id: 'c-office' }] }, { categories: [{ id: 'c-safety' }, { id: 'c-safety' }] }, { categories: [] }, {},
    ];
    expect(Object.fromEntries(guideCounts(guides))).toEqual({ 'c-safety': 2, 'c-office': 1 });
    expect([guideCountText(0), guideCountText(1), guideCountText(4)]).toEqual(['No guides', '1 guide', '4 guides']);
  });
});

describe('Guide categories — deleting one (BR-GUIDE-24, AC-GUIDE-22)', () => {
  it('counts the guides that would be left with no category — and so be seen by every staff member', () => {
    const guides = [
      { categories: [{ id: 'c-safety' }] }, { categories: [{ id: 'c-safety' }, { id: 'c-office' }] }, { categories: [{ id: 'c-office' }] }, {},
    ];
    expect(onlyCategoryCount(guides, 'c-safety')).toBe(1);
    expect(onlyCategoryCount(guides, 'c-office')).toBe(1);
    expect(onlyCategoryCount(guides, 'c-none')).toBe(0);
  });

  it('says what deleting does in plain words — none filed, some losing it, one or all left with none', () => {
    expect(deleteConsequence(0, 0)).toBe('No guide is filed under it.');
    expect(deleteConsequence(3, 0)).toBe('3 guides lose this category.');
    expect(deleteConsequence(1, 0)).toBe('1 guide loses this category.');
    expect(deleteConsequence(1, 1)).toBe('1 guide loses this category. It would have no category, so every staff member would see it.');
    expect(deleteConsequence(3, 1)).toBe('3 guides lose this category. 1 of them would have no category, so every staff member would see it.');
    expect(deleteConsequence(3, 2)).toBe('3 guides lose this category. 2 of them would have no category, so every staff member would see them.');
    expect(deleteConsequence(3, 3)).toBe('3 guides lose this category. All 3 would have no category, so every staff member would see them.');
  });
});
