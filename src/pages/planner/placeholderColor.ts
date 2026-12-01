// Operations Planner → a placeholder teacher's colour, chosen by the system:
// one no other teacher has. First from a set of clearly different colours;
// if every one is taken, the hue furthest from all those in use. Pure, unit-tested.

import { freeColor as sharedFreeColor } from '../../utils/freeColor.js';

/** Clearly different colours, readable as a dot and a block tint. */
export const PLACEHOLDER_COLORS = ['#0ea5e9', '#f97316', '#a855f7', '#14b8a6', '#e11d48', '#84cc16', '#6366f1', '#d946ef', '#f59e0b', '#06b6d4', '#22c55e', '#ef4444'];

/** A colour none of `taken` is (the one copy of the rule: utils/freeColor). */
export const freeColor = (taken: string[]): string => sharedFreeColor(taken, PLACEHOLDER_COLORS);
