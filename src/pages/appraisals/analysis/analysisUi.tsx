import { useId } from 'react';
import { useSearchParams } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCircleInfo } from '@fortawesome/free-solid-svg-icons';
import type { MatrixFormOption } from '../../../api/appraisalAnalysis.js';
import { FilterPillStyles, PillSelect } from '../../../components/common/FilterPill.js';
import FilterMultiPill from '../../../components/common/FilterMultiPill.js';
import { SR_ONLY } from '../../../utils/srOnly.js';
import { ADMIN as p } from '../runTheme.js';
import { BOX_NUMBERS, monthLabel, periodFrom, type FilterAvailability, type FilterPill } from './talentMatrix.js';

// Analysis → Talent matrix — the filters (kept in the address, so Back from an appraisal restores
// them), the pill toolbar, and the small card / problem / link pieces the matrix uses.

const PERIODS = [{ value: 'latest', label: 'Latest appraisal' }, { value: 'year', label: '12-month average' }];

/** forms (ids; null = not chosen yet, [] = none ticked), period ('latest' | 'year' | 'YYYY-MM'), branch, position, staff (ids) — and the matrix's picked box (0–8). Written with replace. */
export function useAnalysisFilters() {
  const [sp, setSp] = useSearchParams();
  const set = (patch: Record<string, string | null>) => {
    // From the latest address, not this render's — two changes in a row both land.
    setSp(prev => {
      const next = new URLSearchParams(prev);
      for (const [k, v] of Object.entries(patch)) { if (v == null || v === '') next.delete(k); else next.set(k, v); }
      return next;
    }, { replace: true });
  };
  const box = sp.get('box');
  return {
    forms: formsOf(sp.get('forms')),
    /** The forms exactly as the address has them — so the server's answer can be written over them. */
    formsParam: sp.get('forms'),
    period: periodFrom(sp.get('period')),
    /** The period exactly as the address has it (null = none) — so a bad value can be written over. */
    periodParam: sp.get('period'),
    branchId: sp.get('branch'),
    position: sp.get('position'),
    staffIds: (sp.get('staff') ?? '').split(',').filter(Boolean),
    box: box != null && /^[0-8]$/.test(box) ? Number(box) : null,
    set,
  };
}
export type AnalysisFilters = ReturnType<typeof useAnalysisFilters>;

/** The address's forms: absent = not chosen yet (null: the first form), 'none' = deliberately none ([]), else the ids. */
export const FORMS_NONE = 'none';
const formsOf = (v: string | null): string[] | null => (v == null ? null : v === FORMS_NONE ? [] : v.split(',').filter(Boolean));

/** Someone the staff filter can pick — placed or not. */
export interface PickablePerson { id: string; name: string; position: string | null; notPlaced: boolean }

/** The picked staff who are in the data — someone who left or isn't yours to see is ignored; none left = the filter is off (BR-AA-48). */
export function validStaffIds(picked: string[], people: PickablePerson[]): string[] {
  const known = new Set(people.map(o => o.id));
  return picked.filter(id => known.has(id));
}

/**
 * The filter bar (UI-CONVENTIONS §4 "A filter bar"): Form · Period (what's plotted), then Branch · Position · Staff
 * (who) — one row that wraps, each pill hugging "Prefix  value". All five always show (never hidden for having 0–1
 * choices: one choice stays usable, none is disabled; the reason shows on a line under the bar — §6, BR-AA-61). A
 * filter that's set reads in the accent with a ✕ that clears it. Forms and Staff tick several (never chips); unticking
 * every form shows nothing (BR-AA-57).
 */
export function AnalysisToolbar({ f, branches, positions, people, staffIds, formList, forms, months, off, isMobile }: {
  f: AnalysisFilters; branches: { id: string; name: string }[]; positions: string[]; people: PickablePerson[];
  /** The picks that are in `people` (validStaffIds). */
  staffIds: string[];
  /** Every form that can be ticked, the ones ticked, and the months (newest first, 'YYYY-MM') with appraisals on them. */
  formList: MatrixFormOption[]; forms: string[]; months: string[];
  /** Which pills have few or no choices, and why (filterAvailability). */
  off: FilterAvailability;
  isMobile: boolean;
}) {
  const reasonId = useId();
  // One choice stays usable; none is disabled — with its reason as the tooltip and pointing at the line.
  const dis = (k: FilterPill) => ({ disabled: off.disabled[k], title: off.reason[k] ?? undefined, describedBy: off.disabled[k] && off.reason[k] ? reasonId : undefined });
  // Picks are written in the list's order — the order the server answers in — so the address never needs rewriting.
  // A retired form says so in its name, everywhere.
  const formPill = (
    <FilterMultiPill prefix={forms.length > 1 ? 'Forms' : 'Form'} selectAll emptyText="None" searchPlaceholder="Search forms" noMatches="No forms match." {...dis('forms')}
      values={forms} onChange={ids => f.set({ forms: ids.length ? formList.map(o => o.familyId).filter(id => ids.includes(id)).join(',') : FORMS_NONE })}
      options={formList.map(o => ({ value: o.familyId, label: o.retired ? `${o.name} (retired)` : o.name }))} />
  );
  const period = (
    <PillSelect prefix="Period" value={f.period} onChange={v => f.set({ period: v === 'latest' ? null : v })}
      options={[...PERIODS, ...months.map(m => ({ value: m, label: monthLabel(m), group: 'One month' }))]} />
  );
  const branch = (
    <PillSelect prefix="Branch" clearValue="" {...dis('branch')} value={off.disabled.branch ? '' : f.branchId ?? ''} onChange={v => f.set({ branch: v || null })}
      options={[{ value: '', label: 'All branches', short: 'All' }, ...branches.map(b => ({ value: b.id, label: b.name }))]} />
  );
  const position = (
    <PillSelect prefix="Position" clearValue="" {...dis('position')} value={off.disabled.position ? '' : f.position ?? ''} onChange={v => f.set({ position: v || null })}
      options={[{ value: '', label: 'All positions', short: 'All' }, ...positions.map(o => ({ value: o, label: o }))]} />
  );
  const staff = (
    <FilterMultiPill prefix="Staff" allLabel="All staff" emptyText="All" clearable searchPlaceholder="Search staff" noMatches="No staff match." {...dis('staff')}
      values={off.disabled.staff ? [] : staffIds} onChange={ids => f.set({ staff: ids.join(',') || null })}
      options={people.map(o => ({ value: o.id, label: o.name, hint: [o.position, o.notPlaced ? 'not placed' : null].filter(Boolean).join(' · ') || undefined }))} />
  );
  // Why a pill has few or no choices — in words on the screen, not only a tooltip (phones have no hover).
  const reasons = off.line.length > 0 && (
    <p id={reasonId} style={{ display: 'flex', gap: 8, alignItems: 'flex-start', margin: 0, fontSize: 12, color: '#64748b' }}>
      <FontAwesomeIcon icon={faCircleInfo} style={{ fontSize: 12, marginTop: 2 }} />
      <span>{off.line.join(' ')}</span>
    </p>
  );
  const group = (children: React.ReactNode) => <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, minWidth: 0, maxWidth: '100%' }}>{children}</div>;
  return (
    <>
      <FilterPillStyles />
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', columnGap: isMobile ? 8 : 16, rowGap: 8 }}>
          {group(<>{formPill}{period}</>)}
          {group(<>{branch}{position}{staff}</>)}
        </div>
        {reasons}
      </div>
    </>
  );
}

/** A box's number as a small grey tag — so it can't be read as the box's count of people. `picked`: on a picked box. */
export function BoxNumber({ box, size = 20, picked = false }: { box: number; size?: number; picked?: boolean }) {
  return (
    <span style={{ position: 'relative', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, width: size, height: size, borderRadius: 4, background: picked ? '#fff' : '#f1f5f9', color: picked ? '#4338ca' : '#475569', fontSize: 11, fontWeight: 700, lineHeight: 1, fontVariantNumeric: 'tabular-nums' }}>
      <span style={SR_ONLY}>Box </span>{BOX_NUMBERS[box]}
    </span>
  );
}

/** The PERFORMANCE / VALUES axis titles on the matrix and on its settings grid. */
export const axisTitle: React.CSSProperties = { fontSize: 11, fontWeight: 700, color: p.sub, textTransform: 'uppercase', letterSpacing: '0.06em' };

export const linkBtn: React.CSSProperties = { minHeight: 28, padding: '0 4px', border: 'none', background: 'none', color: p.accent, fontSize: 13, fontWeight: 600, fontFamily: 'inherit', cursor: 'pointer' };

export function Card({ children, pad = 16 }: { children: React.ReactNode; pad?: number }) {
  return <div style={{ background: p.card, border: `1px solid ${p.border}`, borderRadius: 12, padding: pad, overflow: 'hidden' }}>{children}</div>;
}

export function Problem({ text, onRetry }: { text: string; onRetry: () => void }) {
  return <Card><span role="alert" style={{ fontSize: 13, color: p.red }}>{text} </span><button type="button" onClick={onRetry} style={linkBtn}>Retry</button></Card>;
}
