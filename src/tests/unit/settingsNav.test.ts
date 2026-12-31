import { describe, it, expect } from 'vitest';
import { HRMS, SETTINGS_ACCESS, SETTINGS_GROUPS, groupSections, isSettingsArea, itemForPath, searchSettings, visibleGroups } from '../../pages/settings/settingsNav';

// The Settings area: one grouped list behind the Settings home page, the
// sidebar on every settings page and settings search.

describe('Settings navigation', () => {
  it('lists every setting once, under a group, with somewhere to go and a description', () => {
    const items = SETTINGS_GROUPS.flatMap(g => g.items);
    expect(new Set(items.map(i => i.key)).size).toBe(items.length);
    expect(new Set(items.map(i => i.to)).size).toBe(items.length);
    for (const i of items) {
      expect(i.to, i.key).toMatch(/^\//);
      expect(i.description.length, i.key).toBeGreaterThan(10);
    }
    // HR settings follow the HR modules, in order — the same sections as the HRMS menu.
    expect(SETTINGS_GROUPS.map(g => g.label)).toEqual(expect.arrayContaining(['Recruitment & Hiring', 'Training & Development', 'Performance Management', 'Compensation & Benefits']));
    const order = ['hr-planning', 'compensation', 'recruitment', 'training', 'performance', 'employee-relations'].map(k => SETTINGS_GROUPS.findIndex(g => g.key === k));
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    // …and sit together under one HRMS heading, easy to read by module.
    const hrms = groupSections(SETTINGS_GROUPS).filter(s => s.section === HRMS);
    expect(hrms).toHaveLength(1);
    expect(hrms[0].groups.map(g => g.key)).toEqual(['hr-planning', 'compensation', 'recruitment', 'training', 'performance', 'employee-relations']);
    expect(searchSettings('hrms').map(r => r.item.key)).toEqual(expect.arrayContaining(['recruitment', 'career-missions', 'appraisal-forms', 'payroll']));
    // The former Admin menu is a group of its own.
    expect(SETTINGS_GROUPS.find(g => g.key === 'team-access')?.items.map(i => i.to)).toEqual(
      expect.arrayContaining(['/settings/users', '/settings/auth-roles', '/admin/access-log', '/admin/year-rollover']),
    );
  });

  it('highlights the right setting on its sub-pages too', () => {
    expect(itemForPath('/settings/hr')?.key).toBe('payroll');
    expect(itemForPath('/settings/employee-salary/positions/P1/edit')?.key).toBe('positions');
    expect(itemForPath('/settings/appraisal-forms/abc')?.key).toBe('appraisal-forms');
    // A form's own Talent matrix page is guarded like the main one (AC-AA-1): whole-school HR only.
    expect(itemForPath('/settings/talent-matrix/forms/abc')?.key).toBe('talent-matrix');
    expect(itemForPath('/settings/earning-rules/r1/edit')?.key).toBe('earning-rules');
    expect(itemForPath('/settings/rewards/new')?.key).toBe('rewards');
    // The old Points & rewards address is guarded too, until it's sent on (BR-PTS-141, 142).
    expect(itemForPath('/settings/points-rewards/edit/reward/r1')?.key).toBe('earning-rules');
    expect(itemForPath('/settings/mission-categories')?.key).toBe('mission-categories');
    expect(itemForPath('/settings/auth-roles/r1/views')?.key).toBe('roles');
    expect(itemForPath('/settings/timetable/classes')?.key).toBe('classes');
    expect(itemForPath('/settings/sop-sections')?.key).toBe('how-to-guides');
    expect(itemForPath('/settings/packages/age-groups')?.key).toBe('packages');
    expect(itemForPath('/admin/access-log')?.key).toBe('access-log');
    // A path that merely starts with the same letters isn't a match.
    expect(itemForPath('/settings/hr-extra')).toBeNull();
  });

  it('treats settings pages and the moved admin pages as the Settings area, but not the developer pages', () => {
    expect(isSettingsArea('/settings')).toBe(true);
    expect(isSettingsArea('/settings/finance')).toBe(true);
    expect(isSettingsArea('/admin/year-rollover')).toBe(true);
    expect(isSettingsArea('/admin/test-catalog')).toBe(false);
    expect(isSettingsArea('/teachers')).toBe(false);
  });

  it('finds a setting by any word in its name, description, group or keywords, in any order', () => {
    // On the live site "reward" finds only Rewards; on the test server also the dummy-points seed (Test tools).
    expect(searchSettings('reward', visibleGroups(false)).map(r => r.item.key)).toEqual(['rewards']);
    expect(searchSettings('reward').map(r => r.item.key)).toEqual(['rewards', 'seed-points']);
    expect(searchSettings('WHATSAPP').map(r => r.item.key)).toEqual(['messages']);
    // Appraisals have their own group, Performance Management; "appraisals" or "performance" finds all its parts (Talent matrix included).
    expect(searchSettings('people appraisal').map(r => r.item.key)).toEqual(['appraisal-forms']);
    expect(searchSettings('appraisals').map(r => r.item.key)).toEqual(['appraisal-forms', 'scoring-forms', 'rating-scales', 'score-bands', 'talent-matrix']);
    expect(searchSettings('performance').map(r => r.item.key)).toEqual(['appraisal-forms', 'scoring-forms', 'rating-scales', 'score-bands', 'talent-matrix', 'practice-observations']);
    expect(searchSettings('nine box').map(r => r.item.key)).toEqual(['talent-matrix']);
    expect(searchSettings('rubric').map(r => r.item.key)).toEqual(['rating-scales']);
    expect(searchSettings('   ')).toEqual([]);
    expect(searchSettings('nothing like this')).toEqual([]);
  });

  it('finds Earning rules by “rules”, Earning rules and Grow my pay by “earn”, Rewards by “redeem”, “benefits” and “catalogue”, and both by “points” (AC-PTS-160)', () => {
    const found = (words: string) => searchSettings(words, visibleGroups(false)).map(r => r.item.key);
    expect(found('earn')).toEqual(['grow-my-pay', 'earning-rules']);
    expect(found('rules')).toContain('earning-rules');
    expect(found('rules')).not.toContain('rewards');
    expect(found('redeem')).toEqual(['rewards']);
    expect(found('catalogue')).toEqual(['rewards']);
    expect(found('benefits')).toContain('rewards');
    expect(found('points')).toEqual(expect.arrayContaining(['earning-rules', 'rewards']));
  });

  it('lists Earning rules and Rewards side by side under Compensation & Benefits, with no item for both together, for the same people (AC-PTS-155, 157)', () => {
    const items = SETTINGS_GROUPS.flatMap(g => g.items);
    const compensation = SETTINGS_GROUPS.find(g => g.key === 'compensation')!.items.map(i => [i.label, i.to]);
    const at = compensation.findIndex(([label]) => label === 'Earning rules');
    expect(compensation.slice(at, at + 2)).toEqual([['Earning rules', '/settings/earning-rules'], ['Rewards', '/settings/rewards']]);
    expect(items.some(i => i.key === 'points-rewards' || i.to === '/settings/points-rewards' || i.label === 'Points & rewards')).toBe(false);
    expect(SETTINGS_ACCESS['earning-rules']).toEqual([{ module: 'HR', fn: 'HR_SEE_ALL_STAFF' }]);
    expect(SETTINGS_ACCESS.rewards).toEqual(SETTINGS_ACCESS['earning-rules']);
  });

  it('finds a branch’s opening hours under Company — Lunch break holds only the default lunch length', () => {
    for (const words of ['opening hours', 'branch hours', 'open days', 'operating hours']) {
      const found = searchSettings(words).map(r => r.item.key);
      expect(found, words).toContain('company');
      expect(found, words).not.toContain('lunch-break');
    }
    const lunch = SETTINGS_GROUPS.flatMap(g => g.items).find(i => i.key === 'lunch-break')!;
    expect(lunch.description).toMatch(/minutes a day/i);
    expect(lunch.description).not.toMatch(/opening|branch|hours/i);
    expect(searchSettings('lunch').map(r => r.item.key)).toContain('lunch-break');
    expect(SETTINGS_GROUPS.flatMap(g => g.items).some(i => i.key === 'working-day')).toBe(false);
  });

  it('shows Lunch break to whole-school HR only — never to a planner who isn’t — and the old Working day address still finds it (FB-126; ADR 0053)', () => {
    const viewer = (modules: string[], views: string[] = []) => ({ isAdmin: false, hasAnyModule: modules.length > 0, hasModule: (m: string) => modules.includes(m), hasView: (v: string) => views.includes(v) });
    const keys = (modules: string[], views: string[] = []) => visibleGroups(false, SETTINGS_GROUPS, viewer(modules, views)).flatMap(g => g.items.map(i => i.key));
    expect(SETTINGS_ACCESS['lunch-break']).toEqual([{ module: 'HR', fn: 'HR_SEE_ALL_STAFF' }]);
    expect(keys(['HR'], ['HR_SEE_ALL_STAFF'])).toContain('lunch-break');
    expect(keys(['OPERATION'], ['OPERATION_TIMETABLE_PLAN'])).not.toContain('lunch-break');
    expect(keys(['HR'])).not.toContain('lunch-break'); // HR without whole-school access
    expect(itemForPath('/settings/lunch-break')?.key).toBe('lunch-break');
    expect(itemForPath('/settings/working-day')?.key).toBe('lunch-break');
  });

  it('shows test-server tools only on the test server, and drops a group left empty', () => {
    expect(visibleGroups(false).some(g => g.key === 'test-tools')).toBe(false);
    expect(visibleGroups(true).find(g => g.key === 'test-tools')?.items.map(i => i.key)).toEqual(['reset-candidates', 'seed-points']);
  });

  it('shows each person only the settings their access roles cover, and nothing without a role — Admins see everything', () => {
    const viewer = (modules: string[], views: string[] = []) => ({ isAdmin: false, hasAnyModule: modules.length > 0, hasModule: (m: string) => modules.includes(m), hasView: (v: string) => views.includes(v) });
    const keys = (v: ReturnType<typeof viewer>) => visibleGroups(false, SETTINGS_GROUPS, v).flatMap(g => g.items.map(i => i.key));
    // No access role → nothing. Everyday staff (Operation only) → nothing either: Settings is for managing; your own notifications are in your account menu.
    expect(keys(viewer([]))).toEqual([]);
    expect(keys(viewer(['OPERATION']))).toEqual([]);
    expect(keys(viewer(['MARKETING']))).toEqual(expect.arrayContaining(['messages', 'crm', 'packages']));
    expect(keys(viewer(['MARKETING']))).not.toContain('finance');
    // Finance targets follow the reports they drive (Analysis); recording costs (Finance) gets just Operating cost.
    expect(keys(viewer(['FINANCE']))).toEqual(['operating-cost']);
    expect(keys(viewer(['ANALYSIS']))).toEqual(['finance']);
    // A Team Lead (HR alone) gets no HR set-up page — their work is in HRMS.
    expect(keys(viewer(['HR']))).toEqual([]);
    expect(keys(viewer(['HR'], ['HR_SEE_ALL_STAFF', 'HR_SEE_PAY']))).toEqual(expect.arrayContaining(['org-chart', 'earning-rules', 'rewards', 'recruitment', 'appraisal-forms', 'career-missions', 'positions', 'payroll']));
    // Company-wide and Team & access pages stay Admin-only.
    for (const k of ['company', 'integrations', 'ai', 'users', 'roles']) expect(SETTINGS_ACCESS[k], k).toBeUndefined();
    expect(visibleGroups(false).flatMap(g => g.items).length).toBe(SETTINGS_GROUPS.flatMap(g => g.items.filter(i => !i.testServerOnly)).length);
  });
  it('puts Staff notices alone under HRMS → Employee Relations, shown only to those who may post notices — no Notice categories page any more (AC-NB-28, 112; ADR 0075)', () => {
    const viewer = (modules: string[], views: string[] = []) => ({ isAdmin: false, hasAnyModule: modules.length > 0, hasModule: (m: string) => modules.includes(m), hasView: (v: string) => views.includes(v) });
    const keys = (v: ReturnType<typeof viewer>) => visibleGroups(false, SETTINGS_GROUPS, v).flatMap(g => g.items.map(i => i.key));
    const group = SETTINGS_GROUPS.find(g => g.key === 'employee-relations');
    expect(group).toMatchObject({ label: 'Employee Relations', section: HRMS });
    expect(group?.items.map(i => [i.key, i.to])).toEqual([['staff-notices', '/settings/staff-notices']]);
    expect(keys(viewer(['HR'], ['HR_NOTICES_POST']))).toEqual(['staff-notices']);
    expect(keys(viewer(['HR']))).not.toContain('staff-notices'); // a Team Lead: HR without the function
    expect(keys(viewer(['OPERATION'], ['HR_NOTICES_POST']))).not.toContain('staff-notices'); // the function needs HR
    expect(SETTINGS_GROUPS.flatMap(g => g.items).some(i => i.key === 'notice-categories' || i.key === 'school-news')).toBe(false);
    // The switches and both day counts live there now: searching for any of them finds it.
    for (const term of ['notice', 'team pool', 'school visits', 'new student', 'category']) expect(searchSettings(term).map(r => r.item.key), term).toContain('staff-notices');
  });

  it('has a Task categories page (for whoever may plan the timetable) and no Tasks page — searching “tasks” finds it, and the old Tasks address opens it', () => {
    const items = SETTINGS_GROUPS.flatMap(g => g.items);
    expect(items.some(i => i.key === 'tasks' || i.label === 'Tasks')).toBe(false);
    const categories = items.find(i => i.key === 'task-categories')!;
    expect(categories).toMatchObject({ label: 'Task categories', to: '/settings/task-categories' });
    // Beside Classes and Subjects (the other timetable lists)
    expect(SETTINGS_GROUPS.find(g => g.items.includes(categories))!.items.map(i => i.key)).toEqual(expect.arrayContaining(['classes', 'subjects', 'task-categories']));
    expect(searchSettings('tasks').map(r => r.item.key)).toContain('task-categories');
    expect(itemForPath('/settings/timetable/tasks')?.key).toBe('task-categories');
    expect(itemForPath('/settings/task-categories')?.key).toBe('task-categories');
    const viewer = (modules: string[], views: string[] = []) => ({ isAdmin: false, hasAnyModule: modules.length > 0, hasModule: (m: string) => modules.includes(m), hasView: (v: string) => views.includes(v) });
    const keys = (modules: string[], views: string[] = []) => visibleGroups(false, SETTINGS_GROUPS, viewer(modules, views)).flatMap(g => g.items.map(i => i.key));
    expect(keys(['OPERATION'], ['OPERATION_TIMETABLE_PLAN'])).toContain('task-categories');
    expect(keys(['TOOLS'])).not.toContain('task-categories');
    expect(keys(['OPERATION', 'HR', 'FINANCE'])).not.toContain('task-categories');
  });

  it('shows Classes, Subjects and Task categories to whoever may plan the timetable — the Supervisor — and to no Teacher, HR Manager or Tools-only role (AC-PLAN-67, BR-PLAN-48, 58)', () => {
    const viewer = (modules: string[], views: string[] = []) => ({ isAdmin: false, hasAnyModule: modules.length > 0, hasModule: (m: string) => modules.includes(m), hasView: (v: string) => views.includes(v) });
    const keys = (modules: string[], views: string[] = []) => visibleGroups(false, SETTINGS_GROUPS, viewer(modules, views)).flatMap(g => g.items.map(i => i.key));
    const PLANNING = ['classes', 'subjects', 'task-categories'];
    // The built-in Supervisor: Operation with its functions, "Plan the timetable" among them.
    const supervisor = keys(['OPERATION'], ['OPERATION_SOP_APPROVE', 'OPERATION_INCIDENT_MANAGE', 'OPERATION_PURCHASE_MANAGE', 'OPERATION_EVENTS_TRACK', 'OPERATION_TIMETABLE_PLAN']);
    expect(supervisor).toEqual(expect.arrayContaining(PLANNING));
    for (const k of PLANNING) {
      expect(SETTINGS_ACCESS[k], k).toEqual([{ module: 'OPERATION', fn: 'OPERATION_TIMETABLE_PLAN' }]);
      expect(keys(['OPERATION']), `teacher: ${k}`).not.toContain(k); // a Teacher
      expect(keys(['HR'], ['HR_SEE_ALL_STAFF']), `HR Manager: ${k}`).not.toContain(k);
      expect(keys(['TOOLS']), `Tools only: ${k}`).not.toContain(k);
      expect(keys(['HR'], ['OPERATION_TIMETABLE_PLAN']), `function without Operation: ${k}`).not.toContain(k);
    }
  });

  it('has no Staff to plan page — it lives in the Planner now — and searching “staff to plan” or “planned” finds none (AC-PLAN-84; ADR 0041)', () => {
    const items = SETTINGS_GROUPS.flatMap(g => g.items);
    expect(items.some(i => i.key === 'staff-to-plan' || i.label === 'Staff to plan' || i.to === '/settings/staff-to-plan')).toBe(false);
    expect(Object.keys(SETTINGS_ACCESS)).not.toContain('staff-to-plan');
    for (const q of ['staff to plan', 'planned']) expect(searchSettings(q).map(r => r.item.to), q).not.toContain('/settings/staff-to-plan');
    expect(itemForPath('/settings/staff-to-plan')).toBeFalsy();
  });

  it('has an Event stages page for those who plan school events — not for trackers, other Operation staff or anyone without Operation — found by “stage” (BR-EV-56, AC-EV-52)', () => {
    const items = SETTINGS_GROUPS.flatMap(g => g.items);
    expect(items.find(i => i.key === 'event-stages')).toMatchObject({ label: 'Event stages', to: '/settings/event-stages' });
    expect(itemForPath('/settings/event-stages')?.key).toBe('event-stages');
    expect(searchSettings('stage').map(r => r.item.key)).toContain('event-stages');
    expect(searchSettings('person in charge').map(r => r.item.key)).toContain('event-stages');
    const as = (modules: string[], views: string[]) => visibleGroups(false, SETTINGS_GROUPS, { isAdmin: false, hasAnyModule: modules.length > 0, hasModule: (m: string) => modules.includes(m), hasView: (v: string) => views.includes(v) })
      .flatMap(g => g.items.map(i => i.key));
    expect(as(['OPERATION'], ['OPERATION_EVENTS_MANAGE'])).toContain('event-stages');
    expect(as(['OPERATION'], ['OPERATION_EVENTS_TRACK'])).not.toContain('event-stages');
    expect(as(['OPERATION'], [])).not.toContain('event-stages');
    expect(as(['HR'], ['OPERATION_EVENTS_MANAGE'])).not.toContain('event-stages');
    expect(visibleGroups(false, SETTINGS_GROUPS, { isAdmin: true, hasAnyModule: true, hasModule: () => true, hasView: () => true }).flatMap(g => g.items.map(i => i.key))).toContain('event-stages');
  });

  it('lists Training & qualification under Compensation & Benefits, after Medical claims, for HR with “Manage the training list” or “See pay & salaries” — found by “qualification”, “CGPA”, “mandatory course”, “external training” or “first aid” (1.268.0; ADR 0095)', () => {
    const compensation = SETTINGS_GROUPS.find(g => g.key === 'compensation')!.items.map(i => i.key);
    expect(compensation.indexOf('training-qualification')).toBe(compensation.indexOf('medical-claims') + 1);
    expect(itemForPath('/settings/training-qualification')?.label).toBe('Training & qualification');
    expect(SETTINGS_ACCESS['training-qualification']).toEqual([{ module: 'HR', fn: 'HR_TRAINING_LIST_MANAGE' }, { module: 'HR', fn: 'HR_SEE_PAY' }]);
    const as = (modules: string[], views: string[]) => visibleGroups(false, SETTINGS_GROUPS, { isAdmin: false, hasAnyModule: modules.length > 0, hasModule: (m: string) => modules.includes(m), hasView: (v: string) => views.includes(v) })
      .flatMap(g => g.items.map(i => i.key));
    expect(as(['HR'], ['HR_SEE_PAY'])).toContain('training-qualification');
    expect(as(['HR'], ['HR_TRAINING_LIST_MANAGE'])).toContain('training-qualification');
    expect(as(['HR'], ['HR_SEE_ALL_STAFF'])).not.toContain('training-qualification');
    expect(as(['HR'], ['HR_TRAINING_RECORD'])).not.toContain('training-qualification');
    // The function without the HR module opens nothing.
    expect(as(['FINANCE'], ['HR_TRAINING_LIST_MANAGE', 'HR_SEE_PAY'])).not.toContain('training-qualification');
    expect(as(['FINANCE', 'ANALYSIS'], [])).not.toContain('training-qualification');
    for (const words of ['qualification', 'cgpa', 'mandatory course', 'external training', 'first aid']) {
      expect(searchSettings(words, visibleGroups(false)).map(r => r.item.key), words).toContain('training-qualification');
    }
  });
  it('lists Grow my pay under Compensation & Benefits, after Training & qualification, for HR with “See pay & salaries” only — found by “earn more” or “commission” (AC-GMP-1)', () => {
    const compensation = SETTINGS_GROUPS.find(g => g.key === 'compensation')!.items.map(i => i.key);
    expect(compensation.indexOf('grow-my-pay')).toBe(compensation.indexOf('training-qualification') + 1);
    expect(itemForPath('/settings/grow-my-pay')?.label).toBe('Grow my pay');
    expect(SETTINGS_ACCESS['grow-my-pay']).toEqual([{ module: 'HR', fn: 'HR_SEE_PAY' }]);
    const as = (modules: string[], views: string[]) => visibleGroups(false, SETTINGS_GROUPS, { isAdmin: false, hasAnyModule: modules.length > 0, hasModule: (m: string) => modules.includes(m), hasView: (v: string) => views.includes(v) })
      .flatMap(g => g.items.map(i => i.key));
    expect(as(['HR'], ['HR_SEE_PAY'])).toContain('grow-my-pay');
    expect(as(['HR'], ['HR_SEE_ALL_STAFF'])).not.toContain('grow-my-pay');
    expect(as(['FINANCE', 'ANALYSIS'], [])).not.toContain('grow-my-pay');
    for (const words of ['earn more', 'commission']) {
      expect(searchSettings(words, visibleGroups(false)).map(r => r.item.key), words).toContain('grow-my-pay');
    }
  });
});
