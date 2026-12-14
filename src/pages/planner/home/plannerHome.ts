// Planner home → what needs attention, worked out from the branch's data:
// the working copy's health (unfinished lessons, double-bookings, classes
// short of their weekly lessons) and when things were saved. Pure, unit-tested.

import type { Classroom, PlannerSubject, ScheduleBlock, Teacher } from '../../../types/index.js';
import type { SavedTimetable } from '../../../api/planner.js';
import { malaysiaDay } from '../../../utils/malaysiaDate.js';
import { clashesIn, missingIn } from '../plannerRules.js';
import { lessonsByClass, lessonsLeft } from '../subjectLessons.js';

export interface WeekHealth {
  lessons: number;
  /** Lessons missing a subject or teacher (tasks without a teacher too). */
  incomplete: number;
  /** Blocks double-booked (a teacher in two places, or a class with two things). */
  clashes: number;
  /** Classes still short of their weekly lessons, most short first. */
  short: { className: string; missing: number }[];
}

export function weekHealth(blocks: ScheduleBlock[], every: ScheduleBlock[], teachers: Teacher[], classes: Classroom[], subjects: PlannerSubject[]): WeekHealth {
  const missingByClass = new Map<string, number>();
  for (const s of subjects) {
    for (const row of lessonsByClass(s, classes, blocks)) {
      const left = lessonsLeft([row]);
      if (left) missingByClass.set(row.className, (missingByClass.get(row.className) ?? 0) + left);
    }
  }
  return {
    lessons: blocks.filter(b => !b.taskId).length,
    incomplete: blocks.filter(b => missingIn(b)).length,
    clashes: clashesIn(blocks, every, teachers).size,
    short: [...missingByClass].map(([className, missing]) => ({ className, missing })).sort((a, b) => b.missing - a.missing || a.className.localeCompare(b.className)),
  };
}

/** "just now", "5 min ago", "3 h ago", "yesterday", "4 days ago", then the date. */
export function ago(iso: string, now: Date = new Date()): string {
  const mins = Math.floor((now.getTime() - new Date(iso).getTime()) / 60_000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.floor(hours / 24);
  if (days === 1) return 'yesterday';
  if (days < 7) return `${days} days ago`;
  return new Date(iso).toLocaleDateString('en-MY', { day: 'numeric', month: 'short', year: 'numeric' });
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "14 Dec" — the Malaysian day; with the year ("14 Dec 2025") only when it isn't this Malaysian year. */
export function myDay(iso: string, now: Date = new Date()): string {
  const d = malaysiaDay(new Date(iso));
  const year = d.slice(0, 4);
  return `${Number(d.slice(8, 10))} ${MONTHS[Number(d.slice(5, 7)) - 1]}${year === malaysiaDay(now).slice(0, 4) ? '' : ` ${year}`}`;
}

/**
 * Who changed this timetable's status, as its meta line starts (BR-PLAN-59; UI-CONVENTIONS §5 "Who changed a
 * timetable's status"): "Published by Aisyah on 14 Dec", "Scheduled by Aisyah", "Was published by …", "Unpublished by …",
 * "Schedule cancelled by …". Null when it isn't known (before this was recorded) or doesn't fit the status — then no name.
 * One that went live by itself on its date counts its scheduler as the publisher, dated when it went live.
 */
export function statusByText(t: Pick<SavedTimetable, 'status' | 'publishedAt' | 'lastAction'>, now: Date = new Date()): string | null {
  const a = t.lastAction;
  if (!a?.byName) return null;
  const liveDay = myDay(t.publishedAt ?? a.at, now);
  const wentLive = a.kind === 'PUBLISHED' || a.kind === 'SCHEDULED';
  switch (t.status) {
    case 'published': return wentLive ? `Published by ${a.byName} on ${liveDay}` : null;
    case 'past': return wentLive ? `Was published by ${a.byName} on ${liveDay}` : null;
    case 'scheduled': return a.kind === 'SCHEDULED' ? `Scheduled by ${a.byName}` : null;
    case 'draft':
      if (a.kind === 'UNPUBLISHED') return `Unpublished by ${a.byName} on ${myDay(a.at, now)}`;
      if (a.kind === 'UNSCHEDULED') return `Schedule cancelled by ${a.byName} on ${myDay(a.at, now)}`;
      return null;
    default: return null;
  }
}

/** "1 block", "112 blocks". */
export const blocksText = (n: number): string => `${n} block${n === 1 ? '' : 's'}`;
