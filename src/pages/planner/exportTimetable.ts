import * as XLSX from 'xlsx';
import type { Classroom, ScheduleBlock, Teacher } from '../../types/index.js';
import { DAY_END, DAY_START, DAYS, clock } from './timeline.js';
import { teachersOn } from './plannerRules.js';

// Operations Planner → Export: the branch's week as an Excel file.
//   • a sheet per class — the class's own timetable: the subject only (no
//     teacher, no class name), ready to print or share with parents;
//   • a sheet per teacher — what they teach and where ("Math (N1)");
//   • a sheet of tasks.

/** Rows are half-hour slots — quarter-hour ones on a sheet with a block off the half hour, so none is missed (BR-PLAN-116). */
const HALF_HOUR = 30;
const QUARTER_HOUR = 15;

/** The sheet's row step: half hours while every start and end is on one (today's printouts stay as they are), else quarter hours. */
export function rowStep(blocks: Pick<ScheduleBlock, 'startMinute' | 'durationMinutes'>[]): number {
  return blocks.every(b => b.startMinute % HALF_HOUR === 0 && (b.startMinute + b.durationMinutes) % HALF_HOUR === 0) ? HALF_HOUR : QUARTER_HOUR;
}

/** What a block says in a cell — differs by who the sheet is for. */
type CellText = (b: ScheduleBlock) => string;

/** One sheet: time down the side, days across, each cell what's on then. */
export function timetableRows(blocks: ScheduleBlock[], text: CellText): string[][] {
  const step = rowStep(blocks);
  // From the step just before the first block (a 12:20 lunch part starts a row at 12:15).
  const minTime = blocks.length ? Math.floor(Math.min(...blocks.map(b => b.startMinute)) / step) * step : DAY_START;
  const maxTime = blocks.length ? Math.max(...blocks.map(b => b.startMinute + b.durationMinutes)) : DAY_END;
  const rows: string[][] = [['Time', ...DAYS]];
  for (let t = minTime; t < maxTime; t += step) {
    const row = [clock(t)];
    for (let d = 0; d < DAYS.length; d++) {
      row.push(blocks.filter(b => b.dayOfWeek === d && b.startMinute <= t && t < b.startMinute + b.durationMinutes).map(text).filter(Boolean).join(' | '));
    }
    rows.push(row);
  }
  return rows;
}

/** A class's own timetable: just the subject (or the task). */
export const classCell: CellText = b => b.subject?.name ?? b.task?.name ?? '';

/** `isPlanned`: only planned staff (and placeholders) get a sheet — someone who has left or isn't planned doesn't (BR-PLAN-62). */
export function exportTimetable(blocks: ScheduleBlock[], classrooms: Classroom[], teachers: Teacher[], currentTimetableName: string | null, isPlanned: (id: string) => boolean = () => true): void {
  const wb = XLSX.utils.book_new();
  const addSheet = (rows: string[][], name: string) => {
    const ws = XLSX.utils.aoa_to_sheet(rows);
    ws['!cols'] = [{ wch: 10 }, ...DAYS.map(() => ({ wch: 24 }))];
    XLSX.utils.book_append_sheet(wb, ws, name.substring(0, 31)); // Excel's sheet-name limit
  };

  // A sheet per class — subjects only.
  for (const cls of classrooms.filter(c => c.isActive)) {
    addSheet(timetableRows(blocks.filter(b => b.classroomId === cls.id), classCell), cls.name);
  }
  // A sheet per teacher — what and where.
  for (const t of teachers.filter(x => x.isActive && isPlanned(x.id))) {
    const mine = blocks.filter(b => teachersOn(b).includes(t.id));
    if (!mine.length) continue;
    addSheet(timetableRows(mine, b => [b.subject?.name ?? b.task?.name, b.classroom?.name && `(${b.classroom.name})`].filter(Boolean).join(' ')), `Teacher - ${t.name}`);
  }
  // Tasks — who does what.
  const taskBlocks = blocks.filter(b => b.taskId);
  if (taskBlocks.length) {
    addSheet(timetableRows(taskBlocks, b => `${b.task?.name ?? 'Task'} — ${teachersOn(b).map(id => teachers.find(x => x.id === id)?.name).filter(Boolean).join(', ')}`), 'Tasks');
  }
  XLSX.writeFile(wb, `${currentTimetableName || 'Timetable'}.xlsx`);
}
