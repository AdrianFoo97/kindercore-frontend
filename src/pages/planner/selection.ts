// Operations Planner → selecting many blocks at once: a whole row, a whole
// day, a whole column (an hour), or a rectangle between two blocks
// (Shift-click: top-left to bottom-right across rows and times). Pure, unit-tested.

import type { ScheduleBlock } from '../../types/index.js';
import { teachersOn } from './plannerRules.js';

/** A row as shown: its day and lane, top to bottom. */
export interface ShownRow { day: number; laneId: string }

const overlaps = (b: ScheduleBlock, from: number, to: number) => b.startMinute < to && from < b.startMinute + b.durationMinutes;
const rowKey = (r: ShownRow) => `${r.day}|${r.laneId}`;

/** Every block in these rows (byRow: "day|lane" → its blocks). */
export const blocksInRows = (rows: ShownRow[], byRow: Map<string, ScheduleBlock[]>) =>
  [...new Set(rows.flatMap(r => byRow.get(rowKey(r)) ?? []).map(b => b.id))];

/** Every block shown during [from, to) — a column of the timetable. */
export const blocksInColumn = (rows: ShownRow[], byRow: Map<string, ScheduleBlock[]>, from: number, to: number) =>
  [...new Set(rows.flatMap(r => (byRow.get(rowKey(r)) ?? []).filter(b => overlaps(b, from, to))).map(b => b.id))];

/**
 * The rectangle between two blocks: every row from the first's to the second's
 * (in the order shown) and every time from the earlier start to the later end.
 */
export function blocksInRange(rows: ShownRow[], byRow: Map<string, ScheduleBlock[]>, a: { block: ScheduleBlock; row: ShownRow }, b: { block: ScheduleBlock; row: ShownRow }): string[] {
  const ia = rows.findIndex(r => rowKey(r) === rowKey(a.row));
  const ib = rows.findIndex(r => rowKey(r) === rowKey(b.row));
  if (ia < 0 || ib < 0) return [b.block.id];
  const [top, bottom] = ia <= ib ? [ia, ib] : [ib, ia];
  const from = Math.min(a.block.startMinute, b.block.startMinute);
  const to = Math.max(a.block.startMinute + a.block.durationMinutes, b.block.startMinute + b.block.durationMinutes);
  return blocksInColumn(rows.slice(top, bottom + 1), byRow, from, to);
}

/** Every block like this one: the same subject (or task) and the same teacher(s) — e.g. all of Test Supervisor's Chinese lessons. */
export function blocksLike(b: ScheduleBlock, blocks: ScheduleBlock[]): string[] {
  const who = teachersOn(b).sort().join('|');
  return blocks.filter(o => (o.subjectId ?? null) === (b.subjectId ?? null) && (o.taskId ?? null) === (b.taskId ?? null) && teachersOn(o).sort().join('|') === who).map(o => o.id);
}
