import { describe, it, expect } from 'vitest';
import { filteredToNothing } from '../../pages/operations/libraryStates.js';

// Staff Guides: what the library says when the search and / or the category filter leave no guide, and the one way out it
// offers (Guides SPEC "Filtered to nothing"). With neither narrowing the list there is nothing to say here.

describe('Staff Guides — what “nothing found” says', () => {
  it('names the search alone with “Clear search”, the category alone with “Show all guides”, both with “Clear search and filter”', () => {
    expect(filteredToNothing('zebra', null)).toEqual({ title: 'No guides match “zebra”.', label: 'Clear search', wayOut: 'clear-search', byCategory: false });
    expect(filteredToNothing('', 'Health')).toEqual({ title: 'No guides in Health.', label: 'Show all guides', wayOut: 'clear-filter', byCategory: true });
    expect(filteredToNothing('zebra', 'Health')).toEqual({ title: 'No guides match “zebra” in Health.', label: 'Clear search and filter', wayOut: 'clear-both', byCategory: true });
  });

  it('says nothing when neither a search nor a category narrows the list — spaces alone aren’t a search', () => {
    expect(filteredToNothing('', null)).toBeNull();
    expect(filteredToNothing('   ', null)).toBeNull();
    expect(filteredToNothing('  zebra ', null)?.title).toBe('No guides match “zebra”.');
  });
});
