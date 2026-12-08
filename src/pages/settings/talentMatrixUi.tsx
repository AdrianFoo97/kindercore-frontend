import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCircleExclamation, faCircleInfo } from '@fortawesome/free-solid-svg-icons';
import type { MatrixAxis, MatrixForm } from '../../api/appraisalAnalysis.js';
import { ADMIN as p } from '../appraisals/runTheme.js';
import { formState } from '../appraisals/analysis/talentMatrix.js';

// Settings → Talent matrix and a form's own page (ADR 0030) — the pieces both pages draw: the tag choices, the amber
// tone, a form's summary, the "needs tags" sentence, inline lines and pills, and the card / row / button styles.

export const AXES: { key: MatrixAxis; text: string }[] = [
  { key: 'PERFORMANCE', text: 'Performance' }, { key: 'VALUES', text: 'Values' }, { key: 'NOT_COUNTED', text: 'Not counted' },
];
export const AMBER = '#b45309';
export const AMBER_SOFT = '#fffbeb';
/** Where "Check section tags" / "Show them" land on the main page. */
export const TAGS_ID = 'section-tags';
export const formPath = (familyId: string) => `/settings/talent-matrix/forms/${encodeURIComponent(familyId)}`;
export const MAIN_PATH = '/settings/talent-matrix';

export const when = (iso: string) => new Date(iso).toLocaleString('en-MY', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kuala_Lumpur' }).replace(/\b(am|pm)\b/, m => m.toUpperCase());

/** What counts, by name: "Performance: KPI, Lesson · Values: Core Values" (amber "No X section" when one axis is missing). */
export function Summary({ f, tags }: { f: MatrixForm; tags: Record<string, MatrixAxis> | undefined }) {
  const of = (axis: MatrixAxis) => f.sections.filter(n => tags?.[n] === axis);
  const perf = of('PERFORMANCE'), vals = of('VALUES');
  if (!perf.length && !vals.length) return <>Not counted</>;
  const parts = [perf.length ? `Performance: ${perf.join(', ')}` : null, vals.length ? `Values: ${vals.join(', ')}` : null].filter(Boolean).join(' · ');
  const missing = !vals.length ? 'No Values section' : !perf.length ? 'No Performance section' : null;
  return (
    <span title={parts}>
      {parts}
      {missing && <span style={{ color: AMBER, marginLeft: 8, whiteSpace: 'nowrap', display: 'inline-block' }}><FontAwesomeIcon icon={faCircleExclamation} /> {missing}</span>}
    </span>
  );
}

/** The amber note's sentence: one form named, or how many. */
export function NeedingText({ needing, tagsOf, anySaved }: { needing: MatrixForm[]; tagsOf: (f: MatrixForm) => Record<string, MatrixAxis> | undefined; anySaved: boolean }) {
  if (needing.length > 1) return <><strong>{needing.length} forms</strong> need section tags.</>;
  const f = needing[0];
  const s = formState(f, tagsOf(f), anySaved);
  if (s.allNew) return <><strong>{f.name}</strong> is new and not counted yet.</>;
  if (s.newNames.length) return <><strong>{f.name}</strong> has {s.newNames.length} new section{s.newNames.length === 1 ? '' : 's'}, not counted yet.</>;
  return <><strong>{f.name}</strong> has no {s.hasP ? 'Values' : 'Performance'} section, so its staff can’t be placed.</>;
}

/** A short line with an icon: a hint (`blank`), an amber caution, or a red problem (announced — unless `quiet`: already announced elsewhere). */
export function Line({ text, blank, id, amber = false, quiet = false }: { text: string; blank: boolean; id?: string; amber?: boolean; quiet?: boolean }) {
  return (
    <span id={id} role={blank || amber || quiet ? undefined : 'alert'} style={{ display: 'inline-flex', alignItems: 'flex-start', gap: 6, fontSize: blank || amber ? 12 : 13, color: amber ? AMBER : blank ? p.muted : p.red, marginTop: 4 }}>
      <FontAwesomeIcon icon={blank ? faCircleInfo : faCircleExclamation} style={{ fontSize: 12, marginTop: 2, flexShrink: 0 }} /> {text}
    </span>
  );
}

export const Pill = ({ text }: { text: string }) => <span style={{ fontSize: 11, fontWeight: 700, color: '#475569', background: '#f1f5f9', borderRadius: 999, padding: '2px 8px', whiteSpace: 'nowrap' }}>{text}</span>;
export const NewBadge = ({ text }: { text: string }) => (
  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11, fontWeight: 700, color: AMBER, background: AMBER_SOFT, borderRadius: 999, padding: '2px 8px', whiteSpace: 'nowrap' }}>
    <FontAwesomeIcon icon={faCircleExclamation} /> {text}
  </span>
);

/** A row you click in the forms list (a link to the form's page, or the retired fold). */
export const rowBtn = (isMobile: boolean): React.CSSProperties => ({
  display: 'flex', alignItems: 'center', gap: 8, width: '100%', minHeight: isMobile ? 56 : 48, padding: '0 16px', border: 'none', background: '#fff',
  fontFamily: 'inherit', textAlign: 'left', cursor: 'pointer', boxSizing: 'border-box', textDecoration: 'none', color: 'inherit',
});
/** Hover tint only where there's a pointer (no stuck tint after a tap); a visible keyboard focus ring. */
export const ROW_STYLES = '@media (hover: hover) { .tm-row-btn:hover { background: #f8fafc !important; } } .tm-row-btn:focus-visible { outline: 2px solid #5a67d8; outline-offset: -2px; }';
export const card = (isMobile: boolean): React.CSSProperties => ({ background: p.card, border: `1px solid ${p.border}`, borderRadius: 12, padding: isMobile ? 16 : 24, overflow: 'hidden' });
export const secondaryBtn = (mobile: boolean): React.CSSProperties => ({ minHeight: mobile ? 44 : 36, padding: '0 16px', border: mobile ? 'none' : `1px solid ${p.borderStrong}`, borderRadius: 8, background: mobile ? 'none' : '#fff', color: p.sub, fontWeight: 600, fontSize: 14, fontFamily: 'inherit', cursor: 'pointer' });
export const primaryBtn = (mobile: boolean, off: boolean): React.CSSProperties => ({ minHeight: mobile ? 44 : 36, padding: '0 20px', border: 'none', borderRadius: 8, background: p.accent, color: '#fff', fontWeight: 700, fontSize: 14, fontFamily: 'inherit', cursor: off ? 'default' : 'pointer', opacity: off ? 0.6 : 1 });
