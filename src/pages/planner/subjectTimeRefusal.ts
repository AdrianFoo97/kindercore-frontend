// The server refused Publish / Schedule because lessons are outside their subject's allowed time (409
// OUTSIDE_SUBJECT_TIME; BR-PLAN-121 (3), ADR 0058; UI-CONVENTIONS § "A subject's allowed times"). The screen words it
// itself from the numbers — as `notPlannedRefusal` does — so the words never come from two repos. Pure, unit-tested.

import { ApiError } from '../../api/client.js';
import type { PlannerSubject } from '../../types/index.js';
import { outsideLessonsText } from './plannerRules.js';

/** The server's code (rules.logic.ts `OUTSIDE_SUBJECT_TIME`). */
export const OUTSIDE_SUBJECT_TIME_CODE = 'OUTSIDE_SUBJECT_TIME';

/** The first lesson outside (earliest day, then time, then class) — what "Go to the first" opens. */
export interface OutsideFirst { dayOfWeek: number; startMinute: number; classroomId: string | null; subjectId: string }
/** `subjectIds`: the subjects of the lessons outside (the screen names the subject when there is one). */
export interface OutsideSubjectTimeRefused { count: number; subjectIds: string[]; first: OutsideFirst | null }

/** The refusal, or null for any other error. */
export function outsideSubjectTimeRefusalOf(e: unknown): OutsideSubjectTimeRefused | null {
  if (!(e instanceof ApiError) || e.status !== 409 || (e.code !== OUTSIDE_SUBJECT_TIME_CODE && e.body?.code !== OUTSIDE_SUBJECT_TIME_CODE)) return null;
  const count = Number(e.body?.count);
  if (!(count > 0)) return null;
  const f = e.body?.first as Partial<OutsideFirst> | null | undefined;
  const first = f && typeof f.dayOfWeek === 'number' && typeof f.startMinute === 'number' && typeof f.subjectId === 'string'
    ? { dayOfWeek: f.dayOfWeek, startMinute: f.startMinute, classroomId: f.classroomId ?? null, subjectId: f.subjectId } : null;
  const ids: unknown = e.body?.subjectIds;
  const subjectIds = Array.isArray(ids) ? ids.filter((x): x is string => typeof x === 'string') : [];
  return { count, subjectIds, first };
}

/**
 * The ConfirmDialog's words: "Can’t publish “Term 2” yet" · "3 Music lessons are outside their allowed time. Move them
 * into the allowed time, then publish." — the subject named when they all share one, in the Publish-off reason's words.
 */
export function outsideSubjectTimeDialog(r: OutsideSubjectTimeRefused, o: { name: string; scheduling: boolean; inEditor: boolean; subjects: Pick<PlannerSubject, 'id' | 'name'>[] }): { title: string; message: string } {
  const verb = o.scheduling ? 'schedule' : 'publish';
  const one = r.count === 1;
  const lessons = `${outsideLessonsText(r.count, r.subjectIds.length ? r.subjectIds : one && r.first ? [r.first.subjectId] : [], o.subjects)}.`;
  const next = o.inEditor ? `Move ${one ? 'it' : 'them'} into the allowed time, then ${o.scheduling ? 'schedule it' : 'publish'}.` : `Open it in the editor to move ${one ? 'it' : 'them'}.`;
  return { title: `Can’t ${verb} “${o.name}” yet`, message: `${lessons} ${next}` };
}
