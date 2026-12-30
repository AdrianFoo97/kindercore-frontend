import { describe, it, expect } from 'vitest';
import APP from '../../App.tsx?raw';
import { isTeacherSurface } from '../../teacherSurface.js';

// The addresses this batch added or moved, as written in App.tsx: a joiner's onboarding page for HR (FB-109), My onboarding
// and My strengths in the staff app (FB-109, FB-116), and Settings → Lunch break with the old Working day address sent
// there (FB-126). Since 2026-12-28 the old My onboarding address opens My training's Onboarding page. Read from the
// source, as notificationRoutes.test.ts does, so a guard dropped from a route shows here.

/** The <Route …> element for a path, as written in App.tsx. */
function routeFor(path: string): string | null {
  const at = APP.indexOf(`path="${path}"`);
  if (at < 0) return null;
  return APP.slice(at, APP.indexOf('/>', APP.indexOf('</', at)) + 2);
}
/** A route written on one line, as App.tsx writes its redirects. */
const routeLine = (path: string) => APP.split('\n').find(l => l.includes(`<Route path="${path}"`))?.trim() ?? null;

describe('Routes added by onboarding by week, My strengths and the lunch break', () => {
  it('opens a joiner’s onboarding page (/hr/onboarding/:teacherId) only for whole-school HR — the same guards as HR’s list', () => {
    const person = routeFor('/hr/onboarding/:teacherId')!;
    expect(person).toContain('<RequireModule module={MODULES.HR}><RequireView view="HR_SEE_ALL_STAFF">');
    expect(person).toContain('<StaffOnboardingPersonPage />');
    expect(routeFor('/hr/onboarding')).toContain('<RequireModule module={MODULES.HR}><RequireView view="HR_SEE_ALL_STAFF">');
  });

  it('puts My strengths and My training’s Onboarding page in the staff app, and sends the old My onboarding address to that page, replacing it, Back going Home', () => {
    expect(routeLine('/teachers/:id/my-onboarding')).toBe('<Route path="/teachers/:id/my-onboarding" element={<Navigate to="../my-training/onboarding" relative="path" replace state={FIRST_ENTRY_STATE} />} />');
    expect(routeFor('/teachers/:id/my-training/onboarding')).toContain('<TeacherMyOnboardingPage />');
    expect(routeFor('/teachers/:id/my-strengths')).toContain('<MyStrengthsPage />');
    for (const path of ['/teachers/t-1/my-onboarding', '/teachers/t-1/my-training/onboarding', '/teachers/t-1/my-strengths']) expect(isTeacherSurface(path, ''), path).toBe(true); // the staff app's own frame (teacherSurface.ts)
  });

  it('sends the old staff Medical claims address to My Pay, replacing it, Back going Home — no staff claims page is left (BR-MED-34; AC-MED-15)', () => {
    expect(routeLine('/teachers/:id/my-compensation/medical')).toBe('<Route path="/teachers/:id/my-compensation/medical" element={<Navigate to=".." relative="path" replace state={FIRST_ENTRY_STATE} />} />');
    expect(APP).not.toContain('TeacherMyMedicalClaimsPage');
  });

  it('sends the old Pay Breakdown address to My Pay, replacing it, Back going Home — the breakdown shows on My Pay itself', () => {
    expect(routeLine('/teachers/:id/my-compensation/breakdown')).toBe('<Route path="/teachers/:id/my-compensation/breakdown" element={<Navigate to=".." relative="path" replace state={FIRST_ENTRY_STATE} />} />');
    expect(APP).not.toContain('TeacherPayBreakdownPage');
  });

  it('opens Settings → Lunch break at /settings/lunch-break and sends the old Working day address there, replacing it', () => {
    expect(routeFor('/settings/lunch-break')).toContain('<WorkingDaySettingsPage />');
    expect(APP).toContain('path="/settings/working-day" element={<Navigate to="/settings/lunch-break" replace />} />');
  });
});
