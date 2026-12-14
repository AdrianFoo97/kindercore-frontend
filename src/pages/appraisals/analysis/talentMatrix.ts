import type { CutOffs, MatrixAxis, MatrixForm, MatrixSettingView } from '../../../api/appraisalAnalysis.js';

// Talent matrix (appraisal-analysis.md Part B) — display helpers and the settings form check. Which box a person is in
// always comes from the server (ADR 0028); this only words the bands, filters people and checks what HR typed with
// the server's wording. Boxes run row by row from the top (high Performance), each row low → high Values.

export const BOX_NAME_MAX = 40;
export const ROW_WORDS = ['High', 'Middle', 'Low'] as const;
export const COL_WORDS = ['Low', 'Middle', 'High'] as const;
/** Each box's rank, in box order, for decisions about people (BR-AA-65): 1 is the best (high on both), 9 is low on both. */
export const BOX_NUMBERS = [
  6, 3, 1, // high Performance: low → high Values
  8, 4, 2, // middle
  9, 7, 5, // low
] as const;

const fmt = (n: number) => (Math.round(n * 10) / 10).toString();

/** Exact ranges for an axis, so "Middle" can't be read two ways: Low 0–59 · Middle 60–79 · High 80–100 (scores are whole numbers). */
export function bandRanges(c: CutOffs): { low: string; middle: string; high: string } {
  return {
    low: c.low > 0 ? `0–${fmt(c.low - 1)}` : 'none',
    middle: `${fmt(c.low)}–${fmt(c.high - 1)}`,
    high: c.high < 100 ? `${fmt(c.high)}–100` : '100',
  };
}

/** Ranges top to bottom for Performance rows (High first), and left to right for Values columns (Low first). */
export const rowRanges = (c: CutOffs) => { const r = bandRanges(c); return [r.high, r.middle, r.low]; };
export const colRanges = (c: CutOffs) => { const r = bandRanges(c); return [r.low, r.middle, r.high]; };

/** The filters on the matrix: a branch, a position, staff (none picked = everyone). They combine — all must match. */
export interface GridFilter { branchId: string | null; position: string | null; staffIds: string[] }

/** The people (placed or not) who match the filters. */
export function filterPoints<T extends { teacherId: string; branchIds: string[]; position: string | null }>(points: T[], f: GridFilter): T[] {
  return points.filter(p => (!f.branchId || p.branchIds.includes(f.branchId)) && (!f.position || p.position === f.position)
    && (!f.staffIds.length || f.staffIds.includes(p.teacherId)));
}

/** The positions among them, for the filter. */
export const positionsIn = (points: { position: string | null }[]): string[] =>
  [...new Set(points.map(p => p.position).filter((p): p is string => !!p))].sort((a, b) => a.localeCompare(b));

const MONTH_PARAM = /^(\d{4})-(0[1-9]|1[0-2])$/;
/** Short month names; index = month 0–11 (as appraisals store it). */
export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** A period from the address: 'year', a 'YYYY-MM' month, or (anything else) 'latest'. */
export const periodFrom = (v: string | null): string => (v === 'year' || (v != null && MONTH_PARAM.test(v)) ? v : 'latest');
export const isMonthPeriod = (p: string) => MONTH_PARAM.test(p);
/** '2026-11' → 'Nov 2026'. */
export function monthLabel(p: string): string {
  const m = MONTH_PARAM.exec(p);
  return m ? `${MONTHS[Number(m[2]) - 1]} ${m[1]}` : p;
}

/** "on this form" / "on any of these forms" + "in the last 12 months" / "in Nov 2026" — the not-appraised wording (BR-AA-56). */
export function notAppraisedPhrase(formCount: number, period: string): string {
  return `${formCount > 1 ? 'on any of these forms' : 'on this form'} ${isMonthPeriod(period) ? `in ${monthLabel(period)}` : 'in the last 12 months'}`;
}


/**
 * The filter pills that have few choices (BR-AA-61; UI-CONVENTIONS §6): never hidden. One choice stays usable — it can
 * still be picked; no choice at all (or not loaded yet) is disabled. Either way the reason shows on the line under the
 * toolbar, and is the tooltip of a disabled pill.
 */
export type FilterPill = 'forms' | 'branch' | 'position' | 'staff';
export interface FilterAvailability {
  disabled: Record<FilterPill, boolean>;
  /** Why a pill has 0–1 choices (null = plenty, or not known yet). */
  reason: Record<FilterPill, string | null>;
  /** The reasons in pill order, each said once — the line under the toolbar. */
  line: string[];
}

/**
 * `ready` = the matrix is in (until then its pills are disabled with no reason, so a wrong "No one…" never flashes);
 * `branchesReady` the same for branches. Staff's sentence also covers Position when both have 0–1 choices.
 */
export function filterAvailability(o: {
  ready: boolean; branchesReady: boolean; formCount: number; tickedForms: number; branchCount: number;
  positions: string[]; people: { name: string; position: string | null }[];
}): FilterAvailability {
  const branchOff = !o.branchesReady || o.branchCount === 0;
  // No form ticked: the grid is empty, so the who-filters have nothing to pick — the line under the grid says why.
  if (!o.ready || o.tickedForms === 0) {
    return { disabled: { forms: !o.ready, branch: o.ready || branchOff, position: true, staff: true }, reason: { forms: null, branch: null, position: null, staff: null }, line: [] };
  }
  const onWhich = o.tickedForms > 1 ? 'these forms' : 'this form';
  const forms = o.formCount < 2 ? 'Only one form is set up for the matrix.' : null;
  const branch = o.branchesReady && o.branchCount < 2 ? branchReason(o.branchCount) : null;
  const staff = o.people.length === 0 ? `No one is on ${onWhich} yet.` : o.people.length === 1 ? `Only ${o.people[0].name} is on ${onWhich}.` : null;
  const samePosition = o.positions.length === 1 && o.people.every(p => p.position === o.positions[0]);
  const position = o.positions.length === 0 ? `No one on ${onWhich} has a position.`
    : samePosition ? `Everyone’s position is ${o.positions[0]}.` : null;
  return {
    disabled: { forms: o.formCount === 0, branch: branchOff, position: o.positions.length === 0, staff: o.people.length === 0 },
    reason: { forms, branch, staff, position: position && staff ? staff : position },
    line: [forms, branch, staff ?? position].filter((x): x is string => !!x),
  };
}
const branchReason = (n: number) => (n === 0 ? 'No branches are set up.' : 'The school has one branch.');

/**
 * Each weight's share of their total, as whole percentages that add up to 100 (largest remainder) — how much each
 * section counts toward its axis. null when they all weigh 0 (the axis can't be scored).
 */
export function sharesOf(weights: number[]): number[] | null {
  const sum = weights.reduce((a, b) => a + b, 0);
  if (!(sum > 0)) return null;
  const raw = weights.map(w => (w / sum) * 100);
  const out = raw.map(Math.floor);
  const order = raw.map((r, i) => ({ i, rest: r - Math.floor(r) })).sort((a, b) => b.rest - a.rest);
  const left = 100 - out.reduce((a, b) => a + b, 0);
  for (let k = 0; k < left; k++) out[order[k % order.length].i] += 1;
  return out;
}

/** What's wrong with one axis's typed cut-offs, or null — the server's wording. `blank` = nothing typed yet (a hint, not an error). */
export function cutOffProblem(label: string, middle: string, high: string): { text: string; blank: boolean } | null {
  if (!middle.trim() || !high.trim()) return { text: `${label}: enter both cut-offs.`, blank: true };
  if (!PLAIN.test(middle.trim()) || !PLAIN.test(high.trim())) return { text: `${label}: enter cut-offs from 0 to 100.`, blank: false };
  const m = Number(middle), h = Number(high);
  if (!Number.isFinite(m) || !Number.isFinite(h) || m < 0 || h > 100 || m > 100 || h < 0) return { text: `${label}: enter cut-offs from 0 to 100.`, blank: false };
  if (!Number.isInteger(m) || !Number.isInteger(h)) return { text: `${label}: use whole numbers.`, blank: false };
  if (m >= h) return { text: `${label}: Middle must start below High.`, blank: false };
  return null;
}

const PLAIN = /^\d{1,3}(\.\d+)?$/;


export interface MatrixDraft { pMiddle: string; pHigh: string; vMiddle: string; vHigh: string; boxes: string[] }

/** The first problem in page order (cut-offs, then box names), or null when Save may go ahead. */
export function matrixDraftProblem(d: MatrixDraft): { text: string; blank: boolean } | null {
  const p = cutOffProblem('Performance', d.pMiddle, d.pHigh) ?? cutOffProblem('Values', d.vMiddle, d.vHigh);
  if (p) return p;
  const blanks = d.boxes.filter(b => !b.trim()).length;
  if (blanks) return { text: `Name all nine boxes (${blanks} still blank).`, blank: true };
  const long = d.boxes.find(b => b.trim().length > BOX_NAME_MAX);
  if (long) return { text: `Box names are ${BOX_NAME_MAX} characters at most (one has ${long.trim().length}).`, blank: false };
  return null;
}

// ── Settings → Talent matrix (two pages, ADR 0030): the cut-offs and box names, and each form's tags ──

export type SectionTags = Record<string, Record<string, MatrixAxis>>;

/** The main page's draft: cut-offs and box names only (each form's tags are saved on that form's own page). */
export const gridDraftOf = (v: MatrixSettingView): MatrixDraft => ({
  pMiddle: String(v.setting.performance.low), pHigh: String(v.setting.performance.high),
  vMiddle: String(v.setting.values.low), vHigh: String(v.setting.values.high),
  boxes: [...v.setting.boxes],
});

/** What the main page's Save sends. */
export const gridPayloadOf = (d: MatrixDraft) => ({
  performance: { low: Number(d.pMiddle), high: Number(d.pHigh) },
  values: { low: Number(d.vMiddle), high: Number(d.vHigh) },
  boxes: d.boxes.map(b => b.trim()),
});

/** A section's tag — read as the object's own entry only (a section HR named "constructor" is just a name). */
export const tagIn = (tags: Record<string, MatrixAxis> | undefined, name: string): MatrixAxis | undefined =>
  (tags && Object.prototype.hasOwnProperty.call(tags, name) ? tags[name] : undefined);

/** A form's tags as its page shows them: the saved ones, with what this person picked on top (only for sections it still has). */
export const tagsWithEdits = (f: MatrixForm, saved: Record<string, MatrixAxis>, edits: Record<string, MatrixAxis>): Record<string, MatrixAxis> =>
  ({ ...saved, ...Object.fromEntries(f.sections.filter(n => tagIn(edits, n) !== undefined).map(n => [n, tagIn(edits, n)!])) });

/** Did this person really change a tag? Picking what's already shown (Not counted, when nothing is saved) isn't a change. */
export const tagsChanged = (f: MatrixForm, saved: Record<string, MatrixAxis>, edits: Record<string, MatrixAxis>): boolean =>
  f.sections.some(n => tagIn(edits, n) !== undefined && tagIn(edits, n) !== (tagIn(saved, n) ?? 'NOT_COUNTED'));

/** What a form page's Save sends: every section name of the form, each tagged — Not counted too, so only a name with no entry is "new". */
export const formTagsPayloadOf = (f: MatrixForm, tags: Record<string, MatrixAxis>): Record<string, MatrixAxis> =>
  Object.fromEntries(f.sections.map(n => [n, tagIn(tags, n) ?? 'NOT_COUNTED']));

/** "New" only means something once any form's tags have been saved (BR-AA-15) — saving the box names doesn't count. */
export const anyTagsSaved = (v: MatrixSettingView) => Object.keys(v.setting.formChanges ?? {}).length > 0;

/** A form's state: its new names (no entry yet, once any form's tags have been saved) and which axes it has. */
export function formState(f: MatrixForm, tags: Record<string, MatrixAxis> | undefined, anySaved: boolean) {
  const tagOf = (n: string) => tagIn(tags, n);
  const newNames = anySaved ? f.sections.filter(n => tagOf(n) === undefined) : [];
  const axes = f.sections.map(tagOf);
  const hasP = axes.includes('PERFORMANCE'), hasV = axes.includes('VALUES');
  return { newNames, allNew: newNames.length > 0 && newNames.length === f.sections.length, hasP, hasV, oneAxis: hasP !== hasV };
}

/** Live forms that need HR: a new form or section, or only one axis tagged (its staff can't be placed). */
export const needingTags = (forms: MatrixForm[], sections: SectionTags, anySaved: boolean) =>
  forms.filter(f => f.status !== 'RETIRED').filter(f => { const st = formState(f, sections[f.familyId], anySaved); return st.newNames.length > 0 || st.oneAxis; });

/**
 * How an axis adds up on today's form (BR-AA-62): its tagged sections in the NEWEST version, each with its share of
 * their weights — the way a current appraisal is scored. Names only in older versions never mix in (an appraisal is
 * scored on its own version's sections). null with fewer than two such sections; shares null when they all weigh 0.
 */
export function axisShares(f: MatrixForm, tags: Record<string, MatrixAxis>, axis: MatrixAxis): { names: string[]; shares: number[] | null } | null {
  const names = f.sections.filter(n => !f.olderOnly.includes(n) && tagIn(tags, n) === axis);
  if (names.length < 2) return null;
  return { names, shares: sharesOf(names.map(n => weightOf(f, n) ?? 0)) };
}

/** A section's weight — read as the form's own entry only (a section HR named "constructor" is just a name). */
export const weightOf = (f: MatrixForm, name: string): number | undefined => (Object.prototype.hasOwnProperty.call(f.weights, name) ? f.weights[name] : undefined);
