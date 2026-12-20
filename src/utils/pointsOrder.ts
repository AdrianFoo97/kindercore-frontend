// The order staff see earning rules and rewards in, also used by HR's Settings so both read the same (BR-PTS-65, 216).

/** Earning rules: the most points first, then A to Z. */
export const byMostPoints = (a: { amount: number; label: string }, b: { amount: number; label: string }): number =>
  b.amount - a.amount || a.label.localeCompare(b.label);

/** Rewards: the lowest cost first, then A to Z. */
export const byLowestCost = (a: { cost: number; label: string }, b: { cost: number; label: string }): number =>
  a.cost - b.cost || a.label.localeCompare(b.label);

/** In HR's Settings: what is on first, then what is off, each in the order staff see. */
export const onFirst = <T extends { active: boolean }>(staffOrder: (a: T, b: T) => number) => (a: T, b: T): number =>
  Number(b.active) - Number(a.active) || staffOrder(a, b);
