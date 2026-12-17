/** Lines grouped by their P&L section, in the order the sections first appear, each with its subtotal. */
export function groupBySection<T extends { section: string; amount: number }>(lines: T[]): { section: string; total: number; lines: T[] }[] {
  const out: { section: string; total: number; lines: T[] }[] = [];
  for (const l of lines) {
    let g = out.find(x => x.section === l.section);
    if (!g) { g = { section: l.section, total: 0, lines: [] }; out.push(g); }
    g.lines.push(l);
    g.total = Math.round((g.total + l.amount) * 100) / 100;
  }
  return out;
}
