import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faArrowDown, faArrowUp, faCheck, faChevronRight, faCircleInfo, faTableCells } from '@fortawesome/free-solid-svg-icons';
import { fetchTalentMatrix, talentMatrixKey, type MatrixPoint, type NotPlaced, type NotPlacedReason, type TalentMatrixData } from '../../../api/appraisalAnalysis.js';
import LoadingSpinner from '../../../components/common/LoadingSpinner.js';
import { ADMIN as p } from '../runTheme.js';
import { AnalysisToolbar, BoxNumber, FORMS_NONE, Card, Problem, axisTitle, linkBtn, validStaffIds, type AnalysisFilters, type PickablePerson } from './analysisUi.js';
import { useDelayedFlag } from '../../../hooks/useDelayedFlag.js';
import { MAIN_PATH, TAGS_ID, formPath } from '../../settings/talentMatrixUi.js';
import { BOX_NUMBERS, COL_WORDS, MONTHS, ROW_WORDS, colRanges, filterAvailability, filterPoints, isMonthPeriod, monthLabel, notAppraisedPhrase, positionsIn, rowRanges } from './talentMatrix.js';

// Analysis → Talent matrix (appraisal-analysis.md Part B, BR-AA-31..60; ADR 0029): the staff you may see on the ticked
// appraisal forms — never yourself — on a 3 × 3 grid, Performance up and Values across, in boxes HR named in Settings →
// Talent matrix. One place per person per ticked form (never mixed), for the latest appraisal, the 12-month average or
// one month. The box always comes from the server; this draws it. Branch, position and staff filters combine; picking a
// box narrows the list below (all kept in the address). People on those forms who can't be placed are
// counted with a reason, following the filters — and named, when you picked them in the staff filter.

const NAMES_SHOWN = 3;
const PICKED = '#4338ca';
type SortKey = 'name' | 'performance' | 'values';

export default function TalentMatrixView({ f, branches, branchesReady, isMobile }: {
  f: AnalysisFilters; branches: { id: string; name: string }[];
  /** Settings (where branches come from) are in — until then the Branch pill can't say why it's off. */
  branchesReady: boolean; isMobile: boolean;
}) {
  const qc = useQueryClient();
  // Another period or set of forms keeps the last one's lists while it loads, so the filters don't drop out.
  const q = useQuery({ queryKey: talentMatrixKey(f.forms, f.period), queryFn: () => fetchTalentMatrix(f.forms, f.period), placeholderData: keepPreviousData });
  const loading = q.isPending || q.isPlaceholderData;
  const showSpinner = useDelayedFlag(loading);
  const people = useMemo(() => peopleOf(q.data), [q.data]);
  const positions = positionsIn([...(q.data?.points ?? []), ...(q.data?.notPlaced ?? [])]);
  // Pills with 0–1 choices stay, disabled with a reason (BR-AA-61) — and a disabled filter is off, whatever the address says.
  const off = filterAvailability({
    ready: !!q.data?.configured, branchesReady, formCount: q.data?.formList.length ?? 0, tickedForms: q.data?.forms.length ?? 0,
    branchCount: branches.length, positions, people,
  });
  const staffIds = off.disabled.staff ? [] : validStaffIds(f.staffIds, people);
  // A filter with nothing to pick is off, and so is a pick the list doesn't have (a deleted branch, an old link).
  const knownBranch = !branchesReady || branches.some(b => b.id === f.branchId);
  const knownPosition = !q.data || positions.includes(f.position ?? '');
  const live = {
    ...f,
    branchId: off.disabled.branch || !knownBranch ? null : f.branchId,
    position: off.disabled.position || !knownPosition ? null : f.position,
  };
  // The server says what it showed — unknown forms dropped (none left → the first), an unlisted month → Latest
  // appraisal (BR-AA-53, 58); the address follows it, with replace. The answer is cached under its own key first, so
  // following it never loads the matrix a second time.
  const shown = q.data && !q.isPlaceholderData && q.data.configured ? q.data : null;
  const askedForms = f.formsParam;
  useEffect(() => {
    if (!shown) return;
    const patch: Record<string, string | null> = {};
    const wantForms = shown.forms.join(',') || FORMS_NONE;
    if (wantForms !== askedForms) patch.forms = wantForms;
    // Compared with the address as written, so a value the page couldn't use (e.g. 2026-13) is put right too.
    const wantPeriod = shown.period === 'latest' ? null : shown.period;
    if (wantPeriod !== f.periodParam) patch.period = wantPeriod;
    if (!Object.keys(patch).length) return;
    qc.setQueryData(talentMatrixKey(shown.forms, shown.period), shown);
    f.set(patch);
  }, [shown, askedForms, f, qc]);
  const toolbar = (
    <AnalysisToolbar f={live} branches={branches} positions={positions} people={people} staffIds={staffIds} isMobile={isMobile}
      formList={q.data?.formList ?? []} forms={f.forms ?? q.data?.forms ?? []} months={q.data?.months ?? []} off={off} />
  );
  // Setup is reached from Settings → Talent matrix only — no link to it in the header (the user, 2026-12-06).
  const title = <h1 style={{ margin: 0, fontSize: isMobile ? 20 : 24, fontWeight: 700, color: p.text }}>Talent matrix</h1>;

  if (q.isError) return <>{title}{toolbar}<Problem text="Couldn’t load the Talent matrix." onRetry={() => void q.refetch()} /></>;
  if (loading) return <>{title}{toolbar}<Card><div style={{ height: 360, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{showSpinner && <LoadingSpinner inline />}</div></Card></>;
  if (!q.data.configured) return <>{title}<NotSetUp data={q.data} /></>;
  return <>{title}{toolbar}<Matrix data={q.data} f={live} staffIds={staffIds} isMobile={isMobile} /></>;
}

/** Everyone the staff filter can pick — placed (once, however many places) and not — A–Z. */
function peopleOf(data: TalentMatrixData | undefined): PickablePerson[] {
  if (!data) return [];
  const placed = new Map(data.points.map(pt => [pt.teacherId, { id: pt.teacherId, name: pt.name, position: pt.position, notPlaced: false }]));
  return [...placed.values(), ...data.notPlaced.map(n => ({ id: n.teacherId, name: n.name, position: n.position, notPlaced: true }))]
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** "Aisyah, Ben (2), Chen and 3 more" — a person with two places in one box is written once; counts are places. */
function boxNames(places: MatrixPoint[]): string {
  const byPerson = new Map<string, { name: string; n: number }>();
  for (const pt of [...places].sort((a, b) => a.name.localeCompare(b.name))) {
    const o = byPerson.get(pt.teacherId);
    if (o) o.n += 1; else byPerson.set(pt.teacherId, { name: pt.name, n: 1 });
  }
  const shown = [...byPerson.values()].slice(0, NAMES_SHOWN);
  const more = places.length - shown.reduce((a, o) => a + o.n, 0);
  return shown.map(o => (o.n > 1 ? `${o.name} (${o.n})` : o.name)).join(', ') + (more > 0 ? ` and ${more} more` : '');
}

function NotSetUp({ data }: { data: TalentMatrixData }) {
  // The box names and the forms' tags are set up apart (ADR 0030): say which is still missing.
  const [text, action] = !data.canEditSettings ? ['Ask HR to set it up.', null]
    : data.notSetUp === 'NO_NAMES_OR_FORM' ? ['Name the nine boxes and tag the Performance and Values sections of your appraisal forms.', 'Set up Talent matrix']
    : data.notSetUp === 'NO_NAMES' ? ['Name the nine boxes.', 'Name boxes']
      : ['No live appraisal form has both a Performance and a Values section tagged (a draft form counts once it’s live).', 'Tag sections'];
  return (
    <Card pad={32}>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', gap: 8 }}>
        <FontAwesomeIcon icon={faTableCells} style={{ fontSize: 24, color: '#94a3b8' }} />
        <p style={{ margin: 0, fontSize: 15, fontWeight: 600, color: p.text }}>The Talent matrix isn’t set up yet.</p>
        <p style={{ margin: 0, fontSize: 13, color: p.muted }}>{text}</p>
        {action && (
          <Link to={data.notSetUp === 'NO_FORM_BOTH_AXES' ? `${MAIN_PATH}#${TAGS_ID}` : MAIN_PATH} style={{ marginTop: 8, display: 'inline-flex', alignItems: 'center', height: 36, padding: '0 16px', borderRadius: 8, background: p.accent, color: '#fff', fontSize: 13, fontWeight: 700, textDecoration: 'none' }}>{action}</Link>
        )}
      </div>
    </Card>
  );
}

function Matrix({ data, f, staffIds, isMobile }: { data: TalentMatrixData; f: AnalysisFilters; staffIds: string[]; isMobile: boolean }) {
  const navigate = useNavigate();
  const { setting } = data;
  const grid = { branchId: f.branchId, position: f.position, staffIds };
  const points = filterPoints(data.points, grid);
  const notPlaced = filterPoints(data.notPlaced, grid);
  const staffPicked = grid.staffIds.length > 0;
  const filtered = !!f.branchId || !!f.position || staffPicked;
  const multiForm = data.forms.length > 1;
  const formName = new Map(data.formList.map(o => [o.familyId, o.retired ? `${o.name} (retired)` : o.name]));
  const monthMode = isMonthPeriod(data.period);
  const phrase = notAppraisedPhrase(data.forms.length, data.period);
  const clear = <button type="button" onClick={() => f.set({ branch: null, position: null, staff: null })} style={{ ...linkBtn, display: 'block', padding: 0, marginTop: 8, minHeight: isMobile ? 44 : 28 }}>Clear filters</button>;

  // No form ticked: the grid stays, just empty — nobody is on it (BR-AA-57).
  const noForms = !data.forms.length;
  if (!noForms && !data.points.length && !data.notPlaced.length) {
    return <Card><p style={{ margin: 0, fontSize: 15, fontWeight: 600, color: p.text }}>There’s no one to show yet.</p></Card>;
  }
  if (!noForms && !points.length && !notPlaced.length) {
    return <Card><p style={{ margin: 0, fontSize: 15, fontWeight: 600, color: p.text }}>No staff match these filters.</p>{clear}</Card>;
  }

  const rows = rowRanges(setting.performance);
  const cols = colRanges(setting.values);
  // A picked box can't be shown (or cleared) on an empty grid — it waits in the address until a form is ticked.
  const pickedBoxes = !noForms && f.box != null ? [f.box] : null;
  const inBox = (i: number) => points.filter(pt => pt.box === i);
  const pickBox = (i: number) => f.set({ box: f.box === i ? null : String(i) });
  // Someone on two ticked forms has two places (BR-AA-59) — said once, above the reasons.
  const placesOf = new Map<string, number>();
  for (const pt of points) placesOf.set(pt.teacherId, (placesOf.get(pt.teacherId) ?? 0) + 1);
  const repeated = [...placesOf.values()].filter(n => n > 1);
  const lead = repeated.length
    ? `${repeated.length} staff ${repeated.length === 1 ? 'is' : 'are'} placed ${repeated.every(n => n === 2) ? 'twice' : 'more than once'}, once per form.`
    : null;
  // You can't pick yourself, so "You aren't included" would only distract while the staff filter is on.
  // "Check section tags": straight to the form when only one is ticked, else to the forms list.
  const tagsLink = data.forms.length === 1 ? formPath(data.forms[0]) : `${MAIN_PATH}#${TAGS_ID}`;
  const lineProps = { people: notPlaced, named: staffPicked, phrase, tagsLink, canEdit: data.canEditSettings, selfExcluded: data.selfExcluded && !staffPicked };

  if (!noForms && !points.length) {
    const label = monthLabel(data.period);
    const allUnappraised = notPlaced.length > 0 && notPlaced.every(o => o.reason === 'NOT_APPRAISED');
    const none = staffPicked
      ? (notPlaced.length === 1 ? `${notPlaced[0].name} isn’t on the matrix.` : `None of these ${notPlaced.length} staff are on the matrix.`)
      : !monthMode ? 'No one is placed yet.'
        : allUnappraised ? `No one was appraised ${multiForm ? 'on these forms' : 'on this form'} in ${label}.` : `No one is placed for ${label}.`;
    // "No one was appraised … in Nov 2026" already says it all — the count line would repeat it (the self note stays).
    const line = !staffPicked && monthMode && allUnappraised ? <NotPlacedLine {...lineProps} people={[]} /> : <NotPlacedLine {...lineProps} titled={staffPicked} />;
    return <Card><p style={{ margin: 0, fontSize: 15, fontWeight: 600, color: p.text }}>{none}</p>{line}{filtered && clear}</Card>;
  }
  const notPlacedLine = noForms
    ? (
      <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start', marginTop: 12, fontSize: 13, color: '#475569' }}>
        <FontAwesomeIcon icon={faCircleInfo} style={{ color: p.muted, marginTop: 3 }} />
        <span>No form is ticked. Tick one or more forms to see staff on the matrix.</span>
      </div>
    )
    : <NotPlacedLine {...lineProps} lead={lead} />;

  const counted = (n: number) => `${n} ${multiForm ? (n === 1 ? 'place' : 'places') : (n === 1 ? 'person' : 'people')}`;
  const listTitle = f.box != null
    ? { box: f.box, name: setting.boxes[f.box], count: counted(inBox(f.box).length), sub: `${ROW_WORDS[Math.floor(f.box / 3)]} performance · ${COL_WORDS[f.box % 3].toLowerCase()} values` }
    : { box: null, name: 'All boxes', count: counted(points.length), sub: null };
  const listed = pickedBoxes ? points.filter(pt => pickedBoxes.includes(pt.box)) : points;

  return (
    <>
      <Card pad={isMobile ? 12 : 16}>
        <div style={{ display: 'grid', gridTemplateColumns: `16px ${isMobile ? 48 : 88}px repeat(3, minmax(0, 1fr))`, gap: isMobile ? 4 : 8 }}>
          <div style={{ gridColumn: 1, gridRow: '1 / span 3', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <span style={{ ...axisTitle, transform: 'rotate(-90deg)', whiteSpace: 'nowrap' }}>Performance</span>
          </div>
          {ROW_WORDS.map((word, r) => (
            <div key={word} style={{ gridColumn: 2, gridRow: r + 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'flex-end', textAlign: 'right' }}>
              <span style={{ fontSize: isMobile ? 11 : 12, fontWeight: 600, color: p.sub }}>{word}</span>
              <span style={{ fontSize: isMobile ? 11 : 12, color: p.muted, fontVariantNumeric: 'tabular-nums' }}>{rows[r]}</span>
            </div>
          ))}
          {setting.boxes.map((name, i) => {
            const r = Math.floor(i / 3), c = i % 3;
            const people = inBox(i);
            const on = !!pickedBoxes?.includes(i);
            const label = `Box ${BOX_NUMBERS[i]}, ${name}: ${counted(people.length)}. ${ROW_WORDS[r]} performance ${rows[r]}, ${COL_WORDS[c].toLowerCase()} values ${cols[c]}.`;
            const body = (
              <>
                {isMobile && <BoxNumber box={i} size={16} picked={on} />}
                <span style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
                  {!isMobile && <BoxNumber box={i} picked={on} />}
                  <span title={name} style={{ flex: 1, minWidth: 0, fontSize: isMobile ? 12 : 13, fontWeight: 700, color: on ? PICKED : p.text, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden', textAlign: 'left' }}>
                    {on && <FontAwesomeIcon icon={faCheck} style={{ fontSize: 11, marginRight: 4 }} />}{name}
                  </span>
                  {!isMobile && <span style={{ fontSize: 20, fontWeight: 700, color: people.length ? p.text : p.muted, fontVariantNumeric: 'tabular-nums', lineHeight: 1 }}>{people.length}</span>}
                </span>
                {!isMobile && people.length > 0 && (
                  <span style={{ fontSize: 12, color: '#475569', textAlign: 'left', display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                    {boxNames(people)}
                  </span>
                )}
                {isMobile && <span style={{ marginTop: 'auto', alignSelf: 'flex-end', fontSize: 17, fontWeight: 700, color: people.length ? p.text : p.muted, fontVariantNumeric: 'tabular-nums' }}>{people.length}</span>}
              </>
            );
            const style: React.CSSProperties = {
              gridColumn: c + 3, gridRow: r + 1, minHeight: isMobile ? 88 : 112, padding: isMobile ? 8 : 12, borderRadius: 8,
              display: 'flex', flexDirection: 'column', gap: 4, fontFamily: 'inherit', boxSizing: 'border-box', minWidth: 0,
              border: `1px solid ${on ? p.accent : p.border}`, background: on ? p.accentSoft : '#fff',
              boxShadow: on ? `inset 0 0 0 1px ${p.accent}` : 'none',
            };
            return people.length
              ? <button key={i} type="button" className="tm-box" aria-pressed={on} aria-label={label} onClick={() => pickBox(i)} style={{ ...style, cursor: 'pointer' }}>{body}</button>
              : <div key={i} role="img" aria-label={label} style={{ ...style, cursor: 'default' }}>{body}</div>;
          })}
          {COL_WORDS.map((word, c) => (
            <div key={word} style={{ gridColumn: c + 3, gridRow: 4, textAlign: 'center' }}>
              <div style={{ fontSize: isMobile ? 11 : 12, fontWeight: 600, color: p.sub }}>{word}</div>
              <div style={{ fontSize: isMobile ? 11 : 12, color: p.muted, fontVariantNumeric: 'tabular-nums' }}>{cols[c]}</div>
            </div>
          ))}
          <div style={{ gridColumn: '3 / span 3', gridRow: 5, textAlign: 'center', ...axisTitle }}>Values</div>
        </div>
        <style>{'.tm-box:not([aria-pressed="true"]):hover { background: #f8fafc !important; }'}</style>

        {notPlacedLine}
      </Card>

      {!noForms && <PeopleList points={listed} boxes={setting.boxes} title={listTitle} filtered={filtered} onClear={pickedBoxes ? () => f.set({ box: null }) : undefined}
        formOf={multiForm ? pt => formName.get(pt.familyId) ?? null : () => null} monthMode={monthMode}
        yearMode={data.period === 'year'} isMobile={isMobile} onOpen={pt => navigate(`/appraisals/${encodeURIComponent(pt.appraisalId)}`)} />}
    </>
  );
}

/** A picked person's reason, after their name. `phrase`: "on this form in Nov 2026" etc. (BR-AA-56). */
const namedReason = (r: NotPlacedReason, phrase: string) => (r === 'NOT_APPRAISED' ? `not appraised ${phrase}` : 'Performance and Values not both scored');

const namedList = (people: NotPlaced[], phrase: string) =>
  [...people].sort((a, b) => a.name.localeCompare(b.name)).map(o => `${o.name} — ${namedReason(o.reason, phrase)}`).join(' · ');

/** One picked person's reason, when the title above already names them. */
const reasonAlone = (r: NotPlacedReason, phrase: string) => (r === 'NOT_APPRAISED' ? `Not appraised ${phrase}.` : 'Performance and Values not both scored.');

/**
 * "6 staff aren't placed: 4 haven't been appraised on this form in the last 12 months · …" — counts follow the filters
 * (BR-AA-33). `named` (staff picked in the filter): "Not placed: Staff A — not appraised on this form in Nov 2026 · …",
 * A–Z (BR-AA-47). `titled`: the title above already says they aren't on the matrix, so the line drops "Not placed:"
 * (and, for one person, their name). `lead`: "2 staff are placed twice, once per form." first.
 */
function NotPlacedLine({ people, named, phrase, tagsLink, titled = false, lead = null, canEdit, selfExcluded }: {
  people: NotPlaced[]; named: boolean; phrase: string; tagsLink: string; titled?: boolean; lead?: string | null; canEdit: boolean; selfExcluded: boolean;
}) {
  const counts = people.map(o => o.reason);
  const n = (r: NotPlacedReason) => counts.filter(c => c === r).length;
  const parts = [
    [n('NOT_APPRAISED'), `hasn’t been appraised ${phrase}`, `haven’t been appraised ${phrase}`],
    [n('NOT_SCORED'), 'has appraisals that don’t score both Performance and Values', 'have appraisals that don’t score both Performance and Values'],
  ].filter(([c]) => (c as number) > 0).map(([c, one, many]) => `${c} ${c === 1 ? one : many}`);
  const tagsIssue = n('NOT_SCORED') > 0;
  if (!parts.length && !selfExcluded && !lead) return null;
  return (
    <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start', marginTop: 12, fontSize: 13, color: '#475569' }}>
      <FontAwesomeIcon icon={faCircleInfo} style={{ color: p.muted, marginTop: 3 }} />
      <span>
        {lead && <>{lead} </>}
        {parts.length > 0 && (!named ? <>{counts.length} staff {counts.length === 1 ? 'isn’t' : 'aren’t'} placed: {parts.join(' · ')}. </>
          : titled && people.length === 1 ? <>{reasonAlone(people[0].reason, phrase)} </>
            : <>{titled ? '' : 'Not placed: '}{namedList(people, phrase)}. </>)}
        {canEdit && tagsIssue && <><Link to={tagsLink} style={{ color: p.accent, fontWeight: 600, textDecoration: 'none' }}>Check section tags</Link> </>}
        {selfExcluded && <span style={{ color: p.muted }}>You aren’t included on your own matrix.</span>}
      </span>
    </div>
  );
}

function PeopleList({ points, boxes, title, filtered, onClear, formOf, monthMode, yearMode, isMobile, onOpen }: {
  points: MatrixPoint[]; boxes: string[]; title: { box: number | null; name: string; count: string; sub: string | null }; onClear?: () => void;
  /** A branch, position or staff filter is on — the empty message says so. */
  filtered: boolean;
  /** The form a place comes from, shown under the name — null with one form ticked. */
  formOf: (pt: MatrixPoint) => string | null;
  /** One month picked: every row is that month, so the Appraisal column goes. */
  monthMode: boolean;
  yearMode: boolean; isMobile: boolean; onOpen: (pt: MatrixPoint) => void;
}) {
  const formLine = (pt: MatrixPoint) => {
    const name = formOf(pt);
    return name && <span style={{ display: 'block', fontSize: 12, fontWeight: 400, color: p.muted }}>{name}</span>;
  };
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({ key: 'name', desc: false });
  const sorted = [...points].sort((a, b) => {
    // Same-name people keep their own rows together; the sort is stable, so each person's rows stay in form order.
    const d = sort.key === 'name' ? (a.name.localeCompare(b.name) || a.teacherId.localeCompare(b.teacherId)) : a[sort.key] - b[sort.key];
    return sort.desc ? -d : d;
  });
  const month = (pt: MatrixPoint) => `${MONTHS[pt.month]} ${pt.year}`;
  const head = (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, minHeight: 44, padding: isMobile ? '6px 16px' : '0 16px', borderBottom: `1px solid ${p.border}` }}>
      <span style={{ flex: isMobile ? 1 : undefined, minWidth: 0 }}>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 700, color: p.text, whiteSpace: isMobile ? undefined : 'nowrap' }}>
          {title.box != null && <BoxNumber box={title.box} />}
          <span>{title.name} <span style={{ fontWeight: 400, color: p.muted, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>· {title.count}</span></span>
        </span>
        {title.sub && <span style={{ display: isMobile ? 'block' : 'inline', marginLeft: isMobile ? 0 : 8, fontSize: 12, color: p.muted }}>{title.sub}</span>}
      </span>
      {!isMobile && <span style={{ flex: 1 }} />}
      {onClear && <button type="button" onClick={onClear} style={{ ...linkBtn, whiteSpace: 'nowrap', minHeight: isMobile ? 44 : 28 }}>Show all boxes</button>}
    </div>
  );
  if (!points.length) {
    return (
      <Card pad={0}>
        {head}
        <p style={{ margin: 0, padding: 16, fontSize: 13, color: p.muted }}>No one in {title.name}{filtered ? ' with these filters' : ''}.</p>
      </Card>
    );
  }
  if (isMobile) {
    return (
      <Card pad={0}>
        {head}
        <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
          {sorted.map((pt, i) => (
            <li key={`${pt.teacherId}|${pt.familyId}`}>
              <button type="button" onClick={() => onOpen(pt)} style={{ display: 'flex', alignItems: 'center', gap: 12, width: '100%', textAlign: 'left', minHeight: 64, padding: '10px 16px', border: 'none', borderTop: i ? `1px solid ${p.border}` : 'none', background: 'none', fontFamily: 'inherit', cursor: 'pointer' }}>
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ display: 'block', fontSize: 15, fontWeight: 600, color: p.text }}>{pt.name}</span>
                  {formLine(pt)}
                  <span style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 4, fontSize: 13, color: p.muted }}><BoxNumber box={pt.box} /><span>{boxes[pt.box]}{pt.position ? ` · ${pt.position}` : ''}</span></span>
                  <span style={{ display: 'block', fontSize: 13, color: p.muted, fontVariantNumeric: 'tabular-nums' }}>Performance {pt.performance} · Values {pt.values}{monthMode ? '' : ` · ${month(pt)}`}{yearMode && pt.count > 1 ? ` · average of ${pt.count}` : ''}</span>
                </span>
                <FontAwesomeIcon icon={faChevronRight} style={{ fontSize: 12, color: '#94a3b8' }} />
              </button>
            </li>
          ))}
        </ul>
      </Card>
    );
  }
  const th: React.CSSProperties = { textAlign: 'left', height: 36, padding: '0 12px', fontSize: 12, fontWeight: 600, color: p.muted, borderBottom: `1px solid ${p.border}`, whiteSpace: 'nowrap' };
  const td: React.CSSProperties = { padding: '10px 12px', fontSize: 13, color: p.text, borderBottom: `1px solid ${p.border}`, fontVariantNumeric: 'tabular-nums', verticalAlign: 'middle' };
  const sortTh = (key: SortKey, label: string, right: boolean, width?: number) => (
    <th style={{ ...th, textAlign: right ? 'right' : 'left', width }} aria-sort={sort.key === key ? (sort.desc ? 'descending' : 'ascending') : 'none'}>
      <button type="button" onClick={() => setSort(s => ({ key, desc: s.key === key ? !s.desc : key !== 'name' }))}
        style={{ border: 'none', background: 'none', padding: 0, font: 'inherit', color: 'inherit', cursor: 'pointer' }}>
        {label}{sort.key === key && <FontAwesomeIcon icon={sort.desc ? faArrowDown : faArrowUp} aria-hidden style={{ fontSize: 10, marginLeft: 4 }} />}
      </button>
    </th>
  );
  return (
    <Card pad={0}>
      {head}
      <table style={{ width: '100%', borderCollapse: 'collapse' }}>
        <thead><tr>{sortTh('name', 'Staff', false)}<th style={th}>Position</th>{sortTh('performance', 'Performance', true, 112)}{sortTh('values', 'Values', true, 96)}<th style={th}>Box</th>{!monthMode && <th style={th}>Appraisal</th>}<th style={th} aria-label="Open" /></tr></thead>
        <tbody>
          {sorted.map(pt => (
            <tr key={`${pt.teacherId}|${pt.familyId}`} className="tm-row">
              <td style={{ ...td, fontWeight: 600 }}>{pt.name}{formLine(pt)}</td>
              <td style={{ ...td, color: p.muted }}>{pt.position ?? '—'}</td>
              <td style={{ ...td, textAlign: 'right' }}>{pt.performance}</td>
              <td style={{ ...td, textAlign: 'right' }}>{pt.values}</td>
              <td style={td}><span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}><BoxNumber box={pt.box} />{boxes[pt.box]}</span></td>
              {!monthMode && <td style={td}>{month(pt)}{yearMode && pt.count > 1 && <div style={{ fontSize: 12, color: p.muted }}>average of {pt.count}</div>}</td>}
              <td style={{ ...td, textAlign: 'right', padding: '4px 12px' }}><button type="button" onClick={() => onOpen(pt)} style={linkBtn}>Open appraisal</button></td>
            </tr>
          ))}
        </tbody>
      </table>
      <style>{'.tm-row:hover td { background: #f8fafc; }'}</style>
    </Card>
  );
}

