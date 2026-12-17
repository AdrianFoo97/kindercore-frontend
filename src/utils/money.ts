/** "RM 1,116.56" — always two decimals. Use this for new RM figures; older pages still have their own (KNOWN-DEBT). */
export function formatMoney(n: number): string {
  return `RM ${n.toLocaleString('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}
