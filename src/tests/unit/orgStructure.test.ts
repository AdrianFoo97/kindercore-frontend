import { describe, it, expect } from 'vitest';
import { blockedChoices, branchHeadcount, headsFrom, inHeadlessDepartment, personReportsToProblem, linkedCount, orgTree, peopleTree, reportingIssue, reportingProblem, reportsOutside, reportsToGroups, reportsToOptions, suggestedManagers, teamSize } from '../../pages/settings/orgStructure';

// Settings → HR Planning → Organisational structure.

const pos = (positionId: string, titleWeight: number, reportsToPositionId: string | null = null) =>
  ({ positionId, name: positionId, departmentId: 'ACADEMIC', titleWeight, sortOrder: 0, reportsToPositionId });
const positions = [pos('PRIN', 6), pos('SV', 4, 'PRIN'), pos('SEI', 3, 'SV'), pos('JEI', 2, 'SV'), pos('ADMIN', 0)];
const staff = [
  { id: 'p', name: 'Pat', positionId: 'PRIN' },
  { id: 'a', name: 'Alicia', positionId: 'SV' }, { id: 'b', name: 'Ben', positionId: 'SV' },
  { id: 'n', name: 'Nabila', positionId: 'JEI' }, { id: 'h', name: 'Huda', positionId: 'JEI' },
];

describe('Organisational structure', () => {
  it('draws positions under the one they report to, highest rank first, with their staff A–Z', () => {
    const tree = orgTree(positions, staff);
    expect(tree.map(n => n.position.positionId)).toEqual(['PRIN', 'ADMIN']);
    const sv = tree[0].children[0];
    expect(sv.position.positionId).toBe('SV');
    expect(sv.children.map(n => n.position.positionId)).toEqual(['SEI', 'JEI']);
    expect(sv.children[1].staff.map(s => s.name)).toEqual(['Huda', 'Nabila']);
    expect(branchHeadcount(tree[0])).toBe(5);
    expect(linkedCount(positions)).toBe(3);
  });

  it('suggests the manager from the nearest filled position above — skipping a vacant one — and offers all when several hold it', () => {
    expect(suggestedManagers('SV', positions, staff).people.map(s => s.name)).toEqual(['Pat']);
    // Two supervisors: both offered, neither assumed.
    expect(suggestedManagers('JEI', positions, staff).people.map(s => s.name)).toEqual(['Alicia', 'Ben']);
    expect(suggestedManagers('PRIN', positions, staff)).toEqual({ position: null, people: [] });
    // Supervisor vacant: the line goes up to the Principal.
    expect(suggestedManagers('JEI', positions, staff.filter(s => s.positionId !== 'SV')).people.map(s => s.name)).toEqual(['Pat']);
  });

  it('offers only lines the rules allow: within the department and upwards, or — for its head — another department', () => {
    // Management: Principal (head) ← Shadow Principal. Academic: Supervisor (head) ← Senior EI, Junior EI. Support: no head yet.
    const p = (positionId: string, departmentId: string, titleWeight: number, reportsToPositionId: string | null = null) =>
      ({ positionId, name: positionId, departmentId, titleWeight, sortOrder: 0, reportsToPositionId });
    const all = [p('EP', 'MGMT', 6), p('SP', 'MGMT', 5, 'EP'), p('SV', 'ACAD', 4, 'SP'), p('SEI', 'ACAD', 3, 'SV'), p('EI', 'ACAD', 2, 'SV'), p('STAFF', 'SUP', 1, 'EP')];
    const heads = headsFrom([{ departmentId: 'MGMT', headPositionId: 'EP' }, { departmentId: 'ACAD', headPositionId: 'SV' }, { departmentId: 'SUP', headPositionId: null }]);
    const self = (id: string) => all.find(x => x.positionId === id)!;
    expect(reportsToOptions(all, heads, self('EI')).map(x => x.positionId)).toEqual(['SV', 'SEI']);
    // The head reports outside its department.
    expect(reportsToOptions(all, heads, self('SV')).map(x => x.positionId)).toEqual(['EP', 'SP', 'STAFF']);
    // A department with no head may report to another department while none is marked Management (BR-ORG-7):
    // Support's line to the Principal, flagged before this rule, is now valid with no action (AC-ORG-8).
    expect(reportingIssue(all, heads, self('STAFF'))).toBeNull();
    // A line set before the rules is flagged, not changed.
    expect(reportingIssue(all, heads, { ...self('SEI'), reportsToPositionId: 'EP' })).toBe('It reports within its own department — only the department’s head reports outside it.');
    expect(reportingIssue(all, heads, self('EI'))).toBeNull();
  });

  it('shows a head the positions it can’t pick, and why — e.g. the Principal outside a Management department', () => {
    const p = (positionId: string, departmentId: string, titleWeight: number) => ({ positionId, name: positionId, departmentId, titleWeight, sortOrder: 0, reportsToPositionId: null });
    const all = [p('EP', 'OFFICE', 6), p('OM', 'SUP', 3), p('SV', 'ACAD', 4), p('EI', 'ACAD', 2)];
    const heads = headsFrom([{ departmentId: 'ACAD', headPositionId: 'SV' }]);
    const self = all.find(x => x.positionId === 'SV')!;
    // Only SUP is marked Management, so the Principal (in OFFICE) can’t be picked — it’s shown with the reason.
    expect(blockedChoices(all, heads, self, new Set(['SUP'])).map(b => [b.position.positionId, b.why])).toEqual([['EP', 'not Management']]);
    expect(blockedChoices(all, heads, all.find(x => x.positionId === 'EI')!, new Set(['SUP']))).toEqual([]); // not a head, and its department has one
  });

  it('offers as managers only someone higher in their department or anyone in Management', () => {
    const ranked = [{ positionId: 'EI', departmentId: 'ACAD', titleWeight: 2 }, { positionId: 'SV', departmentId: 'ACAD', titleWeight: 4 }, { positionId: 'EP', departmentId: 'MGMT', titleWeight: 6 }];
    const mgmt = new Set(['MGMT']);
    expect(personReportsToProblem('EI', 'SV', true, ranked, mgmt)).toBeNull();
    expect(personReportsToProblem('EI', 'EP', true, ranked, mgmt)).toBeNull();
    expect(personReportsToProblem('SV', 'EI', true, ranked, mgmt)).not.toBeNull();
    expect(personReportsToProblem('EI', null, false, ranked, mgmt)).toMatch(/Pick who they report to/);
    expect(personReportsToProblem('EP', null, false, ranked, mgmt)).toBeNull();
  });

  it('draws people under the person they report to, A–Z, with anyone whose manager isn’t listed at the top — never leaving anyone out', () => {
    const people = [
      { id: 'p', name: 'Pat', positionId: 'PRIN', reportsToTeacherId: null },
      { id: 'b', name: 'Ben', positionId: 'SV', reportsToTeacherId: 'p' },
      { id: 'a', name: 'Alicia', positionId: 'SV', reportsToTeacherId: 'p' },
      { id: 'n', name: 'Nabila', positionId: 'JEI', reportsToTeacherId: 'a' },
      { id: 'x', name: 'Xena', positionId: 'JEI', reportsToTeacherId: 'left-already' },
    ];
    const roots = peopleTree(people);
    expect(roots.map(r => r.person.name)).toEqual(['Pat', 'Xena']);
    expect(roots[0].children.map(c => c.person.name)).toEqual(['Alicia', 'Ben']);
    expect(roots[0].children[0].children.map(c => c.person.name)).toEqual(['Nabila']);
    expect(teamSize(roots[0])).toBe(3);
    // A loop (each reports to the other) still shows both people, once each.
    const loop = peopleTree([{ id: 'a', name: 'A', positionId: null, reportsToTeacherId: 'b' }, { id: 'b', name: 'B', positionId: null, reportsToTeacherId: 'a' }]);
    expect(loop.map(r => [r.person.name, r.children.map(c => c.person.name)])).toEqual([['A', ['B']]]);
  });

  it('follows the position reporting line — a Junior EI reports to a Supervisor or above, never a Senior EI', () => {
    const line = [
      { positionId: 'EI', name: 'Junior EI', departmentId: 'ACAD', titleWeight: 2, reportsToPositionId: 'SV' },
      { positionId: 'SEI', name: 'Senior EI', departmentId: 'ACAD', titleWeight: 3, reportsToPositionId: 'SV' },
      { positionId: 'SV', name: 'Supervisor', departmentId: 'ACAD', titleWeight: 4, reportsToPositionId: 'EP' },
      { positionId: 'EP', name: 'Principal', departmentId: 'MGMT', titleWeight: 6, reportsToPositionId: null },
    ];
    const mgmt = new Set(['MGMT']);
    expect(personReportsToProblem('EI', 'SV', true, line, mgmt)).toBeNull();
    expect(personReportsToProblem('EI', 'EP', true, line, mgmt)).toBeNull();
    expect(personReportsToProblem('EI', 'SEI', true, line, mgmt)).toBe('They report to someone in a position above theirs: Supervisor, Principal.');
    expect(personReportsToProblem('SV', 'SEI', true, line, mgmt)).toMatch(/above theirs: Principal/);
  });
});

describe('Organisational structure — a department with no head (org-structure.md BR-ORG-6 to 10)', () => {
  // The requirement's example: Management (marked; head Principal 6); Academic (head Supervisor 4, Junior EI 2);
  // Support Team (no head; Admin 0, Helper 0, Clerk 1). departmentOrder = the departments' saved order.
  const p = (positionId: string, departmentId: string | null, titleWeight: number, reportsToPositionId: string | null = null) =>
    ({ positionId, name: positionId, departmentId, titleWeight, sortOrder: 0, reportsToPositionId });
  const org = (reportsTo: Record<string, string> = {}) => [
    p('EP', 'MGMT', 6, reportsTo.EP ?? null), p('SV', 'ACAD', 4, 'EP'), p('JEI', 'ACAD', 2, 'SV'),
    p('ADM', 'SUP', 0, reportsTo.ADM ?? null), p('HLP', 'SUP', 0), p('CLK', 'SUP', 1, reportsTo.CLK ?? null),
  ];
  const heads = headsFrom([{ departmentId: 'MGMT', headPositionId: 'EP' }, { departmentId: 'ACAD', headPositionId: 'SV' }, { departmentId: 'SUP', headPositionId: null }]);
  const clerkHeads = headsFrom([{ departmentId: 'MGMT', headPositionId: 'EP' }, { departmentId: 'ACAD', headPositionId: 'SV' }, { departmentId: 'SUP', headPositionId: 'CLK' }]);
  const MGMT = new Set(['MGMT']);
  const NONE = new Set<string>();
  const ORDER = ['MGMT', 'ACAD', 'SUP'];
  const of = <T extends { positionId: string }>(list: T[], id: string) => list.find(x => x.positionId === id)!;
  const ids = (ps: { positionId: string }[]) => ps.map(x => x.positionId);
  const HEADLESS = 'A department without a head reports within itself or to a position in a Management department.';
  const WITHIN = 'It reports within its own department — only the department’s head reports outside it.';

  it('applies the same rules as the server to a department with no head (AC-ORG-1 to 7, 10)', () => {
    const all = org();
    expect(inHeadlessDepartment(heads, { departmentId: 'SUP' })).toBe(true);
    expect(inHeadlessDepartment(heads, { departmentId: 'ACAD' })).toBe(false);
    expect(inHeadlessDepartment(heads, { departmentId: null })).toBe(false);
    // AC-ORG-1, 2: into Management or nobody; never into Academic while Management is marked.
    expect(reportingProblem(all, heads, of(all, 'ADM'), 'EP', MGMT)).toBeNull();
    expect(reportingProblem(all, heads, of(all, 'ADM'), null, MGMT)).toBeNull();
    expect(reportingProblem(all, heads, of(all, 'ADM'), 'SV', MGMT)).toBe(HEADLESS);
    expect(reportingProblem(all, heads, of(all, 'ADM'), 'JEI', MGMT)).toBe(HEADLESS);
    // AC-ORG-3: nothing marked — any other department.
    expect(reportingProblem(all, heads, of(all, 'ADM'), 'SV', NONE)).toBeNull();
    // AC-ORG-4: no rank check across.
    const low = [...all, p('OFF', 'MGMT', 1)];
    expect(reportingProblem(low, heads, of(low, 'CLK'), 'OFF', MGMT)).toBeNull();
    // AC-ORG-5: rank still counts inside the department.
    expect(reportingProblem(all, heads, of(all, 'HLP'), 'CLK', MGMT)).toBeNull();
    expect(reportingProblem(all, heads, of(all, 'HLP'), 'ADM', MGMT)).toBe('It can only report to a higher-ranked position.');
    // AC-ORG-6: a head set later flags the line (never rewritten), the head's own line stays valid.
    const lined = org({ ADM: 'EP', CLK: 'EP' });
    expect(reportingIssue(lined, heads, of(lined, 'ADM'), MGMT)).toBeNull();
    expect(reportingIssue(lined, clerkHeads, of(lined, 'ADM'), MGMT)).toBe(WITHIN);
    expect(reportingIssue(lined, clerkHeads, of(lined, 'CLK'), MGMT)).toBeNull();
    expect(reportingProblem(lined, clerkHeads, of(lined, 'ADM'), 'CLK', MGMT)).toBeNull();
    // AC-ORG-7: a loop (nothing marked, so the loop is what refuses it).
    const loop = org({ ADM: 'EP' });
    expect(reportingProblem(loop, heads, of(loop, 'EP'), 'ADM', NONE)).toBe('That would make a loop — the position it reports to already reports to it.');
    // AC-ORG-10: Academic has a head — its Junior EI stays inside.
    expect(reportingProblem(all, heads, of(all, 'JEI'), 'EP', MGMT)).toBe(WITHIN);
  });

  it('offers a Support Team position only Management and higher Support Team positions once Management is marked (AC-ORG-1)', () => {
    const all = org();
    expect(ids(reportsToOptions(all, heads, of(all, 'ADM'), MGMT))).toEqual(['EP', 'CLK']);
    expect(ids(reportsToOptions(all, heads, of(all, 'CLK'), MGMT))).toEqual(['EP']);
    // Nothing marked: every other department is offered (AC-ORG-3).
    expect(ids(reportsToOptions(all, heads, of(all, 'ADM'), NONE))).toEqual(['EP', 'SV', 'JEI', 'CLK']);
    // A position may report outside its department when it's the head, or its department has no head.
    expect(reportsOutside(heads, of(all, 'ADM'))).toBe(true);
    expect(reportsOutside(heads, of(all, 'SV'))).toBe(true);
    expect(reportsOutside(heads, of(all, 'JEI'))).toBe(false);
  });

  it('shows a Support Team position the other-department positions it can’t pick, and why', () => {
    const all = org();
    expect(blockedChoices(all, heads, of(all, 'ADM'), MGMT).map(b => [b.position.positionId, b.why])).toEqual([['SV', 'not Management'], ['JEI', 'not Management']]);
    // The Principal already reports to the Admin: picking it would be a loop.
    const loop = org({ EP: 'ADM' });
    expect(blockedChoices(loop, heads, of(loop, 'ADM'), MGMT).map(b => [b.position.positionId, b.why])).toEqual([
      ['EP', 'already reports to this line'], ['SV', 'not Management'], ['JEI', 'not Management'],
    ]);
    // Nothing marked and no loop: nothing greyed out.
    expect(blockedChoices(all, heads, of(all, 'ADM'), NONE)).toEqual([]);
  });

  it('groups the "Reports to" choices by department — its own first, then the others in Settings order, a department it can’t use shut', () => {
    const all = org();
    const groups = reportsToGroups(all, heads, of(all, 'ADM'), MGMT, ['ACAD', 'SUP', 'MGMT']);
    expect(groups.map(g => [g.departmentId, g.shut, g.items.map(i => [i.position.positionId, i.why ?? null])])).toEqual([
      ['SUP', false, [['CLK', null]]],
      ['ACAD', true, [['SV', 'not Management'], ['JEI', 'not Management']]],
      ['MGMT', false, [['EP', null]]],
    ]);
    // A department missing from the saved order goes last.
    const extra = [...all, p('VP', 'BOARD', 5)];
    expect(reportsToGroups(extra, heads, of(extra, 'ADM'), NONE, ORDER).map(g => g.departmentId)).toEqual(['SUP', 'MGMT', 'ACAD', 'BOARD']);
  });

  it('greys out a loop inside an open department group, with the reason', () => {
    // A Director (Management, 7) is open; the Principal already reports to the Clerk — a loop.
    const all = [...org({ EP: 'CLK' }), p('DIR', 'MGMT', 7)];
    const groups = reportsToGroups(all, heads, of(all, 'CLK'), MGMT, ORDER);
    const mgmt = groups.find(g => g.departmentId === 'MGMT')!;
    expect(mgmt.shut).toBe(false);
    expect(mgmt.items.map(i => [i.position.positionId, i.why ?? null])).toEqual([['DIR', null], ['EP', 'already reports to this line']]);
  });

  it('gives a position in a department with a head just its own department, and a position with no department nothing to group', () => {
    const all = [...org(), p('LOOSE', null, 0)];
    expect(reportsToGroups(all, heads, of(all, 'JEI'), MGMT, ORDER).map(g => [g.departmentId, g.shut, ids(g.items.map(i => i.position))])).toEqual([['ACAD', false, ['SV']]]);
    expect(reportsToGroups(all, heads, of(all, 'LOOSE'), MGMT, ORDER)).toEqual([]);
  });
});
