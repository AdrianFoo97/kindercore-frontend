import fs from 'fs';
import path from 'path';
import { describe, it, expect } from 'vitest';
import { SETTINGS_GROUPS, visibleGroups } from '../../pages/settings/settingsNav.js';

// AC-AA-23 / BR-AA-22, 37: staff never see the Talent matrix — no screen, box name or group anywhere in the staff app.
// Read from the code itself: every page the staff app opens (/teachers/:id/… without an HR gate), its tab bar and top bar,
// and everything they import, all the way down, never reach the Talent matrix's screens, helpers or server calls.

const SRC = path.resolve(__dirname, '../..');
const APP = fs.readFileSync(path.join(SRC, 'App.tsx'), 'utf8');
const MATRIX_FILES = [
  'api/appraisalAnalysis.ts',
  'pages/appraisals/analysis/AppraisalAnalysisPage.tsx',
  'pages/appraisals/analysis/TalentMatrixView.tsx',
  'pages/appraisals/analysis/talentMatrix.ts',
  'pages/appraisals/analysis/analysisUi.tsx',
  'pages/settings/TalentMatrixPage.tsx',
  'pages/settings/TalentMatrixFormPage.tsx',
  'pages/settings/talentMatrixUi.tsx',
];
const WRAPPERS = new Set(['ErrorBoundary', 'RequireView', 'RequireModule', 'Navigate', 'Route']);

/** Staff-app routes: /teachers/:id/… with no HR-module gate (those are the office's pages about a staff member). */
const staffRoutes = [...APP.matchAll(/<Route path="(\/teachers\/:id\/[^"]*)" element=\{(.*)\} \/>/g)]
  .filter(([, , element]) => !element.includes('RequireModule'))
  .map(([, route, element]) => ({ route, components: [...element.matchAll(/<([A-Z]\w*)/g)].map(m => m[1]).filter(c => !WRAPPERS.has(c)) }));

/** Where App.tsx imports a component from. */
function importOf(name: string): string {
  const m = APP.match(new RegExp(`import ${name}(?:,[^;]*)? from '(\\./[^']+)'`))
    ?? APP.match(new RegExp(`import (?:\\w+, )?\\{[^}]*\\b${name}\\b[^}]*\\} from '(\\./[^']+)'`));
  if (!m) throw new Error(`No import for ${name} in App.tsx`);
  return m[1];
}

/** A relative import → the file on disk. */
function resolve(fromFile: string, spec: string): string | null {
  const base = path.resolve(path.dirname(fromFile), spec.replace(/\.js$/, ''));
  for (const c of [`${base}.ts`, `${base}.tsx`, path.join(base, 'index.ts'), path.join(base, 'index.tsx')]) if (fs.existsSync(c)) return c;
  return null;
}

/** Every source file reachable from these, through relative imports (static and dynamic). */
function reachable(starts: string[]): Set<string> {
  const seen = new Set<string>();
  const queue = [...starts];
  while (queue.length) {
    const file = queue.pop()!;
    if (seen.has(file)) continue;
    seen.add(file);
    const text = fs.readFileSync(file, 'utf8');
    for (const m of text.matchAll(/(?:from\s+|import\s*\(\s*|import\s+)'(\.{1,2}\/[^']+)'/g)) {
      const next = resolve(file, m[1]);
      if (next) queue.push(next);
    }
  }
  return seen;
}

const rel = (f: string) => path.relative(SRC, f).split(path.sep).join('/');

describe('Talent matrix — never in the staff app (AC-AA-23)', () => {
  it('no staff-app page, its tab bar or top bar reaches the Talent matrix screens, helpers or server calls', () => {
    const starts = [...new Set([...staffRoutes.flatMap(r => r.components), 'TeacherMobileNav', 'TeacherTopBar'])]
      .map(c => resolve(path.join(SRC, 'App.tsx'), importOf(c))!);
    const files = [...reachable(starts)].map(rel);
    // The walk really covers the staff app (so an empty walk can't pass by accident).
    expect(staffRoutes.length).toBeGreaterThan(20);
    expect(files).toEqual(expect.arrayContaining(['pages/TeacherHomePage.tsx', 'components/common/TeacherMobileNav.tsx', 'pages/TeacherMyAppraisalPage.tsx']));
    expect(files.filter(f => MATRIX_FILES.includes(f))).toEqual([]);
  });

  it('has no staff-app address for the Talent matrix or the appraisal analysis', () => {
    expect(staffRoutes.map(r => r.route).filter(r => /talent|analysis|matrix/i.test(r))).toEqual([]);
  });

  it('shows Settings → Talent matrix only to whole-school HR (HR with “See every staff member”) — never a team lead or other staff (AC-AA-1)', () => {
    const viewer = (modules: string[], views: string[] = []) => ({ isAdmin: false, hasAnyModule: modules.length > 0, hasModule: (m: string) => modules.includes(m), hasView: (v: string) => views.includes(v) });
    const keys = (v: ReturnType<typeof viewer>) => visibleGroups(false, SETTINGS_GROUPS, v).flatMap(g => g.items.map(i => i.key));
    expect(keys(viewer(['HR'], ['HR_SEE_ALL_STAFF']))).toContain('talent-matrix');
    expect(keys(viewer(['HR']))).not.toContain('talent-matrix');
    expect(keys(viewer(['OPERATION']))).not.toContain('talent-matrix');
    expect(keys(viewer([]))).not.toContain('talent-matrix');
  });
});
