import { describe, it, expect } from 'vitest';
import { NO_LABEL, findLabels, guideHasLabel, hiddenFromStaff, labelSummaries, labelsInUse } from '../../pages/operations/sopLabels';

// How-To Guides → Labels view: counts per label and which guides a label shows.

const MORNING = { id: 'l-morning', name: 'Morning routine', color: '#f59e0b' };
const SAFETY = { id: 'l-safety', name: 'Safety', color: '#ef4444' };
const guides = [
  { title: 'Open the centre', categories: [{ id: 'l-morning' }] },
  { title: 'Greet parents', categories: [{ id: 'l-morning' }, { id: 'l-safety' }] },
  { title: 'Fire drill', categories: [{ id: 'l-safety' }] },
  { title: 'Order supplies', categories: [] },
  { title: 'Old guide', categories: null },
];

describe('How-To Guides — label view', () => {
  it('counts the guides under each label, in the labels\' own order, and the ones with no label', () => {
    expect(labelSummaries([MORNING, SAFETY], guides)).toEqual({
      labels: [
        { id: 'l-morning', name: 'Morning routine', color: '#f59e0b', count: 2, hidden: false },
        { id: 'l-safety', name: 'Safety', color: '#ef4444', count: 2, hidden: false },
      ],
      unlabelled: 2,
    });
  });

  it('marks a category hidden from staff only for a guide manager who can see it is open to no position — never for staff, who get no positions (ADR 0076; BR-GUIDE-24)', () => {
    const base = { id: 'l-x', name: 'Office only', color: '#64748b' };
    expect(hiddenFromStaff({ ...base, allPositions: false, positionIds: [] })).toBe(true);
    expect(hiddenFromStaff({ ...base, allPositions: false, positionIds: ['p-teacher'] })).toBe(false);
    expect(hiddenFromStaff({ ...base, allPositions: true, positionIds: [] })).toBe(false);
    expect(hiddenFromStaff(base)).toBe(false);
    expect(labelSummaries([{ ...base, allPositions: false, positionIds: [] }], guides).labels[0].hidden).toBe(true);
  });

  it('shows a label with no guides yet as zero, not missing', () => {
    const empty = { id: 'l-empty', name: 'Closing', color: '#64748b' };
    expect(labelSummaries([empty], guides).labels[0].count).toBe(0);
  });

  it('finds labels by any part of the name, whatever the capitals', () => {
    const { labels } = labelSummaries([MORNING, SAFETY], guides);
    expect(findLabels(labels, 'ROUT').map(l => l.name)).toEqual(['Morning routine']);
    expect(findLabels(labels, '  ')).toHaveLength(2);
    expect(findLabels(labels, 'lunch')).toEqual([]);
  });

  it('offers only the labels the shown guides use, e.g. on Favourites', () => {
    const labels = [{ id: 'a', name: 'Arrival' }, { id: 'm', name: 'Meals' }, { id: 'z', name: 'Zoo trip' }];
    const favourites = [{ categories: [{ id: 'z' }] }, { categories: [{ id: 'a' }, { id: 'z' }] }, { categories: [] }];
    expect(labelsInUse(labels, favourites).map(l => l.name)).toEqual(['Arrival', 'Zoo trip']);
    expect(labelsInUse(labels, [])).toEqual([]);
  });

  it('lists labels A–Z by name', () => {
    const labels = [
      { id: 'z', name: 'Zoo trip', color: '#000', count: 1 },
      { id: 'a', name: 'Arrival', color: '#000', count: 5 },
      { id: 'm', name: 'Meals', color: '#000', count: 1 },
    ];
    expect(findLabels(labels, '').map(l => l.name)).toEqual(['Arrival', 'Meals', 'Zoo trip']);
  });

  it('opens a label to just its guides — a guide with two labels shows under both', () => {
    expect(guides.filter(g => guideHasLabel(g, 'l-morning')).map(g => g.title)).toEqual(['Open the centre', 'Greet parents']);
    expect(guides.filter(g => guideHasLabel(g, 'l-safety')).map(g => g.title)).toEqual(['Greet parents', 'Fire drill']);
    expect(guides.filter(g => guideHasLabel(g, NO_LABEL)).map(g => g.title)).toEqual(['Order supplies', 'Old guide']);
    expect(guides.filter(g => guideHasLabel(g, 'ALL'))).toHaveLength(5);
  });
});
