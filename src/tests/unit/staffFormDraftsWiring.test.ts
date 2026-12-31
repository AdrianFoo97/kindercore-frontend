import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'fs';
import path from 'path';

// Half-written staff forms (ADR 0091; staff-form-drafts.md BR-DRAFT-1): every staff app form keeps what was typed in one
// shared in-memory store (utils/formDrafts.ts) through one hook (hooks/useKeptDraft.ts), until the page reloads. This
// reads the source: each form named in the ADR goes through the store, and any staff page or pop-up that has the
// browser warn before a reload (useWarnOnUnload) also keeps its draft — so a new staff form can't warn without keeping.
// How each form keeps and restores is checked on screen (staffReportForms, personalTasksPage, requestForm).

const SRC = path.resolve(__dirname, '../..');
const read = (rel: string) => readFileSync(path.join(SRC, rel), 'utf8');
const KEEPS = /\buseKeptDraft\(/;

/** The staff app's forms, from ADR 0091's table. Nominate keeps through requestForm.ts, which is on the store. */
const STAFF_FORMS = [
  'pages/TeacherReportIncidentPage.tsx',
  'pages/facilities/TeacherReportFacilityPage.tsx',
  'pages/purchases/TeacherRequestItemPage.tsx',
  'pages/rewards/UseRewardSheet.tsx',
  'pages/timetable/PersonalTaskSheet.tsx',
  'pages/operations/SopProposePage.tsx',
  'pages/staffNotices/NoticeFormPage.tsx',
  'pages/TeacherReportBugPage.tsx',
  'pages/featureRequests/TeacherRequestFeaturePage.tsx',
];
const NOMINATE_STORE = 'pages/rewards/requestForm.ts';
const NOMINATE_PAGES = ['pages/rewards/RequestPointsPage.tsx', 'pages/rewards/NominationDetailsPage.tsx'];
/** The admin desktop's forms have their own rules (staff-form-drafts.md, out of scope). */
const ADMIN_FORMS = ['pages/settings/TalentMatrixFormPage.tsx', 'pages/settings/TalentMatrixPage.tsx'];

const sourceFiles = (dir: string): string[] => readdirSync(path.join(SRC, dir)).flatMap(name => {
  const rel = `${dir}/${name}`;
  if (statSync(path.join(SRC, rel)).isDirectory()) return sourceFiles(rel);
  return /\.tsx?$/.test(name) ? [rel] : [];
});
const importsStore = (src: string) => /from '(\.\.\/)+utils\/formDrafts(\.js)?'/.test(src);
const usesNominateDraft = (src: string) => /\b(loadDraft|saveDraft)\(/.test(src) && /from '\.\/requestForm(\.js)?'/.test(src);

describe('Half-written staff forms — every staff form keeps its draft the one way (ADR 0091, BR-DRAFT-1)', () => {
  it('keeps what was typed through the one shared store on every staff app form — Report an incident, a facility issue, Request an item, Use a reward, Personal task, Suggest a guide, a staff notice, Report a bug, Request a feature, and both steps of Nominate', () => {
    const missing = STAFF_FORMS.filter(f => !KEEPS.test(read(f)));
    expect(missing, 'forms that don’t call useKeptDraft').toEqual([]);
    expect(importsStore(read(NOMINATE_STORE)), 'Nominate’s draft (requestForm.ts) reads and writes through utils/formDrafts').toBe(true);
    for (const page of NOMINATE_PAGES) {
      const src = read(page);
      expect(KEEPS.test(src) || usesNominateDraft(src), `${page} keeps its step`).toBe(true);
    }
  });

  it('never lets a staff page or pop-up warn before a reload without keeping its draft — so a new staff form can’t be added that loses what was typed on Back', () => {
    const warns = [...sourceFiles('pages'), ...sourceFiles('components')]
      .filter(f => !ADMIN_FORMS.includes(f))
      .filter(f => /\buseWarnOnUnload\(/.test(read(f)));
    expect(warns.length, 'the scan finds the staff forms that warn').toBeGreaterThanOrEqual(4);
    const losing = warns.filter(f => {
      const src = read(f);
      return !KEEPS.test(src) && !(NOMINATE_PAGES.includes(f) && usesNominateDraft(src));
    });
    expect(losing, 'warns on reload but doesn’t keep its draft').toEqual([]);
  });
});
