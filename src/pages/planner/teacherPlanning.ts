// Planner → Details → Teachers: what they may teach, across the branches they work at (FB-123: no longer on the staff record).
// Each branch has its own subjects, so the same subject (e.g. Chinese) has a
// different record at each branch. A teacher picks a subject by NAME — once —
// and that allows it at every branch they work at. Pure, unit-tested.

export interface BranchSubject { id: string; name: string; color: string; branchId?: string | null }
export interface SubjectChoice { name: string; color: string; ids: string[] }

/** Is this record at one of their branches? (No branches set → every branch.) */
const atTheirBranches = (branchId: string | null | undefined, branchIds: string[]) => !branchIds.length || !branchId || branchIds.includes(branchId);
const key = (name: string) => name.trim().toLowerCase();

/** One choice per subject name across their branches, A–Z — e.g. Bukit Indah {Chinese, English} + Skudai {Chinese, Math} → Chinese, English, Math. */
export function subjectChoices(subjects: BranchSubject[], branchIds: string[]): SubjectChoice[] {
  const byName = new Map<string, SubjectChoice>();
  for (const s of subjects.filter(x => atTheirBranches(x.branchId, branchIds))) {
    const k = key(s.name);
    const c = byName.get(k);
    if (c) c.ids.push(s.id); else byName.set(k, { name: s.name.trim(), color: s.color, ids: [s.id] });
  }
  return [...byName.values()].sort((a, b) => a.name.localeCompare(b.name));
}

/** A choice is on when any of its records is allowed. */
export const choiceOn = (c: SubjectChoice, allowed: string[]) => c.ids.some(id => allowed.includes(id));

/** Tick / untick a subject by name: every record of it at their branches together. */
export function toggleChoice(c: SubjectChoice, allowed: string[]): string[] {
  return choiceOn(c, allowed) ? allowed.filter(id => !c.ids.includes(id)) : [...new Set([...allowed, ...c.ids])];
}

/**
 * What to save: each subject they picked, at every branch they work at now
 * (so adding a branch carries their subjects over); classes only at their branches.
 * The server keeps the same rule for a branch change made on the staff record (services/planner/teacherPlanning.logic.ts; ADR 0051).
 */
export function allowedToSave(allowedSubjectIds: string[], subjects: BranchSubject[], branchIds: string[]): string[] {
  const picked = new Set(subjects.filter(s => allowedSubjectIds.includes(s.id)).map(s => key(s.name)));
  return subjects.filter(s => picked.has(key(s.name)) && atTheirBranches(s.branchId, branchIds)).map(s => s.id);
}
