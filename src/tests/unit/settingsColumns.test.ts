import { describe, it, expect } from 'vitest';
import { PACK_MAX_CARDS, columnCount, packColumns } from '../../pages/settings/settingsColumns';

// Settings home: group cards packed into columns by their measured heights, so the tallest column is as short as it can
// be (UI-CONVENTIONS "The Settings home"). A card may go to any column but keeps its order inside it; columns run left to
// right by their first card. Ties go to the plain in-order split. Past PACK_MAX_CARDS, each card goes to the shortest column.

/** Each column's height: its cards plus the gaps between them. */
const tallness = (cols: number[][], heights: number[], gap: number) => cols.map(c => c.reduce((s, i) => s + heights[i], 0) + gap * Math.max(0, c.length - 1));

describe('Settings home — card columns', () => {
  it('fits as many columns as the width allows, at least one', () => {
    expect(columnCount(1000, 300, 16)).toBe(3);
    expect(columnCount(600, 300, 16)).toBe(1);
    expect(columnCount(0, 300, 16)).toBe(1);
  });

  it('packs HRMS’ six cards into three columns with the shortest tallest column', () => {
    // HR planning, Pay, Recruitment, Training, Performance, Staff notices — measured in the browser.
    const heights = [286, 204, 204, 204, 532, 204];
    const cols = packColumns(heights, 3, 16);
    expect(cols).toEqual([[0, 1], [2, 3, 5], [4]]);
    expect(Math.max(...tallness(cols, heights, 16))).toBe(644);
  });

  it('always fills exactly the columns asked for — never an empty one — with every card once, in order inside each column', () => {
    const heights = [120, 340, 80, 200, 260, 90, 150];
    for (const k of [1, 2, 3, 4, 7]) {
      const cols = packColumns(heights, k, 16);
      expect(cols, `${k} columns`).toHaveLength(k);
      for (const c of cols) expect(c.length, `${k} columns`).toBeGreaterThan(0);
      expect(cols.flat().sort((a, b) => a - b)).toEqual([0, 1, 2, 3, 4, 5, 6]);
      for (const c of cols) expect([...c].sort((a, b) => a - b)).toEqual(c);
      expect(cols.map(c => c[0])).toEqual(cols.map(c => c[0]).sort((a, b) => a - b)); // left to right by first card
    }
  });

  it('gives each card its own column when there are fewer cards than columns, and nothing for no cards', () => {
    expect(packColumns([300, 100], 3, 16)).toEqual([[0], [1]]);
    expect(packColumns([300], 4, 16)).toEqual([[0]]);
    expect(packColumns([], 3, 16)).toEqual([]);
  });

  it('keeps the plain in-order split when another arrangement is no shorter', () => {
    expect(packColumns([100, 100, 100, 100], 2, 0)).toEqual([[0, 1], [2, 3]]);
    expect(packColumns([200, 100, 100, 200], 2, 16)).toEqual([[0, 1], [2, 3]]);
    // 200 | 200 + 100 ties with 200 + 100 | 200: the in-order one wins.
    expect(packColumns([200, 200, 100], 2, 0)).toEqual([[0], [1, 2]]);
    expect(packColumns([100, 100, 200, 100], 2, 0)).toEqual([[0, 1], [2, 3]]);
  });

  it('moves a card out of order when that makes the tallest column shorter', () => {
    // In order, the best is [200] | [300, 100] = 400 tall; [200, 100] | [300] is 300.
    expect(packColumns([200, 300, 100], 2, 0)).toEqual([[0, 2], [1]]);
  });

  it('above PACK_MAX_CARDS, puts each card in turn into the shortest column', () => {
    expect(PACK_MAX_CARDS).toBe(10);
    const heights = [500, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100]; // 11 cards
    expect(packColumns(heights, 2, 0)).toEqual([[0, 6, 8, 10], [1, 2, 3, 4, 5, 7, 9]]);
    const even = Array(12).fill(100);
    expect(packColumns(even, 3, 16)).toEqual([[0, 3, 6, 9], [1, 4, 7, 10], [2, 5, 8, 11]]);
    // At exactly PACK_MAX_CARDS every arrangement is still tried: the 700 | 700 split that keeps the cards in order.
    expect(packColumns(heights.slice(0, PACK_MAX_CARDS), 2, 0)).toEqual([[0, 1, 2], [3, 4, 5, 6, 7, 8, 9]]);
  });
});
