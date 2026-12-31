import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { MyPermissions } from '../../api/me.js';

// Where a linked account opens, and where "Manager view" goes (ADR 0094 §4; staff-app-views.md BR-VIEW-3, 7, 11, 15,
// 19; AC-VIEW-1, 3, 8, 9; Q10). On a phone a linked account always opens its staff Home, as built. On a computer it
// opens the manager view on its admin start page when it has something to manage (a Manager view tile), else its staff
// Home. The admin start page is the unlinked rule (Admin → Leads, else the first module's page), but never No access
// while there is something to manage. If its access can't be read at sign-in, it opens staff Home. Unlinked accounts
// don't change. Every module's start page is an admin page, never a staff one. Pure rules; only the permissions read
// is faked.

const api = vi.hoisted(() => ({ fetchMyPermissions: vi.fn() }));
vi.mock('../../api/me.js', () => api);
const { landingPathFor, managerStartPath, resolveLandingPath, MODULE_HOME, NO_ACCESS_PATH } = await import('../../utils/landingPath.js');
const { MANAGER_AREA_GROUPS, visibleManagerGroups } = await import('../../pages/manage/managerAreas.js');
const { isTeacherSurface } = await import('../../teacherSurface.js');

const perms = (over: Partial<MyPermissions> = {}): MyPermissions => ({ isAdmin: false, modules: [], views: [], ...over });
const ADMIN = perms({ isAdmin: true });
const HR = perms({ modules: ['HR'] });
/** Plans the timetable: the Operation module and that one function (AC-VIEW-3). */
const PLANNER = perms({ modules: ['OPERATION'], views: ['OPERATION_TIMETABLE_PLAN'] });
/** Only tracks upcoming school events (AC-VIEW-16). */
const TRACKER = perms({ modules: ['OPERATION'], views: ['OPERATION_EVENTS_TRACK'] });
/** The built-in Teacher: the Operation module, nothing to manage (AC-VIEW-8). */
const TEACHER = perms({ modules: ['OPERATION'] });
const STAFF_HOME = '/teachers/t-1/home';
/** The Manager view tiles these permissions open, as the tiles page works them out (no Settings pages here). */
const tilesFor = (p: MyPermissions) => visibleManagerGroups({
  hasModule: m => p.isAdmin || p.modules.includes(m), hasView: v => p.isAdmin || p.views.includes(v), hasSettings: false,
});

// In braces: a function returned from beforeEach is run as its clean-up, and mockReset returns the mock.
beforeEach(() => { api.fetchMyPermissions.mockReset(); });

describe('Signing in — where a linked account opens (BR-VIEW-3, 19)', () => {
  it('opens a linked account’s staff Home on a phone, whatever it holds — as built', () => {
    for (const p of [ADMIN, HR, PLANNER, TRACKER, TEACHER, perms()]) {
      expect(landingPathFor(p, 't-1', 'phone'), JSON.stringify(p)).toBe(STAFF_HOME);
    }
  });

  it('opens a linked account that manages something on its admin start page on a computer — the page an unlinked account with the same roles opens: Leads for an Admin (AC-VIEW-1, 3)', () => {
    const cases: [string, MyPermissions, string][] = [
      ['an Admin', ADMIN, '/leads'],
      ['HR', HR, MODULE_HOME.HR],
      ['someone who plans the timetable', PLANNER, MODULE_HOME.OPERATION],
      ['someone who only tracks school events', TRACKER, MODULE_HOME.OPERATION],
    ];
    for (const [who, p, start] of cases) {
      expect(landingPathFor(p, 't-1', 'computer'), who).toBe(start);
      expect(landingPathFor(p, 't-1', 'computer'), who).toBe(landingPathFor(p, null, 'computer'));
    }
  });

  it('opens a linked account with nothing to manage — the built-in Teacher, or no access at all — on its staff Home on a computer too (AC-VIEW-8)', () => {
    expect(landingPathFor(TEACHER, 't-1', 'computer')).toBe(STAFF_HOME);
    expect(landingPathFor(perms(), 't-1', 'computer')).toBe(STAFF_HOME);
  });

  it('leaves unlinked accounts where they open today, on a phone and a computer — Leads, the first module’s page, or No access (AC-VIEW-9)', () => {
    for (const device of ['phone', 'computer'] as const) {
      expect(landingPathFor(ADMIN, null, device), device).toBe('/leads');
      expect(landingPathFor(HR, null, device), device).toBe('/teachers');
      expect(landingPathFor(TEACHER, null, device), device).toBe(MODULE_HOME.OPERATION);
      expect(landingPathFor(perms(), null, device), device).toBe(NO_ACCESS_PATH);
    }
  });
});

describe('Manager view — where it goes (BR-VIEW-7)', () => {
  it('goes to the admin start page — Leads for an Admin, else the first module’s page', () => {
    expect(managerStartPath(ADMIN, tilesFor(ADMIN))).toBe('/leads');
    expect(managerStartPath(HR, tilesFor(HR))).toBe('/teachers');
    expect(managerStartPath(PLANNER, tilesFor(PLANNER))).toBe(MODULE_HOME.OPERATION);
  });

  it('never goes to No access while there is something to manage: with no module, the first tile’s page — e.g. Settings for someone with only a settings page', () => {
    const settingsOnly = MANAGER_AREA_GROUPS.filter(g => g.heading === 'Settings');
    expect(managerStartPath(perms(), settingsOnly)).toBe('/settings');
    // With really nothing, No access, as for an unlinked account.
    expect(managerStartPath(perms(), [])).toBe(NO_ACCESS_PATH);
  });
});

describe('Signing in — reading access first on a computer (Q10)', () => {
  it('reads a linked account’s access on a computer and opens its admin start page', async () => {
    api.fetchMyPermissions.mockResolvedValue(ADMIN);
    expect(await resolveLandingPath('t-1', 'computer')).toBe('/leads');
    expect(api.fetchMyPermissions).toHaveBeenCalledTimes(1);
  });

  it('opens staff Home when a linked account’s access can’t be read on a computer — never No access or Leads', async () => {
    api.fetchMyPermissions.mockImplementation(async () => { throw new Error('Failed to fetch'); });
    expect(await resolveLandingPath('t-1', 'computer')).toBe(STAFF_HOME);
    expect(api.fetchMyPermissions).toHaveBeenCalledTimes(1); // it tried
  });

  it('reads nothing for a linked account on a phone — it opens staff Home — and treats an unlinked account as today', async () => {
    expect(await resolveLandingPath('t-1', 'phone')).toBe(STAFF_HOME);
    expect(api.fetchMyPermissions).not.toHaveBeenCalled();
    api.fetchMyPermissions.mockResolvedValue(HR);
    expect(await resolveLandingPath(null, 'computer')).toBe('/teachers');
  });
});

describe('Every module’s start page is an admin page (ADR 0094 §4)', () => {
  it('never opens the staff app as a module’s start page — the Guides library opens as the admin library, without ?app=teacher', () => {
    expect(Object.values(MODULE_HOME).filter(path => {
      const [pathname, search = ''] = path.split('?');
      return isTeacherSurface(pathname, search ? `?${search}` : '');
    })).toEqual([]);
    expect(MODULE_HOME.OPERATION).toBe('/operations/sops');
  });
});
