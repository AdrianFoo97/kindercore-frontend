import type { MissionStatus, MissionWithProgress, TeacherCareerData } from '../../api/career-missions.js';
import type { Position } from '../../types/index.js';

// Made-up careers for the staff app's My career page tests: Tina, an Assistant EI, on the way to Junior EI.

export const rank = (positionId: string, name: string, sortOrder: number, maxLevel = 3): Position => ({
  positionId, departmentId: 'ACADEMIC', name, titleWeight: 1, basicSalary: 0, payRangeMin: null, payRangeMax: null, maxLevel,
  sortOrder, inCareerProgression: true, badgeUrl: null,
} as Position);
export const ASSISTANT = rank('p-assistant', 'Assistant EI', 1);
export const JUNIOR = rank('p-junior', 'Junior EI', 2);

/** One promotion mission for Junior EI: done, or how far its evidence is (`steps` = [filled, asked for]). */
export const mission = (id: string, opts: { done?: boolean; steps?: [number, number]; category?: string; status?: MissionStatus } = {}): MissionWithProgress => {
  const status: MissionStatus | null = opts.done ? 'COMPLETED' : opts.status ?? (opts.steps ? 'IN_PROGRESS' : null);
  return {
    id, positionId: JUNIOR.positionId, title: `Mission ${id}`, category: opts.category ?? 'TEACHING', description: null, whyItMatters: null,
    difficulty: 'BASIC', evidenceRequirements: null, required: true, highPriority: false, requiresApproval: false, displayOrder: 0,
    deletedAt: null, createdAt: '2026-12-01T00:00:00Z', updatedAt: '2026-12-01T00:00:00Z', positionName: JUNIOR.name,
    progress: status ? {
      id: `pr-${id}`, teacherId: 't-1', missionId: id, status, evidenceCount: opts.steps?.[0] ?? 0, evidenceTotal: opts.steps?.[1] ?? 0,
      isTargeted: false, notes: null, startedAt: null, submittedAt: null, approvedAt: null, approvedBy: null,
      createdAt: '2026-12-01T00:00:00Z', updatedAt: '2026-12-01T00:00:00Z',
    } : null,
  } as MissionWithProgress;
};
/** `n` promotion missions, the first `done` of them done. */
export const missions = (n: number, done: number) => Array.from({ length: n }, (_, i) => mission(`m${i + 1}`, { done: i < done }));

export const careerOf = (over: { next?: Position | null; missions: MissionWithProgress[]; level?: number; inLadder?: boolean }): TeacherCareerData => {
  const next = over.next === undefined ? JUNIOR : over.next;
  const done = over.missions.filter(m => m.progress?.status === 'COMPLETED').length;
  return {
    teacher: { id: 't-1', name: 'Tina', color: '#7c3aed', positionId: ASSISTANT.positionId, level: over.level ?? 1 },
    positions: [ASSISTANT, JUNIOR], ladder: [ASSISTANT, JUNIOR], currentPosition: ASSISTANT, nextPosition: next,
    nextPositionRequirements: [], missions: over.missions, missionPct: 0, history: [],
    readiness: {
      missions: { completed: done, total: over.missions.length, inProgress: 0, met: done === over.missions.length && over.missions.length > 0 },
      appraisal: { value: null, required: 0, met: true, mock: false },
      safety: { value: null, required: 0, met: true, mock: false },
      sopCompliance: { passed: true, mock: false },
      supervisorApproval: { approved: false, mock: false },
      blockers: [], overallReady: false, isFinalStage: next === null, isCurrentInLadder: over.inLadder ?? true,
    },
  } as TeacherCareerData;
};

/** Tina, signed in (her own career is t-1). */
export const TINA_USER = { id: 'u-1', email: 'tina@kindertech.test', name: 'Tina', role: 'USER', teacherId: 't-1' };
/** An admin with no staff record, as in a View Staff App window. */
export const ADMIN_USER = { id: 'u-admin', email: 'admin@kindertech.test', name: 'Admin', role: 'ADMIN', teacherId: null };
