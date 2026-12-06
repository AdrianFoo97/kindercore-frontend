// Settings → HR Planning → Organisational structure: positions arranged by who
// they report to (Junior EI → Supervisor → Principal), each with the staff who
// hold it. Pure logic, no React.

export interface OrgPosition {
  positionId: string;
  name: string;
  departmentId: string | null;
  titleWeight: number;
  sortOrder: number;
  reportsToPositionId?: string | null;
}
export interface OrgStaff { id: string; name: string; positionId: string | null }

export interface OrgNode<P extends OrgPosition = OrgPosition, S extends OrgStaff = OrgStaff> {
  position: P;
  staff: S[];
  children: OrgNode<P, S>[];
}

/** Higher rank first, then the saved order, then A–Z. */
const byRank = (a: OrgPosition, b: OrgPosition) => b.titleWeight - a.titleWeight || a.sortOrder - b.sortOrder || a.name.localeCompare(b.name);

/**
 * The chart: the positions nobody's above (or whose "reports to" is gone) at
 * the top, each with the positions reporting to it beneath — highest rank
 * first at every level — and the staff holding each, A–Z.
 */
export function orgTree<P extends OrgPosition, S extends OrgStaff>(positions: P[], staff: S[]): OrgNode<P, S>[] {
  const ids = new Set(positions.map(p => p.positionId));
  const holders = (id: string) => staff.filter(s => s.positionId === id).sort((a, b) => a.name.localeCompare(b.name));
  const build = (p: P, seen: Set<string>): OrgNode<P, S> => {
    const next = new Set(seen).add(p.positionId);
    const kids = positions.filter(c => c.reportsToPositionId === p.positionId && !next.has(c.positionId)).sort(byRank);
    return { position: p, staff: holders(p.positionId), children: kids.map(c => build(c, next)) };
  };
  const roots = positions.filter(p => !p.reportsToPositionId || !ids.has(p.reportsToPositionId)).sort(byRank);
  return roots.map(p => build(p, new Set()));
}

/** How many positions have a reporting line set — none means the chart is just a row of unconnected positions. */
export const linkedCount = (positions: OrgPosition[]) => positions.filter(p => !!p.reportsToPositionId).length;

/** Everyone in a branch of the chart (the position's own staff and everyone below it). */
export function branchHeadcount(node: OrgNode): number {
  return node.staff.length + node.children.reduce((n, c) => n + branchHeadcount(c), 0);
}

/**
 * Who a staff member in this position would usually report to: the people in
 * the nearest position above it in its reporting line that someone holds — a
 * vacant position (e.g. no Supervisor right now) is skipped and the line goes
 * up to the next one. Several people there → all offered, none assumed.
 */
export function suggestedManagers<S extends OrgStaff>(positionId: string | null, positions: OrgPosition[], staff: S[], selfId?: string): { position: OrgPosition | null; people: S[] } {
  for (const position of positionsAbove(positionId, positions as (OrgPosition & RankedPosition)[])) {
    const people = staff.filter(s => s.positionId === position.positionId && s.id !== selfId).sort((a, b) => a.name.localeCompare(b.name));
    if (people.length) return { position, people };
  }
  return { position: null, people: [] };
}

/** Each department's head position (department id → position id, or null when not set). */
export type DepartmentHeads = Map<string, string | null>;
export const headsFrom = (departments: { departmentId: string; headPositionId?: string | null }[]): DepartmentHeads =>
  new Map(departments.map(d => [d.departmentId, d.headPositionId ?? null]));
export const isDepartmentHead = (heads: DepartmentHeads, p: Pick<OrgPosition, 'positionId' | 'departmentId'>) =>
  !!p.departmentId && heads.get(p.departmentId) === p.positionId;
/** In a department with no head set (not "no department") — its positions may report into Management (BR-ORG-6). */
export const inHeadlessDepartment = (heads: DepartmentHeads, p: Pick<OrgPosition, 'departmentId'>) =>
  !!p.departmentId && !heads.get(p.departmentId);

/**
 * Why `self` can't report to `parentId` — or null. The server's rules
 * (orgStructure.logic): a position reports to a higher-ranked one in its own
 * department; its department's head reports to another department (or nobody,
 * at the top); a department with no head lets its positions report to nobody,
 * or into a management department (any other department while none is marked)
 * with no rank check across (org-structure.md BR-ORG-6..9); never in a loop.
 */
export function reportingProblem(
  all: OrgPosition[], heads: DepartmentHeads, self: Pick<OrgPosition, 'positionId' | 'departmentId' | 'titleWeight'>, parentId: string | null,
  /** Departments marked as management — when any are, other departments' heads report only into them. */
  management: Set<string> = new Set(),
): string | null {
  const head = isDepartmentHead(heads, self);
  const deptHasHead = !!self.departmentId && !!heads.get(self.departmentId);
  if (parentId == null) return head || !deptHasHead ? null : 'It isn’t its department’s head, so it reports to a position in its own department.';
  if (parentId === self.positionId) return 'A position can’t report to itself.';
  const parent = all.find(p => p.positionId === parentId);
  if (!parent) return 'That position no longer exists — pick again.';
  if (head && parent.departmentId === self.departmentId) return 'A department’s head reports to a position in another department.';
  // Once departments are marked as management, heads report only into them.
  if (head && management.size > 0 && !management.has(parent.departmentId ?? '')) return 'A department’s head reports to a position in a management department.';
  const crossDept = parent.departmentId !== self.departmentId;
  // A department with no head: within itself by rank, or into Management (any other department while none is marked) — no rank check across.
  const headless = inHeadlessDepartment(heads, self);
  if (!head && crossDept && !headless) return 'It reports within its own department — only the department’s head reports outside it.';
  if (!head && crossDept && management.size > 0 && !management.has(parent.departmentId ?? '')) return 'A department without a head reports within itself or to a position in a Management department.';
  if (!head && !crossDept && parent.titleWeight <= self.titleWeight) return 'It can only report to a higher-ranked position.';
  const byId = new Map(all.map(p => [p.positionId, p.reportsToPositionId ?? null]));
  const seen = new Set<string>();
  for (let at: string | null | undefined = parentId; at; at = byId.get(at)) {
    if (at === self.positionId) return 'That would make a loop — the position it reports to already reports to it.';
    if (seen.has(at)) break;
    seen.add(at);
  }
  return null;
}

/** Whether `self` may report outside its department at all: its head, or any position in a department with no head (BR-ORG-6). */
export const reportsOutside = (heads: DepartmentHeads, self: Pick<OrgPosition, 'positionId' | 'departmentId'>) =>
  isDepartmentHead(heads, self) || inHeadlessDepartment(heads, self);

/**
 * For a position that may report outside its department: the positions in other departments
 * it still can't pick, and why in a few words — shown greyed out, so a missing choice (e.g. the
 * Principal) explains itself.
 */
export function blockedChoices<P extends OrgPosition>(all: P[], heads: DepartmentHeads, self: Pick<OrgPosition, 'positionId' | 'departmentId' | 'titleWeight'>, management: Set<string> = new Set()): { position: P; why: BlockedWhy }[] {
  if (!reportsOutside(heads, self)) return [];
  return all
    .filter(p => p.positionId !== self.positionId && p.departmentId !== self.departmentId)
    .map(p => ({ position: p, problem: reportingProblem(all, heads, self, p.positionId, management) }))
    .filter((x): x is { position: P; problem: string } => !!x.problem)
    // Across departments the rules refuse only "not into Management" or a loop.
    .map(x => ({ position: x.position, why: /management/i.test(x.problem) ? 'not Management' as const : 'already reports to this line' as const }))
    .sort((a, b) => byRank(a.position, b.position));
}
export type BlockedWhy = 'not Management' | 'already reports to this line';

export interface ReportsToGroup<P extends OrgPosition> {
  departmentId: string | null;
  /** The whole department can't be picked — shown as one greyed group with the reason in its label. */
  shut: boolean;
  /** Its positions, highest rank first; `why` marks one it can't pick (a loop) inside an open group. */
  items: { position: P; why?: BlockedWhy }[];
}

/**
 * The "Reports to" choices by department (design: reports-to groups): its own department first, then the
 * others in department order. A department it can't report into at all is `shut`; a loop is a greyed item
 * inside its group. `departmentOrder` is the departments' ids in their saved order.
 */
export function reportsToGroups<P extends OrgPosition>(all: P[], heads: DepartmentHeads, self: Pick<OrgPosition, 'positionId' | 'departmentId' | 'titleWeight'>, management: Set<string>, departmentOrder: (string | null)[]): ReportsToGroup<P>[] {
  const open = reportsToOptions(all, heads, self, management);
  const blocked = blockedChoices(all, heads, self, management);
  const order = (d: string | null) => { const i = departmentOrder.indexOf(d); return i < 0 ? departmentOrder.length : i; };
  const others = [...new Set([...open, ...blocked.map(b => b.position)].map(p => p.departmentId).filter(d => d !== self.departmentId))]
    .sort((a, b) => order(a) - order(b));
  const groupOf = (d: string | null): ReportsToGroup<P> => {
    const items: ReportsToGroup<P>['items'] = [...open.filter(p => p.departmentId === d).map(position => ({ position })), ...blocked.filter(b => b.position.departmentId === d)];
    return { departmentId: d, shut: items.every(i => i.why === 'not Management'), items };
  };
  const own = { departmentId: self.departmentId, shut: false, items: open.filter(p => p.departmentId === self.departmentId).map(position => ({ position })) };
  return [...(own.items.length ? [own] : []), ...others.map(groupOf)];
}

/** The positions `self` may report to under the rules — highest rank first. */
export function reportsToOptions<P extends OrgPosition>(all: P[], heads: DepartmentHeads, self: Pick<OrgPosition, 'positionId' | 'departmentId' | 'titleWeight'>, management: Set<string> = new Set()): P[] {
  return all.filter(p => p.positionId !== self.positionId && !reportingProblem(all, heads, self, p.positionId, management)).sort(byRank);
}

/** What's wrong with a position's saved reporting line under the rules (e.g. set before them), or null. */
export const reportingIssue = (all: OrgPosition[], heads: DepartmentHeads, p: OrgPosition, management: Set<string> = new Set()) => reportingProblem(all, heads, p, p.reportsToPositionId ?? null, management);
/** The departments marked as management. */
export const managementFrom = (departments: { departmentId: string; isManagement?: boolean }[]) => new Set(departments.filter(d => d.isManagement).map(d => d.departmentId));

// ── A person's "Reports to" (staff records) ─────────────────────────────────
// Everyone reports to someone in a position above theirs in its reporting line
// (Settings → Positions: Junior EI → Supervisor → Principal) — so never a
// Senior EI for a Junior EI. A position with no line set yet: someone
// higher-ranked in their own department, or anyone in Management. Only
// Management staff may report to nobody. The server checks the same (orgStructure.logic).

export interface RankedPosition { positionId: string; departmentId: string | null; titleWeight: number; reportsToPositionId?: string | null; name?: string }

/** Why this person can't report to that manager (null = nobody) — or null when they can. */
export function personReportsToProblem(
  selfPositionId: string | null, managerPositionId: string | null | undefined, managerChosen: boolean,
  positions: RankedPosition[], management: Set<string>,
): string | null {
  const self = positions.find(p => p.positionId === selfPositionId) ?? null;
  const selfInManagement = !!self?.departmentId && management.has(self.departmentId);
  if (!managerChosen) return selfInManagement ? null : 'Pick who they report to — only Management staff can report to nobody.';
  const mgr = positions.find(p => p.positionId === managerPositionId) ?? null;
  // Their position's reporting line (Settings → Positions) decides: anyone in a position above it in that line.
  const line = positionsAbove(selfPositionId, positions);
  if (line.length) {
    if (mgr && line.some(p => p.positionId === mgr.positionId)) return null;
    return `They report to someone in a position above theirs: ${line.map(p => p.name ?? p.positionId).join(', ')}.`;
  }
  // No line set for their position yet: someone higher in their own department, or anyone in Management.
  if (mgr?.departmentId && management.has(mgr.departmentId)) return null;
  if (self && mgr && self.departmentId && mgr.departmentId === self.departmentId && mgr.titleWeight > self.titleWeight) return null;
  return 'They can report to someone higher-ranked in their own department, or anyone in Management.';
}

/** The positions above this one in its reporting line, nearest first (Junior EI → Supervisor → … → Principal). Stops on a loop. */
export function positionsAbove<P extends RankedPosition>(positionId: string | null, positions: P[]): P[] {
  const out: P[] = [];
  const seen = new Set<string>(positionId ? [positionId] : []);
  let next = positions.find(p => p.positionId === positionId)?.reportsToPositionId ?? null;
  while (next && !seen.has(next)) {
    seen.add(next);
    const p = positions.find(x => x.positionId === next);
    if (!p) break;
    out.push(p);
    next = p.reportsToPositionId ?? null;
  }
  return out;
}

// ── By person: who each staff member reports to (Teacher.reportsToTeacherId,
// set on their staff record). This is what decides someone's team in HRMS.

export interface OrgPerson { id: string; name: string; positionId: string | null; reportsToTeacherId?: string | null }
export interface PersonNode<S extends OrgPerson = OrgPerson> { person: S; children: PersonNode<S>[] }

/**
 * People under the person they report to, A–Z at every level. Anyone whose
 * manager isn't in the list (left, or not set) sits at the top. A loop can't
 * hang the chart or hide anyone: each branch stops at someone already above
 * it, and anyone only reachable through a loop starts their own branch.
 */
export function peopleTree<S extends OrgPerson>(people: S[]): PersonNode<S>[] {
  const ids = new Set(people.map(p => p.id));
  const byName = (a: S, b: S) => a.name.localeCompare(b.name);
  const build = (p: S, seen: Set<string>): PersonNode<S> => {
    const next = new Set(seen).add(p.id);
    const kids = people.filter(c => c.reportsToTeacherId === p.id && !next.has(c.id)).sort(byName);
    return { person: p, children: kids.map(c => build(c, next)) };
  };
  const tops = people.filter(p => !p.reportsToTeacherId || !ids.has(p.reportsToTeacherId)).sort(byName);
  const roots = tops.map(p => build(p, new Set()));
  // Nobody is left off: someone only reachable through a loop starts their own branch.
  const shown = new Set<string>();
  const mark = (n: PersonNode<S>) => { shown.add(n.person.id); n.children.forEach(mark); };
  roots.forEach(mark);
  for (const p of [...people].sort(byName)) {
    if (shown.has(p.id)) continue;
    const branch = build(p, new Set());
    mark(branch);
    roots.push(branch);
  }
  return roots;
}

/** Everyone below this person (directly or further down) — their team in HRMS. */
export function teamSize(node: PersonNode): number {
  return node.children.reduce((n, c) => n + 1 + teamSize(c), 0);
}

// ── Who a person reports to (staff-records.md Part B; ADR 0027) — the twin of the server's reportsToProblem / managerIssue,
// with the same words. The field's value: '' = not answered, NOBODY = top of the organisation, else a staff id. ──────

export const NOBODY = 'NOBODY';
/** A staff member as the reporting rule sees them; `left` = no longer current. */
export interface LinePerson { id: string; name: string; positionId: string | null; reportsToTeacherId?: string | null; left: boolean }

/** Has someone left by `today` ('YYYY-MM-DD', Malaysia)? They're current through their last working day, as at sign-in. */
export const leftBy = (resignedAt: string | null | undefined, today: string) => !!resignedAt && resignedAt.slice(0, 10) < today;

/** The field's value as the server takes it: undefined = not answered, null = Nobody, else the id. */
export const reportsToAnswer = (value: string): string | null | undefined => (value === '' ? undefined : value === NOBODY ? null : value);

/** Why this answer can't be saved, or null — as the server's rule (same order, same words). */
export function reportsToProblem(
  self: { id: string | null; positionId: string | null }, answer: string | null | undefined,
  staff: LinePerson[], positions: RankedPosition[], management: Set<string>,
): string | null {
  if (answer === undefined) return 'Choose who they report to.';
  const selfPos = positions.find(p => p.positionId === self.positionId) ?? null;
  const selfInManagement = !!selfPos?.departmentId && management.has(selfPos.departmentId);
  if (answer === null) {
    if (!management.size) return 'Mark your Management department in Settings → Departments first — only its staff can report to nobody.';
    return selfInManagement ? null : 'Only staff in a Management department can report to nobody — choose who they report to.';
  }
  const mgr = staff.find(p => p.id === answer);
  if (!mgr) return 'That staff member doesn’t exist — choose again.';
  if (self.id && answer === self.id) return 'Someone can’t report to themselves';
  if (self.id) {
    // Walking up from the manager (with this change in place) must never reach this person.
    const reportsTo = new Map(staff.map(p => [p.id, p.id === self.id ? answer : p.reportsToTeacherId ?? null]));
    const seen = new Set<string>([answer]);
    let next = reportsTo.get(answer) ?? null;
    while (next && !seen.has(next)) {
      if (next === self.id) return 'That would make a loop — they already report (directly or further up) to this person';
      seen.add(next);
      next = reportsTo.get(next) ?? null;
    }
  }
  if (mgr.left) return `Needs changing — ${mgr.name} has left.`;
  if (!self.positionId) return null;
  return personReportsToProblem(self.positionId, mgr.positionId, true, positions, management);
}

/** May this person be chosen (current, allowed by the line)? The picker's list — never someone who has left. */
export const managerAllowed = (self: { id: string | null; positionId: string | null }, p: LinePerson, staff: LinePerson[], positions: RankedPosition[], management: Set<string>) =>
  p.id !== self.id && !p.left && reportsToProblem(self, p.id, staff, positions, management) === null;

/** Is this person's position in a Management department (only they may report to nobody)? */
export function inManagement(positionId: string | null, positions: RankedPosition[], management: Set<string>): boolean {
  const p = positions.find(x => x.positionId === positionId);
  return !!p?.departmentId && management.has(p.departmentId);
}

/** Their current direct reports, A–Z — the leaver warning (BR-STAFF-16). */
export const directReportsOf = (staff: LinePerson[], id: string) =>
  staff.filter(p => p.reportsToTeacherId === id && !p.left).map(p => p.name).sort((a, b) => a.localeCompare(b));
