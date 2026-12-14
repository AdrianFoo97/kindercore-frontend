import { Fragment, useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faChevronRight } from '@fortawesome/free-solid-svg-icons';
import { MATRIX_SETTING_KEY, TALENT_MATRIX_GRID_KEY, fetchMatrixSetting, saveMatrixGrid, type MatrixAxis, type MatrixForm } from '../../api/appraisalAnalysis.js';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import { useToast } from '../../components/common/Toast.js';
import LoadingSpinner from '../../components/common/LoadingSpinner.js';
import ConfirmDialog from '../../components/common/ConfirmDialog.js';
import SettingsNote from './SettingsNote.js';
import { ADMIN as p } from '../appraisals/runTheme.js';
import { BoxNumber, axisTitle, linkBtn } from '../appraisals/analysis/analysisUi.js';
import { useDelayedFlag } from '../../hooks/useDelayedFlag.js';
import {
  BOX_NAME_MAX, BOX_NUMBERS, COL_WORDS, ROW_WORDS, anyTagsSaved, colRanges, cutOffProblem, formState, gridDraftOf, gridPayloadOf,
  matrixDraftProblem, needingTags, rowRanges, type MatrixDraft,
} from '../appraisals/analysis/talentMatrix.js';
import {
  Line, NeedingText, NewBadge, Pill, ROW_STYLES, Summary, TAGS_ID, card, formPath, primaryBtn, rowBtn, secondaryBtn, when,
} from './talentMatrixUi.js';
import { isPlainClick, useWarnOnUnload } from '../../hooks/useWarnOnUnload.js';

/**
 * Settings → Performance Management → Talent matrix (appraisal-analysis.md Part B, BR-AA-11..22, 38, 63; ADR 0030):
 * the two cut-offs on each axis and the names of the nine boxes — saved here — then the forms, one row each, that open
 * the form's own page to tag its sections (saved there). The parts that never grow come first, the growing list last
 * (UI-CONVENTIONS §5). Whole-school HR only; read and saved through its own endpoints — staff never see it (ADR 0028).
 */

const sameDraft = (a: MatrixDraft, b: MatrixDraft) => JSON.stringify(a) === JSON.stringify(b);

export default function TalentMatrixPage() {
  const { isMobile } = useIsMobile();
  const qc = useQueryClient();
  const { showToast } = useToast();
  const location = useLocation();
  const navigate = useNavigate();
  const q = useQuery({ queryKey: MATRIX_SETTING_KEY, queryFn: fetchMatrixSetting });
  // Nothing typed = the saved setting, always the latest — a copy taken on opening would put a colleague's change back.
  const [edited, setEdited] = useState<MatrixDraft | null>(null);
  const draft = edited ?? (q.data ? gridDraftOf(q.data) : null);
  const [serverProblem, setServerProblem] = useState<string | null>(null);
  const [retiredOpen, setRetiredOpen] = useState(false);
  // Leaving for a form's page with unsaved cut-offs or names asks first.
  const [leaveTo, setLeaveTo] = useState<string | null>(null);
  // Arriving from the matrix's "Check section tags": go straight to the forms.
  const ready = !!draft;
  useEffect(() => {
    if (!ready || location.hash !== `#${TAGS_ID}`) return;
    // A frame later: the layout scrolls a newly opened page to the top, after this effect.
    const id = requestAnimationFrame(() => document.getElementById(TAGS_ID)?.scrollIntoView({ block: 'start' }));
    return () => cancelAnimationFrame(id);
  }, [ready, location.hash]);
  const dirty = !!q.data && !!edited && !sameDraft(edited, gridDraftOf(q.data));
  useWarnOnUnload(dirty);
  const showSpinner = useDelayedFlag(q.isPending);

  const save = useMutation({
    mutationFn: (d: MatrixDraft) => saveMatrixGrid(gridPayloadOf(d)),
    onSuccess: async (fresh, sent) => {
      qc.setQueryData(MATRIX_SETTING_KEY, fresh);
      // What was saved is no longer an edit; anything typed while it was saving still is.
      setEdited(d => (d && !sameDraft(d, sent) ? d : null));
      setServerProblem(null);
      // The matrix grids only — the setting was just put in the cache.
      await qc.invalidateQueries({ queryKey: TALENT_MATRIX_GRID_KEY });
      showToast('Saved');
    },
    onError: (e: unknown) => setServerProblem(e instanceof Error ? e.message : 'Couldn’t save the Talent matrix.'),
  });

  const page = (body: React.ReactNode) => <div className="m-pad"><h1>Talent matrix</h1>{body}</div>;
  if (q.isPending) return page(<div style={{ ...card(isMobile), height: 200, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{showSpinner && <LoadingSpinner inline />}</div>);
  // Only with nothing to show: a failed refresh never hides what's already here (or typed).
  if (!q.data || !draft) {
    return page(
      <div style={card(isMobile)}>
        <span role="alert" style={{ fontSize: 13, color: p.red }}>Couldn’t load the Talent matrix settings. </span>
        <button type="button" onClick={() => void q.refetch()} style={linkBtn}>Retry</button>
      </div>,
    );
  }

  const v = q.data;
  const saved = !!v.setting.changedAt;
  const anySaved = anyTagsSaved(v);
  const problem = serverProblem ? { text: serverProblem, blank: false } : matrixDraftProblem(draft);
  const set = (patch: Partial<MatrixDraft>) => {
    setServerProblem(null);
    setEdited(d => {
      const next = { ...(d ?? gridDraftOf(v)), ...patch };
      // Put back to what's saved = not an edit (while a save is on its way, "what's saved" is about to change).
      return !save.isPending && sameDraft(next, gridDraftOf(v)) ? null : next;
    });
  };
  const onSave = () => {
    if (problem && !serverProblem) return;
    if (!dirty) { showToast('Saved'); return; }
    save.mutate(draft);
  };
  /** Go to a form's page — asking first while cut-offs or names are unsaved. */
  const go = (to: string) => (dirty ? setLeaveTo(to) : navigate(to));

  const tagsOf = (f: MatrixForm) => v.setting.sections[f.familyId];
  const live = v.forms.filter(f => f.status !== 'RETIRED');
  const retired = v.forms.filter(f => f.status === 'RETIRED');
  // From the saved tags — only a Save on a form's page changes it, so nothing here ever jumps.
  const needing = needingTags(v.forms, v.setting.sections, anySaved);
  const showNeeding = () => {
    if (needing.length === 1) { go(formPath(needing[0].familyId)); return; }
    document.getElementById(TAGS_ID)?.scrollIntoView({ block: 'start' });
    document.getElementById(`form-row-${needing[0].familyId}`)?.focus();
  };
  const pRows = cutOffProblem('Performance', draft.pMiddle, draft.pHigh) ? null : rowRanges({ low: Number(draft.pMiddle), high: Number(draft.pHigh) });
  const vCols = cutOffProblem('Values', draft.vMiddle, draft.vHigh) ? null : colRanges({ low: Number(draft.vMiddle), high: Number(draft.vHigh) });
  const blanks = draft.boxes.filter(b => !b.trim()).length;
  const lastChanged = saved ? `Last changed by ${v.setting.changedByName ?? 'someone'} on ${when(v.setting.changedAt!)}` : 'Not saved yet';
  const discard = () => { setServerProblem(null); setEdited(null); };
  const off = (!!problem && !serverProblem) || save.isPending;

  return page(
    <>
      {needing.length > 0 && (
        <SettingsNote tone="warning">
          <NeedingText needing={needing} tagsOf={tagsOf} anySaved={anySaved} />{' '}
          <button type="button" onClick={showNeeding} style={{ ...linkBtn, minHeight: isMobile ? 44 : 28 }}>{needing.length === 1 ? 'Tag sections' : 'Show them'}</button>
        </SettingsNote>
      )}
      <SettingsNote>Changes apply to everyone on the Talent matrix at once. Staff never see these settings or their box.</SettingsNote>

      {/* ── Cut-offs ── */}
      <h2 style={{ ...h2, marginTop: 8 }}>Cut-offs</h2>
      <section aria-label="Cut-offs" style={card(isMobile)}>
        {([['Performance', 'pMiddle', 'pHigh'], ['Values', 'vMiddle', 'vHigh']] as const).map(([label, mid, hi], i) => {
          const issue = cutOffProblem(label, draft[mid], draft[hi]);
          const ranges = issue ? null : rowRanges({ low: Number(draft[mid]), high: Number(draft[hi]) });
          return (
            <div key={label} style={{ display: 'flex', flexDirection: isMobile ? 'column' : 'row', gap: isMobile ? 8 : 16, paddingTop: i ? 16 : 0, marginTop: i ? 16 : 0, borderTop: i ? `1px solid ${p.border}` : 'none' }}>
              <div style={isMobile ? eyebrow : { width: 120, flexShrink: 0, fontSize: 13, fontWeight: 500, color: p.sub, paddingTop: 8 }}>{label}</div>
              <div style={{ flex: 1 }}>
                <div style={{ display: 'flex', gap: isMobile ? 12 : 16, flexWrap: 'wrap', alignItems: 'center' }}>
                  <CutInput label="Middle from" value={draft[mid]} onChange={x => set({ [mid]: x } as Partial<MatrixDraft>)} isMobile={isMobile} bad={!!issue && !issue.blank} describedBy={`cut-${mid}`} />
                  <CutInput label="High from" value={draft[hi]} onChange={x => set({ [hi]: x } as Partial<MatrixDraft>)} isMobile={isMobile} bad={!!issue && !issue.blank} describedBy={`cut-${mid}`} />
                </div>
                <div style={{ marginTop: 8, fontSize: 12, color: p.muted, fontVariantNumeric: 'tabular-nums' }}>
                  {ranges ? `Low ${ranges[2]} · Middle ${ranges[1]} · High ${ranges[0]}` : 'Low · Middle · High'}
                </div>
                {issue && <Line id={`cut-${mid}`} text={issue.text.replace(`${label}: `, '').replace(/^./, ch => ch.toUpperCase())} blank={issue.blank} />}
              </div>
            </div>
          );
        })}
      </section>

      {/* ── Box names — laid out like the matrix ── */}
      <h2 style={h2}>Box names</h2>
      <section aria-label="Box names" style={card(isMobile)}>
        {isMobile ? (
          ROW_WORDS.map((row, r) => (
            <div key={row} style={{ marginTop: r ? 16 : 0 }}>
              <div style={eyebrow}>{row} performance{pRows ? ` · ${pRows[r]}` : ''}</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 8 }}>
                {COL_WORDS.map((col, c) => (
                  <label key={col} style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, fontWeight: 600, color: p.sub }}>
                    {col} values
                    <BoxInput box={r * 3 + c} value={draft.boxes[r * 3 + c]} onChange={x => set({ boxes: draft.boxes.map((b, j) => (j === r * 3 + c ? x : b)) })} label={`${row.toLowerCase()} performance, ${col.toLowerCase()} values`} isMobile />
                  </label>
                ))}
              </div>
            </div>
          ))
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: '16px 88px repeat(3, minmax(0, 1fr))', gap: 8, alignItems: 'center' }}>
            <div style={{ gridColumn: 1, gridRow: '1 / span 3', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <span style={{ ...axisTitle, transform: 'rotate(-90deg)', whiteSpace: 'nowrap' }}>Performance</span>
            </div>
            {ROW_WORDS.map((row, r) => (
              <Fragment key={row}>
                <div style={{ gridColumn: 2, gridRow: r + 1, textAlign: 'right' }}>
                  <div style={{ fontSize: 12, fontWeight: 600, color: p.sub }}>{row}</div>
                  {pRows && <div style={{ fontSize: 12, color: p.muted, fontVariantNumeric: 'tabular-nums' }}>{pRows[r]}</div>}
                </div>
                {COL_WORDS.map((col, c) => (
                  <div key={col} style={{ gridColumn: c + 3, gridRow: r + 1 }}>
                    <BoxInput box={r * 3 + c} value={draft.boxes[r * 3 + c]} onChange={x => set({ boxes: draft.boxes.map((b, j) => (j === r * 3 + c ? x : b)) })} label={`${row.toLowerCase()} performance, ${col.toLowerCase()} values`} isMobile={false} />
                  </div>
                ))}
              </Fragment>
            ))}
            {COL_WORDS.map((col, c) => (
              <div key={col} style={{ gridColumn: c + 3, gridRow: 4, textAlign: 'center' }}>
                <div style={{ fontSize: 12, fontWeight: 600, color: p.sub }}>{col}</div>
                {vCols && <div style={{ fontSize: 12, color: p.muted, fontVariantNumeric: 'tabular-nums' }}>{vCols[c]}</div>}
              </div>
            ))}
            <div style={{ gridColumn: '3 / span 3', gridRow: 5, textAlign: 'center', ...axisTitle }}>Values</div>
          </div>
        )}
        <div style={{ borderTop: `1px solid ${p.border}`, marginTop: 16, paddingTop: 12, display: 'flex', flexDirection: 'column', gap: 6 }}>
          {blanks > 0 && <Line text={`${blanks} box${blanks === 1 ? '' : 'es'} still to name.`} blank />}
          {draft.boxes.some(b => b.trim().length > BOX_NAME_MAX) && (
            <Line id="box-too-long" text={`Box names are ${BOX_NAME_MAX} characters at most (one has ${Math.max(...draft.boxes.map(b => b.trim().length))}).`} blank={false} />
          )}
          <div style={{ fontSize: 12, color: p.muted }}>Managers see these names next to their team’s names. Pick words you’d be happy to explain to the person.</div>
        </div>
      </section>

      {/* ── Save — for the cut-offs and box names above (each form saves on its own page) ── */}
      <div style={{ display: 'flex', flexDirection: isMobile ? 'column' : 'row', alignItems: isMobile ? 'stretch' : 'center', gap: 12, marginTop: 16 }}>
        {!isMobile && <span style={{ fontSize: 12, color: p.muted, flex: 1 }}>{lastChanged}</span>}
        {problem && <Line text={problem.text} blank={problem.blank} quiet={!serverProblem} />}
        {!isMobile && dirty && <button type="button" onClick={discard} style={secondaryBtn(false)}>Discard</button>}
        <button type="button" onClick={onSave} disabled={off} title={problem?.text} style={primaryBtn(isMobile, off)}>{save.isPending ? 'Saving…' : 'Save'}</button>
        {isMobile && dirty && <button type="button" onClick={discard} style={secondaryBtn(true)}>Discard</button>}
        {isMobile && <span style={{ fontSize: 12, color: p.muted }}>{lastChanged}</span>}
      </div>

      {/* ── Section tags — the list that grows, last; each form opens its own page ── */}
      <h2 id={TAGS_ID} style={{ ...h2, scrollMarginTop: 16 }}>Section tags</h2>
      <section aria-label="Section tags" style={{ ...card(isMobile), padding: 0 }}>
        {!v.forms.length ? (
          <div style={{ padding: isMobile ? 16 : 24 }}>
            <p style={{ margin: 0, fontSize: 13, color: p.sub }}>No appraisal forms yet.</p>
            <Link to="/settings/appraisal-forms" onClick={e => { if (!isPlainClick(e)) return; e.preventDefault(); go('/settings/appraisal-forms'); }} style={{ ...linkBtn, padding: 0, display: 'inline-block', marginTop: 8, textDecoration: 'none' }}>Add an appraisal form</Link>
          </div>
        ) : (
          <>
            {live.map((f, i) => <FormLinkRow key={f.familyId} f={f} first={i === 0} tags={tagsOf(f)} anySaved={anySaved} onGo={go} isMobile={isMobile} />)}
            {retired.length > 0 && (
              <>
                <button type="button" aria-expanded={retiredOpen} onClick={() => setRetiredOpen(o => !o)} className="tm-row-btn"
                  style={{ ...rowBtn(isMobile), borderTop: live.length ? `1px solid ${p.border}` : 'none' }}>
                  <FontAwesomeIcon icon={faChevronRight} style={{ fontSize: 11, color: p.muted, transform: retiredOpen ? 'rotate(90deg)' : 'none' }} />
                  <span style={{ fontSize: isMobile ? 15 : 13, fontWeight: 500, color: '#475569' }}>Retired forms</span>
                  <span style={{ fontSize: 12, color: p.muted, fontVariantNumeric: 'tabular-nums' }}>{retired.length}</span>
                </button>
                {retiredOpen && retired.map(f => <FormLinkRow key={f.familyId} f={f} first={false} tags={tagsOf(f)} anySaved={anySaved} onGo={go} isMobile={isMobile} indent />)}
              </>
            )}
          </>
        )}
        <style>{ROW_STYLES}</style>
      </section>

      {leaveTo && (
        <ConfirmDialog title="Leave without saving?" message="Your cut-off and box name changes aren’t saved." confirmLabel="Leave" destructive
          onConfirm={() => { const to = leaveTo; setLeaveTo(null); navigate(to); }} onCancel={() => setLeaveTo(null)} />
      )}
    </>,
  );
}

/** One form in the list: name, badges and what counts (from the saved tags) — opens the form's own page. */
function FormLinkRow({ f, first, tags, anySaved, onGo, isMobile, indent = false }: {
  f: MatrixForm; first: boolean; tags: Record<string, MatrixAxis> | undefined; anySaved: boolean;
  onGo: (to: string) => void; isMobile: boolean; indent?: boolean;
}) {
  const s = formState(f, tags, anySaved);
  const badge = s.allNew ? 'New form, not counted yet' : s.newNames.length ? `${s.newNames.length} new section${s.newNames.length === 1 ? '' : 's'}` : null;
  const to = formPath(f.familyId);
  const pills = <>{f.status === 'DRAFT' && <Pill text="Draft" />}{badge && <NewBadge text={badge} />}</>;
  return (
    <Link to={to} id={`form-row-${f.familyId}`} className="tm-row-btn" onClick={e => { if (!isPlainClick(e)) return; e.preventDefault(); onGo(to); }}
      style={{ ...rowBtn(isMobile), gap: 12, paddingLeft: indent ? 32 : 16, borderTop: first ? 'none' : `1px solid ${p.border}`, paddingTop: isMobile ? 12 : 0, paddingBottom: isMobile ? 12 : 0 }}>
      {isMobile ? (
        <span style={{ flex: 1, minWidth: 0 }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 15, fontWeight: 600, color: p.text }}>{f.name}</span>{pills}
          </span>
          <span style={{ display: 'block', marginTop: 2, fontSize: 13, color: p.muted }}><Summary f={f} tags={tags} /></span>
        </span>
      ) : (
        <>
          <span style={{ fontSize: 13, fontWeight: 600, color: p.text, whiteSpace: 'nowrap' }}>{f.name}</span>
          {pills}
          <span style={{ flex: 1, minWidth: 0, textAlign: 'right', fontSize: 12, color: p.muted, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}><Summary f={f} tags={tags} /></span>
        </>
      )}
      <FontAwesomeIcon icon={faChevronRight} aria-hidden style={{ fontSize: 12, color: '#94a3b8', flexShrink: 0 }} />
    </Link>
  );
}

function CutInput({ label, value, onChange, isMobile, bad, describedBy }: { label: string; value: string; onChange: (v: string) => void; isMobile: boolean; bad: boolean; describedBy: string }) {
  return (
    <label style={{ display: 'flex', flexDirection: isMobile ? 'column' : 'row', alignItems: isMobile ? 'stretch' : 'center', gap: isMobile ? 4 : 8, fontSize: isMobile ? 12 : 13, fontWeight: isMobile ? 600 : 500, color: p.sub, flex: isMobile ? 1 : undefined }}>
      {label}
      <input type="text" inputMode="numeric" value={value} onChange={e => onChange(e.target.value)} aria-invalid={bad} aria-describedby={bad ? describedBy : undefined}
        style={{ width: isMobile ? '100%' : 80, height: isMobile ? 44 : 36, padding: '0 8px', textAlign: 'center', fontSize: isMobile ? 16 : 14, fontVariantNumeric: 'tabular-nums', borderRadius: 8, fontFamily: 'inherit', boxSizing: 'border-box', color: p.text }} />
    </label>
  );
}

/** A box's name, with its number inside the field's left edge (not editable). */
function BoxInput({ box, value, onChange, label, isMobile }: { box: number; value: string; onChange: (v: string) => void; label: string; isMobile: boolean }) {
  const long = value.trim().length > BOX_NAME_MAX;
  return (
    <span style={{ position: 'relative', display: 'block' }}>
      <input type="text" value={value} onChange={e => onChange(e.target.value)} aria-label={`Box ${BOX_NUMBERS[box]}: ${label}`} placeholder="Box name" aria-invalid={long} aria-describedby={long ? 'box-too-long' : undefined}
        style={{ width: '100%', height: isMobile ? 44 : 36, padding: '0 10px 0 36px', fontSize: isMobile ? 16 : 14, borderRadius: 8, fontFamily: 'inherit', boxSizing: 'border-box', color: p.text }} />
      <span aria-hidden style={{ position: 'absolute', left: 8, top: '50%', transform: 'translateY(-50%)', display: 'flex', pointerEvents: 'none' }}><BoxNumber box={box} /></span>
    </span>
  );
}

const h2: React.CSSProperties = { margin: '32px 0 8px', fontSize: 15, fontWeight: 700, color: p.text };
const eyebrow: React.CSSProperties = { fontSize: 11, fontWeight: 800, color: p.muted, textTransform: 'uppercase', letterSpacing: '0.06em' };
