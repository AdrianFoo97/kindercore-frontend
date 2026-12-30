// How-To Guides (staff app): what the library says when the search and / or the category filter leave no guide, and the
// one way out it offers (Guides SPEC "Filtered to nothing").

export type WayOut = 'clear-search' | 'clear-filter' | 'clear-both';

export interface NothingFound {
  title: string;
  /** The button's words. */
  label: string;
  wayOut: WayOut;
  /** A category is involved (the filter glyph, not the magnifier). */
  byCategory: boolean;
}

/**
 * `search`: what was typed; `category`: the picked filter's name (null for All categories). Null when neither narrows
 * the list — then it is simply empty (an open category with no guides), with no way out to offer.
 */
export function filteredToNothing(search: string, category: string | null): NothingFound | null {
  const typed = search.trim();
  if (typed && category) {
    return { title: `No guides match “${typed}” in ${category}.`, label: 'Clear search and filter', wayOut: 'clear-both', byCategory: true };
  }
  if (typed) return { title: `No guides match “${typed}”.`, label: 'Clear search', wayOut: 'clear-search', byCategory: false };
  if (category) return { title: `No guides in ${category}.`, label: 'Show all guides', wayOut: 'clear-filter', byCategory: true };
  return null;
}
