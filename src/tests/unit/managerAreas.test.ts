import { describe, it, expect } from 'vitest';
import APP from '../../App.tsx?raw';
import { MANAGER_AREA_GROUPS, visibleManagerGroups, type ManagerAccess } from '../../pages/manage/managerAreas.js';
import type { ModuleKey, ViewKey } from '../../constants/authModules.js';

// Manager view: which tiles someone sees comes only from their access roles,
// and every tile opens a page guarded exactly like the tile.

const access = (modules: string[], views: string[] = [], hasSettings = false): ManagerAccess => ({
  hasModule: (m: ModuleKey) => modules.includes(m),
  hasView: (v: ViewKey) => views.includes(v),
  hasSettings,
});
const headings = (a: ManagerAccess) => visibleManagerGroups(a).map(g => g.heading);
const labels = (a: ManagerAccess) => visibleManagerGroups(a).flatMap(g => g.areas.map(x => x.label));

/** The <Route …> element for a path, as written in App.tsx. */
function routeFor(path: string): string | null {
  const at = APP.indexOf(`path="${path}"`);
  if (at < 0) return null;
  return APP.slice(at, APP.indexOf('/>', APP.indexOf('</', at)) + 2);
}

describe('Manager view — the areas', () => {
  it('shows a plain teacher nothing to manage', () => {
    expect(visibleManagerGroups(access(['OPERATION']))).toEqual([]);
  });

  it('shows a supervisor their guide, incident and shopping-list desks, grouped like the Operation menu', () => {
    const supervisor = access(['OPERATION'], ['OPERATION_SOP_APPROVE', 'OPERATION_INCIDENT_MANAGE', 'OPERATION_PURCHASE_MANAGE']);
    expect(headings(supervisor)).toEqual(['Guides', 'Incidents', 'Facilities']);
    expect(labels(supervisor)).toEqual(['Manage Guides', 'Author Guides', 'Improvement Inbox', 'Incident Reports', 'Shopping List']);
  });

  it('puts appraisals under Performance Management, and whole-school HR desks only with that function', () => {
    expect(headings(access(['HR']))).toEqual(['Team', 'Performance Management', 'Analysis']); // Analysis: the Talent Matrix
    expect(headings(access(['HR'], ['HR_SEE_ALL_STAFF']))).toEqual(['Team', 'Compensation & Benefits', 'Recruitment & Hiring', 'Performance Management', 'Analysis']);
    const perf = visibleManagerGroups(access(['HR'])).find(g => g.heading === 'Performance Management')!;
    expect(perf.areas.map(a => a.label)).toEqual(['Appraisals', 'Appraisal Schedule', 'Practice Observations']);
  });

  it('lists the Talent Matrix last under Analysis for anyone with HR — alone without the Analysis module, never for someone with Analysis but not HR (AC-AA-63)', () => {
    const analysis = (modules: string[]) => visibleManagerGroups(access(modules)).find(g => g.heading === 'Analysis')?.areas ?? [];
    expect(analysis(['HR']).map(a => [a.label, a.path, a.icon.iconName])).toEqual([['Talent Matrix', '/hr/appraisal-analysis', 'table-cells']]);
    const both = analysis(['HR', 'ANALYSIS']).map(a => a.label);
    expect(both.length).toBeGreaterThan(1);
    expect(both[both.length - 1]).toBe('Talent Matrix');
    expect(analysis(['ANALYSIS']).map(a => a.label)).toEqual(both.slice(0, -1));
    // Listed once, and nowhere else.
    expect(MANAGER_AREA_GROUPS.filter(g => g.areas.some(a => a.path === '/hr/appraisal-analysis')).map(g => g.heading)).toEqual(['Analysis']);
  });

  it('shows the Planner tile under Planning to whoever may plan the timetable — the Supervisor — and never for the Tools module alone (BR-PLAN-58, AC-PLAN-54, 56, 61)', () => {
    const planner = MANAGER_AREA_GROUPS.flatMap(g => g.areas).filter(a => a.label === 'Planner');
    expect(planner.map(a => [a.path, a.module, a.view, a.icon.iconName])).toEqual([['/tools/operations-planner', 'OPERATION', 'OPERATION_TIMETABLE_PLAN', 'calendar-week']]);
    const supervisor = access(['OPERATION'], ['OPERATION_SOP_APPROVE', 'OPERATION_INCIDENT_MANAGE', 'OPERATION_PURCHASE_MANAGE', 'OPERATION_EVENTS_TRACK', 'OPERATION_TIMETABLE_PLAN']);
    // The Supervisor also tracks school events, so Upcoming Events follows the Planner (BR-VIEW-20).
    expect(visibleManagerGroups(supervisor).find(g => g.heading === 'Planning')?.areas.map(a => a.label)).toEqual(['Planner', 'Upcoming Events']);
    expect(labels(access(['OPERATION']))).not.toContain('Planner'); // a Teacher
    expect(labels(access(['TOOLS']))).not.toContain('Planner');
    expect(labels(access(['HR'], ['HR_SEE_ALL_STAFF']))).not.toContain('Planner');
    // The Supervisor gets no Tools desks (Bug Reports, Feature Requests) with it.
    expect(labels(supervisor)).not.toContain('Bug Reports');
    expect(labels(supervisor)).not.toContain('Feature Requests');
  });

  it('lists Event Planning and Upcoming Events under Planning after the Planner — both for someone who plans events, only Upcoming Events for someone who only tracks them (BR-VIEW-20; AC-VIEW-16)', () => {
    const planning = (a: ManagerAccess) => visibleManagerGroups(a).find(g => g.heading === 'Planning')?.areas.map(x => [x.label, x.path, x.icon.iconName]);
    // A planner holds the track function too: the server includes it (accessRoles FUNCTION_INCLUDES).
    expect(planning(access(['OPERATION'], ['OPERATION_EVENTS_MANAGE', 'OPERATION_EVENTS_TRACK']))).toEqual([
      ['Event Planning', '/operations/school-events/planning', 'calendar-days'],
      ['Upcoming Events', '/operations/school-events', 'calendar-check'],
    ]);
    expect(planning(access(['OPERATION'], ['OPERATION_EVENTS_TRACK']))).toEqual([['Upcoming Events', '/operations/school-events', 'calendar-check']]);
    // Someone whose only manager function is tracking events has something to manage.
    expect(visibleManagerGroups(access(['OPERATION'], ['OPERATION_EVENTS_TRACK']))).not.toEqual([]);
    // Neither function: neither tile. The functions mean nothing without the Operation module.
    expect(planning(access(['OPERATION']))).toBeUndefined();
    expect(planning(access(['HR'], ['OPERATION_EVENTS_MANAGE', 'OPERATION_EVENTS_TRACK']))).toBeUndefined();
    const all = MANAGER_AREA_GROUPS.find(g => g.heading === 'Planning')!.areas.map(a => a.label);
    expect(all.slice(0, 3)).toEqual(['Planner', 'Event Planning', 'Upcoming Events']);
  });

  it('shows Settings only to someone with a settings page', () => {
    expect(labels(access([], [], true))).toEqual(['Settings']);
    expect(labels(access([]))).toEqual([]);
  });

  it('opens every tile on a page guarded like the tile', () => {
    for (const area of MANAGER_AREA_GROUPS.flatMap(g => g.areas)) {
      const route = routeFor(area.path);
      expect(route, `${area.label}: ${area.path} isn't a route in App.tsx`).not.toBeNull();
      if (!area.module) continue;
      // The guide pages (RequireGuides) are open to every staff member, and otherwise to the Operation module (ADR 0068).
      const module = route!.includes('<RequireGuides>') ? 'OPERATION' : route!.match(/RequireModule module=\{MODULES\.(\w+)\}/)?.[1];
      expect(module, `${area.label} module`).toBe(area.module);
      const view = route!.match(/RequireView view="(\w+)"/)?.[1];
      // The page may be open to the whole module (showing a manager its full list); the tile can ask for more, never less.
      if (view) expect(area.view, `${area.label} function`).toBe(view);
      // A page open to any one of several functions: the tile asks for exactly the same ones.
      const anyOf = route!.match(/RequireView anyOf=\{\[([^\]]*)\]\}/)?.[1];
      if (anyOf) expect(area.anyView, `${area.label} functions`).toEqual([...anyOf.matchAll(/'(\w+)'/g)].map(m => m[1]));
      else expect(area.anyView, `${area.label}: the tile asks for any of several functions, the page doesn't`).toBeUndefined();
    }
  });

  it('shows Compensation & Benefits with Staff Points to whoever grants points, and Rewards to Deliver too for whole-school HR — never to HR with neither (AC-PTS-130)', () => {
    const comp = (a: ManagerAccess) => visibleManagerGroups(a).find(g => g.heading === 'Compensation & Benefits')?.areas.map(x => [x.label, x.path, x.icon.iconName]);
    expect(comp(access(['HR'], ['HR_POINTS_GRANT']))).toEqual([['Staff Happiness Points', '/hr/points', 'award']]);
    expect(comp(access(['HR'], ['HR_SEE_ALL_STAFF']))).toEqual([['Staff Happiness Points', '/hr/points', 'award'], ['Rewards to Deliver', '/hr/rewards', 'box-open']]);
    expect(comp(access(['HR'], ['HR_POINTS_GRANT', 'HR_SEE_ALL_STAFF']))).toEqual([['Staff Happiness Points', '/hr/points', 'award'], ['Rewards to Deliver', '/hr/rewards', 'box-open']]);
    expect(comp(access(['HR']))).toBeUndefined();
    expect(comp(access(['HR'], ['HR_NOTICES_POST']))).toBeUndefined();
    // The functions mean nothing without the HR module.
    expect(comp(access(['OPERATION'], ['HR_POINTS_GRANT', 'HR_SEE_ALL_STAFF']))).toBeUndefined();
    // Straight after Team, before Recruitment & Hiring.
    expect(headings(access(['HR'], ['HR_POINTS_GRANT']))).toEqual(['Team', 'Compensation & Benefits', 'Performance Management', 'Analysis']);
  });
});
