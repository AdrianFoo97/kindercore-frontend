import { Fragment, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faChevronLeft, faCircleExclamation } from '@fortawesome/free-solid-svg-icons';
import { MATRIX_SETTING_KEY, TALENT_MATRIX_GRID_KEY, fetchMatrixSetting, saveFormTags, type MatrixAxis, type MatrixForm } from '../../api/appraisalAnalysis.js';
import { ApiError } from '../../api/client.js';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import { useGoBack } from '../../hooks/useGoBack.js';
import { useDelayedFlag } from '../../hooks/useDelayedFlag.js';
import { useToast } from '../../components/common/Toast.js';
import LoadingSpinner from '../../components/common/LoadingSpinner.js';
import ConfirmDialog from '../../components/common/ConfirmDialog.js';
import Segmented from '../../components/common/Segmented.js';
import SettingsNote from './SettingsNote.js';
import { ADMIN as p } from '../appraisals/runTheme.js';
import { linkBtn } from '../appraisals/analysis/analysisUi.js';
import { anyTagsSaved, axisShares, formState, formTagsPayloadOf, tagIn, tagsChanged, tagsWithEdits, weightOf } from '../appraisals/analysis/talentMatrix.js';
import { isPlainClick, useWarnOnUnload } from '../../hooks/useWarnOnUnload.js';
import {
  AMBER, AMBER_SOFT, AXES, Line, MAIN_PATH, NewBadge, Pill, card, primaryBtn, secondaryBtn, when,
} from './talentMatrixUi.js';

/**
 * Settings → Talent matrix → one form (appraisal-analysis.md BR-AA-12..15, 62..64; ADR 0030): tag each of the form's
 * sections Performance, Values or Not counted — with its weight, and how the tagged sections add up — and save this
 * form alone. No box names needed, so a form can be tagged on a new school. Whole-school HR only.
 */

type Tags = Record<string, MatrixAxis>;

export default function TalentMatrixFormPage() {
  const { familyId = '' } = useParams();
  // One form's picks never carry over to another's page.
  return <FormTags key={familyId} familyId={familyId} />;
}

function FormTags({ familyId }: { familyId: string }) {
  const { isMobile } = useIsMobile();
  const qc = useQueryClient();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const goBack = useGoBack(MAIN_PATH);
  const q = useQuery({ queryKey: MATRIX_SETTING_KEY, queryFn: fetchMatrixSetting });
  const form = q.data?.forms.find(f => f.familyId === familyId) ?? null;
  const savedTags: Tags = q.data?.setting.sections[familyId] ?? {};
  // Only what this person picked, kept on top of the saved tags — so a fresh load (or Reload after "this form has
  // changed") shows a colleague's tags wherever this person didn't choose something else.
  const [edits, setEdits] = useState<Tags>({});
  const draft = form ? tagsWithEdits(form, savedTags, edits) : null;
  const [problem, setProblem] = useState<{ text: string; stale: boolean } | null>(null);
  const [leaving, setLeaving] = useState<(() => void) | null>(null);
  const dirty = !!form && tagsChanged(form, savedTags, edits);
  useWarnOnUnload(dirty);
  const showSpinner = useDelayedFlag(q.isPending);

  const save = useMutation({
    mutationFn: (tags: Tags) => saveFormTags(familyId, formTagsPayloadOf(form!, tags)),
    onSuccess: async (fresh, sent) => {
      qc.setQueryData(MATRIX_SETTING_KEY, fresh);
      // What was saved is no longer an edit; a tag changed while it was saving still is.
      setEdits(e => Object.fromEntries(Object.entries(e).filter(([n, axis]) => tagIn(sent, n) !== axis)));
      setProblem(null);
      await qc.invalidateQueries({ queryKey: TALENT_MATRIX_GRID_KEY });
      showToast('Saved');
    },
    onError: (e: unknown) => setProblem({
      text: e instanceof Error ? e.message : 'Couldn’t save the tags.',
      stale: e instanceof ApiError && e.status === 409,
    }),
  });

  /** Leave — asking first while there are unsaved tags. */
  const leave = (go: () => void) => (dirty ? setLeaving(() => go) : go());
  // Phone: one 44px "‹ Talent matrix" back button (back to where you came from). Desktop: the parent link.
  const header = isMobile ? (
    <button type="button" onClick={() => leave(goBack)} style={phoneBack}>
      <FontAwesomeIcon icon={faChevronLeft} style={{ fontSize: 13 }} /> Talent matrix
    </button>
  ) : (
    <div style={{ marginBottom: 8 }}>
      <Link to={MAIN_PATH} onClick={e => { if (!isPlainClick(e)) return; e.preventDefault(); leave(() => navigate(MAIN_PATH)); }} style={{ fontSize: 13, color: p.muted, textDecoration: 'none' }}>Talent matrix</Link>
    </div>
  );
  const page = (title: React.ReactNode, body: React.ReactNode) => <div className="m-pad">{header}{title}{body}</div>;
  // No title until the form is known — never "Talent matrix" flashing into the form's name.
  const noTitle = <h1 aria-busy={q.isPending} style={{ minHeight: 31 }} />;

  if (q.isPending) return page(noTitle, <div style={{ ...card(isMobile), height: 200, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{showSpinner && <LoadingSpinner inline />}</div>);
  // Only with nothing to show: a failed refresh never hides the form (or what was picked on it).
  if (!q.data) {
    return page(noTitle,
      <div style={card(isMobile)}>
        <span role="alert" style={{ fontSize: 13, color: p.red }}>Couldn’t load this form’s tags. </span>
        <button type="button" onClick={() => void q.refetch()} style={linkBtn}>Retry</button>
      </div>);
  }
  if (!form || !draft) {
    return page(null,
      <div style={card(isMobile)}>
        <p style={{ margin: 0, fontSize: 15, fontWeight: 600, color: p.text }}>This form isn’t on the Talent matrix.</p>
        <Link to={MAIN_PATH} style={{ ...linkBtn, padding: 0, display: 'inline-block', marginTop: 8, textDecoration: 'none' }}>Back to Talent matrix</Link>
      </div>);
  }

  const v = q.data;
  const s = formState(form, draft, anyTagsSaved(v));
  // "New" is about what's saved — picking a tag doesn't make a section counted until Save.
  const isNew = formState(form, savedTags, anyTagsSaved(v));
  const changed = v.setting.formChanges?.[familyId];
  const lastChanged = changed ? `Last changed by ${changed.changedByName} on ${when(changed.changedAt)}` : 'Not saved yet';
  // Save is always on: tags are always valid. Unchanged, with every name already saved, it just confirms.
  const unsavedNames = form.sections.some(n => tagIn(savedTags, n) === undefined);
  const onSave = () => {
    if (!dirty && !unsavedNames) { showToast('Saved'); return; }
    save.mutate(draft);
  };
  // After "this form has changed": the fresh sections and tags, with this person's own picks still on top.
  const reload = async () => { const r = await q.refetch(); if (!r.isError) setProblem(null); };
  const discard = () => { setProblem(null); setEdits({}); };
  const pick = (name: string, axis: MatrixAxis) => {
    setProblem(null);
    // Put back to what's saved = not an edit, so it can't later override a colleague's tag (while a save is on its way,
    // "what's saved" is about to change).
    const undone = !save.isPending && axis === (tagIn(savedTags, name) ?? 'NOT_COUNTED');
    setEdits(e => Object.fromEntries([...Object.entries(e).filter(([n]) => n !== name), ...(undone ? [] : [[name, axis] as const])]));
  };
  const firstOlder = form.sections.find(n => form.olderOnly.includes(n));
  const statusPill = form.status === 'DRAFT' ? 'Draft' : form.status === 'RETIRED' ? 'Retired' : null;

  return page(
    <h1 style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', overflowWrap: 'anywhere' }}>
      {form.name}
      {statusPill && <Pill text={statusPill} />}
      {isNew.allNew && <NewBadge text="New form, not counted yet" />}
    </h1>,
    <>
      <SettingsNote>Changes apply to everyone on this form at once, past months included.</SettingsNote>
      <section aria-label={`${form.name} sections`} style={{ ...card(isMobile), padding: 0 }}>
        {form.sections.map((n, i) => (
          <Fragment key={n}>
            {n === firstOlder && (
              <div style={{ minHeight: 32, display: 'flex', alignItems: 'center', padding: '0 16px', background: '#f8fafc', borderTop: `1px solid ${p.border}`, fontSize: 11, fontWeight: 800, color: p.muted, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                Only in older versions
              </div>
            )}
            <div style={{ display: 'flex', flexDirection: isMobile ? 'column' : 'row', alignItems: isMobile ? 'stretch' : 'center', gap: 8, minHeight: 52, padding: isMobile ? '12px 16px' : '8px 16px', borderTop: i || n === firstOlder ? `1px solid ${p.border}` : 'none', boxSizing: 'border-box' }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <span style={{ fontSize: isMobile ? 15 : 13, fontWeight: isMobile ? 600 : 500, color: p.sub }}>{n}</span>
                {weightOf(form, n) != null && <span style={{ marginLeft: 8, fontSize: 12, fontWeight: 500, color: p.muted, fontVariantNumeric: 'tabular-nums' }}>{weightOf(form, n)}%</span>}
                {!isNew.allNew && isNew.newNames.includes(n) && <> <NewBadge text="New, not counted yet" /></>}
              </div>
              <Segmented<MatrixAxis> label={`${form.name} — ${n}`} options={AXES} isOn={k => (tagIn(draft, n) ?? 'NOT_COUNTED') === k}
                onPick={k => pick(n, k)} fit={!isMobile} height={isMobile ? 44 : 32} />
            </div>
          </Fragment>
        ))}
        <AddsUp form={form} tags={draft} oneAxis={s.oneAxis} hasP={s.hasP} />
      </section>

      <div style={{ display: 'flex', flexDirection: isMobile ? 'column' : 'row', alignItems: isMobile ? 'stretch' : 'center', gap: 12, marginTop: 16 }}>
        {!isMobile && <span style={{ fontSize: 12, color: p.muted, flex: 1 }}>{lastChanged}</span>}
        {problem && (
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            <Line text={problem.text} blank={false} />
            {problem.stale && <button type="button" onClick={() => void reload()} style={linkBtn}>Reload</button>}
          </span>
        )}
        {!isMobile && dirty && <button type="button" onClick={discard} style={secondaryBtn(false)}>Discard</button>}
        <button type="button" onClick={onSave} disabled={save.isPending} style={primaryBtn(isMobile, save.isPending)}>{save.isPending ? 'Saving…' : 'Save'}</button>
        {isMobile && dirty && <button type="button" onClick={discard} style={secondaryBtn(true)}>Discard</button>}
        {isMobile && <span style={{ fontSize: 12, color: p.muted }}>{lastChanged}</span>}
      </div>

      {leaving && (
        <ConfirmDialog title="Leave without saving?" message={`Your changes to ${form.name}’s tags aren’t saved.`} confirmLabel="Leave" destructive
          onConfirm={() => { const go = leaving; setLeaving(null); go(); }} onCancel={() => setLeaving(null)} />
      )}
    </>,
  );
}

/** Under the sections: how each axis adds up on today's form, and a warning when only one axis is tagged. */
function AddsUp({ form, tags, oneAxis, hasP }: { form: MatrixForm; tags: Tags; oneAxis: boolean; hasP: boolean }) {
  const line = (axis: MatrixAxis, word: string) => {
    const a = axisShares(form, tags, axis);
    if (!a) return null;
    return a.shares
      ? <Line key={axis} text={`${word} score: ${a.names.map((n, i) => `${n} ${a.shares![i]}%`).join(' · ')}, by section weight.`} blank />
      : <Line key={axis} text={`${word} sections all weigh 0%, so it can’t be scored.`} blank={false} amber />;
  };
  const lines = [line('PERFORMANCE', 'Performance'), line('VALUES', 'Values')].filter(Boolean);
  if (!lines.length && !oneAxis) return null;
  return (
    <div style={{ borderTop: `1px solid ${p.border}`, padding: '8px 16px 12px', display: 'flex', flexDirection: 'column', gap: 4 }}>
      {lines}
      {oneAxis && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 4, padding: '8px 12px', borderRadius: 8, background: AMBER_SOFT, fontSize: 13, color: AMBER }}>
          <FontAwesomeIcon icon={faCircleExclamation} /> {hasP ? 'No Values section yet, so staff on this form can’t be placed.' : 'No Performance section yet, so staff on this form can’t be placed.'}
        </div>
      )}
    </div>
  );
}

const phoneBack: React.CSSProperties = {
  display: 'inline-flex', alignItems: 'center', gap: 8, minHeight: 44, padding: '0 8px 0 0', marginBottom: 4, border: 'none', background: 'none',
  color: '#475569', fontSize: 15, fontWeight: 600, fontFamily: 'inherit', cursor: 'pointer',
};
