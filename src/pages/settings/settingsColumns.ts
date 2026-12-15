// Settings home: group cards packed into columns by their measured heights, so the tallest column is as short as it
// can be and the stretch of each column's last card to the bottom stays small (UI-CONVENTIONS "The Settings home").

/** Above this many cards, trying every arrangement gets slow (about 3× per card): place each in the shortest column instead. */
export const PACK_MAX_CARDS = 10;

/** How many columns of at least `minWidth` fit in `width`, with `gap` between them. */
export function columnCount(width: number, minWidth: number, gap: number): number {
  return Math.max(1, Math.floor((width + gap) / (minWidth + gap)));
}

/**
 * Pack cards of these heights into `columns` columns so the tallest is as short as it can be (UI-CONVENTIONS "The
 * Settings home"). A card may go in any column; inside a column cards keep their order, and columns run left to right by
 * their first card. Ties: the smaller second-tallest column, and so on; then the plain in-order split. Tries every
 * arrangement (up to PACK_MAX_CARDS cards). Returns card indexes per column.
 */
export function packColumns(heights: number[], columns: number, gap = 0): number[][] {
  const n = heights.length;
  if (n === 0) return [];
  const k = Math.max(1, Math.min(columns, n));
  if (n > PACK_MAX_CARDS) return shortestFirst(heights, k, gap);
  const colOf: number[] = Array(n).fill(0);
  type Layout = { cols: number[][]; key: number[]; inOrder: boolean };
  const found: { best: Layout | null } = { best: null };
  const consider = () => {
    const cols: number[][] = Array.from({ length: k }, () => []);
    colOf.forEach((c, i) => cols[c].push(i));
    const key = cols.map(col => col.reduce((s, i) => s + heights[i], 0) + gap * Math.max(0, col.length - 1)).sort((a, b) => b - a);
    const inOrder = colOf.every((c, i) => i === 0 || c >= colOf[i - 1]);
    const best = found.best;
    if (!best) { found.best = { cols, key, inOrder }; return; }
    for (let i = 0; i < k; i++) {
      if (key[i] < best.key[i]) { found.best = { cols, key, inOrder }; return; }
      if (key[i] > best.key[i]) return;
    }
    if (inOrder && !best.inOrder) found.best = { cols, key, inOrder };
  };
  // Every way to share the cards among exactly k columns, each column named by its first card (no repeats by symmetry).
  const place = (i: number, used: number) => {
    if (n - i < k - used) return; // not enough cards left to fill every column
    if (i === n) { if (used === k) consider(); return; }
    for (let c = 0; c < used; c++) { colOf[i] = c; place(i + 1, used); }
    if (used < k) { colOf[i] = used; place(i + 1, used + 1); }
  };
  place(0, 0);
  return found.best ? found.best.cols : [];
}

/** Each card, in order, into the column that's shortest so far — for sections too big to try every arrangement. */
function shortestFirst(heights: number[], k: number, gap: number): number[][] {
  const cols: number[][] = Array.from({ length: k }, () => []);
  const tall: number[] = Array(k).fill(0);
  heights.forEach((h, i) => {
    const c = tall.indexOf(Math.min(...tall));
    tall[c] += (cols[c].length ? gap : 0) + h;
    cols[c].push(i);
  });
  return cols;
}
