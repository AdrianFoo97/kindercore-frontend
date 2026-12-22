import { describe, it, expect } from 'vitest';
import APP from '../../App.tsx?raw';

// The addresses this batch added or moved, as written in App.tsx: a joiner's onboarding page for HR (FB-109), My onboarding
// and My strengths in the staff app (FB-109, FB-116), and Settings → Lunch break with the old Working day address sent
// there (FB-126). Read from the source, as notificationRoutes.test.ts does, so a guard dropped from a route shows here.

/** The <Route …> element for a path, as written in App.tsx. */
function routeFor(path: string): string | null {
  const at = APP.indexOf(`path="${path}"`);
  if (at < 0) return null;
  return APP.slice(at, APP.indexOf('/>', APP.indexOf('</', at)) + 2);
}
/** The staff-app address pattern the page frame uses. */
const surface = () => new RegExp(APP.match(/const TEACHER_SURFACE = \/(.+)\/;/)![1].replace(/\\\//g, '/'));

describe('Routes added by onboarding by week, My strengths and the lunch break', () => {
  it('opens a joiner’s onboarding page (/hr/onboarding/:teacherId) only for whole-school HR — the same guards as HR’s list', () => {
    const person = routeFor('/hr/onboarding/:teacherId')!;
    expect(person).toContain('<RequireModule module={MODULES.HR}><RequireView view="HR_SEE_ALL_STAFF">');
    expect(person).toContain('<StaffOnboardingPersonPage />');
    expect(routeFor('/hr/onboarding')).toContain('<RequireModule module={MODULES.HR}><RequireView view="HR_SEE_ALL_STAFF">');
  });

  it('puts My onboarding and My strengths in the staff app, at /teachers/:id/…', () => {
    expect(routeFor('/teachers/:id/my-onboarding')).toContain('<TeacherMyOnboardingPage />');
    expect(routeFor('/teachers/:id/my-strengths')).toContain('<MyStrengthsPage />');
    for (const path of ['/teachers/t-1/my-onboarding', '/teachers/t-1/my-strengths']) expect(surface().test(path), path).toBe(true);
  });

  it('opens Settings → Lunch break at /settings/lunch-break and sends the old Working day address there, replacing it', () => {
    expect(routeFor('/settings/lunch-break')).toContain('<WorkingDaySettingsPage />');
    expect(APP).toContain('path="/settings/working-day" element={<Navigate to="/settings/lunch-break" replace />} />');
  });
});
