import { describe, it, expect, beforeEach } from 'vitest';
import APP from '../../App.tsx?raw';
import { forgetBeforePlanner, plannerBackPath, rememberBeforePlanner } from '../../pages/planner/home/plannerBack.js';
import { MODULE_HOME } from '../../utils/landingPath.js';
import { FULL_SCREEN } from '../../utils/themeColour.js';

// The Planner's ← goes back where the person came from (UI-CONVENTIONS: Back = where you came from), and who may open the
// Planner at all (operations-planner.md BR-PLAN-58; ADR 0034). The app shell notes the last page outside the Planner; ←
// returns there, else to the start page. Only an in-app address is kept, and it's forgotten when nobody is signed in.

/** The <Route …> element for a path, as written in App.tsx. */
function routeFor(path: string): string | null {
  const at = APP.indexOf(`path="${path}"`);
  if (at < 0) return null;
  return APP.slice(at, APP.indexOf('/>', APP.indexOf('</', at)) + 2);
}

beforeEach(() => sessionStorage.clear());

describe('Planner home — where ← goes', () => {
  it('goes back to the last page they were on before the Planner — the phone’s Manager view, say — with its options', () => {
    rememberBeforePlanner('/teachers/t-1?view=manager');
    expect(plannerBackPath('/operations/sops')).toBe('/teachers/t-1?view=manager');
    rememberBeforePlanner('/settings/timetable/classes');
    expect(plannerBackPath('/operations/sops')).toBe('/settings/timetable/classes');
  });

  it('falls back to their start page when nothing was noted — or to nothing when there’s no start page either', () => {
    expect(plannerBackPath('/operations/sops')).toBe('/operations/sops');
    expect(plannerBackPath(null)).toBeNull();
    expect(plannerBackPath(undefined)).toBeNull();
  });

  it('never keeps or follows an address outside the app, or the sign-in page', () => {
    rememberBeforePlanner('/hr/staff');
    for (const bad of ['https://evil.example', '//evil.example', '/\\evil.example', '/login?next=/x', 'javascript:alert(1)']) {
      rememberBeforePlanner(bad);
      expect(plannerBackPath('/home'), bad).toBe('/hr/staff'); // the last good one stays
    }
    sessionStorage.setItem('kc-before-planner', '//evil.example'); // even if it got in some other way
    expect(plannerBackPath('/home')).toBe('/home');
  });

  it('forgets the page when nobody is signed in, so the next person never inherits it', () => {
    rememberBeforePlanner('/hr/staff/t-9');
    forgetBeforePlanner();
    expect(plannerBackPath('/home')).toBe('/home');
  });

  it('is noted by the app shell on every page but the Planner itself, and forgotten when signed out', () => {
    const shell = APP.slice(APP.indexOf('function ProtectedLayout'), APP.indexOf('function ProtectedLayout') + 2500);
    expect(shell).toMatch(/if \(!signedIn\) forgetBeforePlanner\(\);\s*else if \(!FULL_SCREEN\.test\(pathname\)\) rememberBeforePlanner\(pathname \+ search\);/);
    // The full-screen pages' one list lives beside the browser bar's colour rule, which App.tsx uses too.
    expect(APP).toMatch(/import \{[^}]*\bFULL_SCREEN\b[^}]*\} from '\.\/utils\/themeColour\.js';/);
    const fullScreen = FULL_SCREEN;
    expect(['/tools/operations-planner', '/tools/operations-planner/edit'].every(p => fullScreen.test(p))).toBe(true);
    expect(fullScreen.exec('/teachers/t-1')).toBeNull();
  });
});

describe('Planner — who may open it (BR-PLAN-58)', () => {
  it('guards the Planner home and the editor with the Operation module and “Plan the timetable” — never Tools — so anyone else gets the No access page (AC-PLAN-56, 61)', () => {
    for (const path of ['/tools/operations-planner', '/tools/operations-planner/edit']) {
      const route = routeFor(path)!;
      expect(route, path).toContain('<RequireModule module={MODULES.OPERATION}><RequireView view="OPERATION_TIMETABLE_PLAN">');
      expect(route, path).not.toContain('MODULES.TOOLS');
    }
  });

  it('no longer lands someone whose only module is Tools on the Planner after signing in — they land on Tools’ own page (AC-PLAN-61)', () => {
    expect(MODULE_HOME.TOOLS).toBe('/tools/bug-reports');
    expect(Object.values(MODULE_HOME)).not.toContain('/tools/operations-planner');
  });
});
