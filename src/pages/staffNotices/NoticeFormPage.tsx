import { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCircleExclamation, faCircleInfo, faShieldHalved, faTriangleExclamation, faXmark } from '@fortawesome/free-solid-svg-icons';
import { fetchSettings } from '../../api/settings.js';
import { fetchDepartments } from '../../api/salary.js';
import {
  NOTICE_TEXT_MAX, NOTICE_TITLE_MAX, SHOW_DAYS_DEFAULT, SHOW_DAYS_SETTING, conflictOf, createNotice, editNotice, fetchAudienceCount,
  fetchNotice, invalidateStaffNotices, noticeKey, postDraft, type Notice, type NoticeConflict, type NoticeInput,
} from '../../api/staffNotices.js';
import { ApiError } from '../../api/client.js';
import AttachmentPicker from '../../components/common/AttachmentPicker.js';
import { FormSwitch } from '../../components/common/FormRow.js';
import LoadingSpinner from '../../components/common/LoadingSpinner.js';
import { TEACHER_CONTENT_TOP } from '../../components/common/TeacherTopBar.js';
import { useToast } from '../../components/common/Toast.js';
import { useGoBack } from '../../hooks/useGoBack.js';
import { useFailedLoad } from '../../hooks/useFailedLoad.js';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import { useDiscardConfirm } from '../../hooks/useDiscardConfirm.js';
import { DRAFT_CHANGED, useKeptDraft } from '../../hooks/useKeptDraft.js';
import { useWarnOnUnload } from '../../hooks/useWarnOnUnload.js';
import StaffNoteBand from '../../components/common/StaffNoteBand.js';
import { myDraftKey, readDraft } from '../../utils/formDrafts.js';
import { todayInMalaysia } from '../../utils/malaysiaDate.js';
import AudienceField, { someStaffEmpty as isAudienceEmpty } from './AudienceField.js';
import { branchesFrom } from '../branches/useBranch.js';
import { sendingLabel } from '../../components/common/privateFiles.js';
import { STAFF_H1 } from '../../components/common/staffTheme.js';
import { ADMIN_THEME, STAFF_THEME, StateCard, type NoticeTheme } from './NoticeParts.js';
import {
  TEXT_COUNTER_FROM, TITLE_COUNTER_FROM, counterLabel, dateLabel, dateTimeLabel, defaultShowUntil, effectiveLabel, formProblem, noticeAttachmentRules, plural,
} from './noticeDisplay.js';

// New notice / Edit notice (design spec F) — the staff app's page and HRMS → Staff notices share it (`admin`).
// Nothing typed is ever cut or changed: the reason is said above the button (grey while something is still missing,
// red when it's wrong) and Post / Save stay off. Two people editing at once: the later save gets 409 — the form says who
// changed it and when, takes the latest version's state but keeps what was typed, and offers "Save anyway" or "Use
// their version". The server checks every rule again. Every notice is an Announcement (ADR 0075): no category field.
// In the staff app, a half-written notice is kept until the page reloads (ADR 0091), tied to the notice's version; HRMS
// keeps no drafts.

const EMPTY_AUDIENCE: NoticeInput['audience'] = { everyone: true, branchIds: [], departmentIds: [] };
const inputOf = (n: Notice): NoticeInput => ({
  title: n.title, body: n.body, pinned: !!n.pinnedFlag, asksConfirm: n.asksConfirm, showUntil: n.showUntil, effectiveFrom: n.effectiveFrom,
  audience: n.audience ?? EMPTY_AUDIENCE,
});
/** Same fields and values (both built by inputOf / the new-notice literal, so in the same order). */
const sameInput = (a: NoticeInput, b: NoticeInput) => JSON.stringify(a) === JSON.stringify(b);
/** What a half-written notice keeps: the fields, the files picked, the saved files kept, and the reconfirm choice. */
interface KeptNotice { f: NoticeInput; files: File[]; keep: string[]; reconfirm: boolean }
const prefersLessMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export default function NoticeFormPage({ admin = false }: { admin?: boolean }) {
  const { id = '', noticeId } = useParams<{ id: string; noticeId?: string }>();
  const base = admin ? '/hr/staff-notices' : `/teachers/${id}/notices`;
  const t = admin ? ADMIN_THEME : STAFF_THEME;
  const { isMobile } = useIsMobile();
  // The staff app reads the notice afresh on opening: a kept draft is checked against its version, and a cached copy
  // could be older than a change made meanwhile.
  const existing = useQuery({ queryKey: noticeKey(noticeId ?? ''), queryFn: () => fetchNotice(noticeId!), enabled: !!noticeId, retry: false, refetchOnMount: admin ? true : 'always' });
  const settings = useQuery({ queryKey: ['settings'], queryFn: fetchSettings });
  const settingsLoad = useFailedLoad(settings);
  const [openedAt] = useState(() => Date.now());
  const fresh = admin || !noticeId || existing.dataUpdatedAt >= openedAt || existing.isError;
  // Ready on data, not status: a failed refetch of either never unmounts a half-typed form.
  const ready = (!noticeId || existing.data !== undefined) && settings.data !== undefined && fresh;
  return (
    <div style={{
      paddingTop: admin ? 28 : isMobile ? TEACHER_CONTENT_TOP : 28, paddingLeft: isMobile ? 16 : 32, paddingRight: isMobile ? 16 : 32, paddingBottom: 48,
      // The staff app's violet wash shows through; HRMS keeps its grey.
      minHeight: '100vh', fontFamily: admin ? undefined : 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif', color: t.text, background: admin ? '#f8fafc' : undefined,
    }}>
      <div style={{ maxWidth: 640, margin: '0 auto' }}>
        <h1 style={admin
          ? { margin: '0 0 20px', fontSize: 24, fontWeight: 800, color: '#334155', letterSpacing: '-0.02em' }
          : { ...STAFF_H1, margin: '0 0 20px' }}>
          {!noticeId ? 'New notice' : 'Edit notice'}
        </h1>
        {noticeId && existing.isError && !existing.data ? <StateCard t={t} title="This notice isn’t available." body="It may have been deleted." />
          : settingsLoad.failed ? <StateCard t={t} tone="error" title="Couldn’t load the form." action={{ label: 'Retry', onClick: settingsLoad.retry, busy: settingsLoad.retrying }} />
          : !ready ? <LoadingSpinner />
          : <NoticeForm key={noticeId ?? 'new'} admin={admin} t={t} base={base} notice={existing.data ?? null}
              draftKey={admin ? null : myDraftKey(id, 'notice', noticeId ?? 'new')}
              showDays={Number((settings.data as Record<string, unknown>)?.[SHOW_DAYS_SETTING]) || SHOW_DAYS_DEFAULT}
              branches={branchesFrom(settings.data as Record<string, unknown>)} />}
      </div>
    </div>
  );
}

function NoticeForm({ admin, t, base, notice, draftKey, showDays, branches }: {
  /** HRMS → Staff notices; else the staff app. */
  admin: boolean;
  t: NoticeTheme; base: string; notice: Notice | null;
  /** The staff app's draft key; null in HRMS (no drafts kept). */
  draftKey: string | null;
  showDays: number; branches: { id: string; name: string }[];
}) {
  const qc = useQueryClient();
  const { showToast } = useToast();
  const goBack = useGoBack(base);
  const { isMobile } = useIsMobile();
  const today = todayInMalaysia();
  const departments = useQuery({ queryKey: ['departments'], queryFn: fetchDepartments });
  const banner = useRef<HTMLDivElement>(null);

  /** The version on the server the form is working from — moved on after each save, and to the latest on a clash. */
  const [started, setStarted] = useState<Notice | null>(notice);
  // A new notice: not asking to confirm, shown for the school's default days.
  const [blank] = useState<NoticeInput>(() => ({
    title: '', body: '', audience: EMPTY_AUDIENCE, pinned: false, asksConfirm: false, showUntil: defaultShowUntil(new Date(), showDays), effectiveFrom: null,
  }));
  const versionOf = (n: Notice | null) => (n ? String(n.version) : null);
  const [opened] = useState(() => (draftKey ? readDraft<KeptNotice>(draftKey, versionOf(notice)) : null));
  const restored = opened && 'value' in opened ? opened.value : undefined;
  /** A kept draft was dropped because the notice changed meanwhile — said on this opening only (BR-DRAFT-11). */
  const draftChanged = !!opened && 'changed' in opened;
  const [f, setF] = useState<NoticeInput>(() => restored?.f ?? (notice ? inputOf(notice) : blank));
  const [keep, setKeep] = useState<string[]>(() => restored?.keep ?? notice?.attachments.map(a => a.id) ?? []);
  const [files, setFiles] = useState<File[]>(() => restored?.files ?? []);
  const [reconfirm, setReconfirm] = useState(() => restored?.reconfirm ?? false);
  // The Effective from field holds a part-typed date (the input reports no value then) — Save stays off with the reason.
  const [effectiveUnfinished, setEffectiveUnfinished] = useState(false);
  const effectiveInput = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<'post' | 'save' | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [conflict, setConflict] = useState<(NoticeConflict & { before: Notice | null }) | null>(null);
  const [showTheirs, setShowTheirs] = useState(false);
  const [gone, setGone] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const savedFiles = started?.attachments.map(a => a.id) ?? [];
  const unsaved = !sameInput(f, started ? inputOf(started) : blank) || files.length > 0
    || keep.length !== savedFiles.length || keep.some(x => !savedFiles.includes(x));
  const keepsDraft = draftKey !== null;
  useWarnOnUnload(keepsDraft && unsaved);
  const { settled } = useKeptDraft(draftKey ?? '', { f, files, keep, reconfirm } satisfies KeptNotice, keepsDraft && unsaved, versionOf(started));
  const { askDiscard, dialog } = useDiscardConfirm();
  const cancel = () => (keepsDraft
    ? askDiscard({ unsaved, savedName: started?.title ?? null, onDiscard: () => { settled(); goBack(); } })
    : goBack());
  const set = (patch: Partial<NoticeInput>) => setF(cur => ({ ...cur, ...patch }));
  const setAudience = (patch: Partial<NoticeInput['audience']>) => setF(cur => ({ ...cur, audience: { ...cur.audience, ...patch } }));
  useEffect(() => { setSaveError(null); }, [f]);
  // A banner that appears after pressing Save at the bottom is brought into view (the page scrolls in the layout's box).
  useEffect(() => {
    if (conflict || gone) banner.current?.scrollIntoView({ block: 'start', behavior: prefersLessMotion() ? 'auto' : 'smooth' });
  }, [conflict, gone]);

  const status = started?.status ?? 'DRAFT';
  const posted = status !== 'DRAFT';
  const live = status === 'POSTED';
  const confirmedNow = started?.counts?.confirmed ?? 0;
  const someone = (started?.counts?.seen ?? 0) > 0 || confirmedNow > 0;
  const switchedOn = live && f.asksConfirm && !started?.asksConfirm;
  const switchedOff = live && !f.asksConfirm && !!started?.asksConfirm;
  const choosing = live && f.asksConfirm && !!started?.asksConfirm && someone;
  const setUntil = (showUntil: string | null) => set({ showUntil });

  // The live "12 staff". While it recounts, the old number shows dimmed — but doesn't decide anything.
  const someStaffEmpty = isAudienceEmpty(f.audience);
  const count = useQuery({
    queryKey: ['staff-notices', 'audience-count', JSON.stringify(f.audience)], queryFn: () => fetchAudienceCount(f.audience),
    placeholderData: prev => prev, enabled: !someStaffEmpty,
  });
  const audienceCount = count.isPlaceholderData ? null : count.data?.count ?? null;

  // The server checks Show until on posting and whenever it changed (a typo fix on a past notice keeps its date).
  const dateChanged = !started || f.showUntil !== started.showUntil;
  const postProblem = formProblem(f, { forPosting: true, audienceCount: someStaffEmpty ? null : audienceCount, today, checkDate: !posted || dateChanged, effectiveUnfinished });
  const draftProblem = formProblem(f, { forPosting: false, audienceCount: null, today, checkDate: dateChanged, effectiveUnfinished });
  const problem = gone ? null : postProblem;
  const dateWrong = !!f.showUntil && f.showUntil < today && (!posted || dateChanged);

  async function save(action: 'post' | 'draft', overVersion?: number) {
    // A part-typed Effective from (12/__/____) reads as '' and, in Chrome, fires no change — never send it as "no date".
    if (effectiveInput.current?.validity.badInput) { setEffectiveUnfinished(true); effectiveInput.current.focus(); return; }
    setBusy(action === 'post' ? 'post' : 'save'); setProgress(null); setSaveError(null);
    try {
      const onProgress = files.length ? (p: number) => setProgress(p) : undefined;
      if (!started) {
        await createNotice(f, action, files, onProgress);
        showToast(action === 'post' ? 'Notice posted' : 'Draft saved');
      } else {
        const version = overVersion ?? started.version;
        await editNotice(started.id, f, { version, keepAttachmentIds: keep, reconfirm: choosing && reconfirm }, files, onProgress);
        // The edit raised the version: the form now works from that one, so a refused post can be tried again.
        const saved = await fetchNotice(started.id);
        setStarted(saved); setKeep(saved.attachments.map(a => a.id)); setFiles([]);
        if (!posted && action === 'post') await postDraft(saved.id, saved.version);
        showToast(!posted && action === 'post' ? 'Notice posted' : !posted ? 'Draft saved' : 'Saved');
      }
      settled();
      void invalidateStaffNotices(qc);
      goBack();
    } catch (e) {
      const c = conflictOf(e);
      if (c) {
        // Keep what was typed; take the latest version's state (status, confirmation, counts, files) to save against.
        setConflict({ ...c, before: started }); setShowTheirs(false);
        setStarted(c.notice); setKeep(k => [...new Set([...k.filter(x => c.notice.attachments.some(a => a.id === x)), ...newIds(started, c.notice)])]);
      } else if (e instanceof ApiError && e.status === 404 && started) setGone(true);
      else setSaveError(e instanceof Error ? e.message : 'Couldn’t save the notice.');
    } finally { setBusy(null); setProgress(null); }
  }

  const useTheirs = () => {
    if (!conflict) return;
    setF(inputOf(conflict.notice)); setEffectiveUnfinished(false); setKeep(conflict.notice.attachments.map(a => a.id)); setFiles([]); setConflict(null);
  };

  const label: React.CSSProperties = { display: 'block', fontSize: 13, fontWeight: 700, color: '#334155', marginBottom: 6 };
  const field: React.CSSProperties = {
    width: '100%', boxSizing: 'border-box', padding: '10px 12px', borderRadius: 10, border: '1px solid #cbd5e1', background: '#fff',
    fontSize: isMobile ? 16 : 14, fontFamily: 'inherit', color: '#0f172a',
  };
  const counter = (text: string | null) => text && <div style={{ fontSize: 12, color: '#64748b', textAlign: 'right', marginTop: 4, fontVariantNumeric: 'tabular-nums' }}>{text}</div>;
  const primaryLabel = !posted ? 'Post' : switchedOn ? 'Save and ask everyone' : choosing && reconfirm ? 'Save and ask again' : 'Save';
  const primaryOff = !!busy || gone || !!postProblem;
  const keptFiles = started?.attachments.filter(a => keep.includes(a.id)) ?? [];
  const bannerStyle: React.CSSProperties = { scrollMarginTop: `calc(${TEACHER_CONTENT_TOP} + 8px)`, padding: '12px 14px', borderRadius: 12, fontSize: 14, lineHeight: 1.5 };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {conflict && (
        <div ref={banner} role="alert" style={{ ...bannerStyle, background: '#fffbeb', border: '1px solid #fcd34d', color: '#78350f' }}>
          <FontAwesomeIcon icon={faTriangleExclamation} style={{ marginRight: 6 }} />
          <strong>{conflict.updatedByName ? `${conflict.updatedByName} changed this notice on ${dateTimeLabel(conflict.updatedAt)}.` : 'Someone else changed this notice while you were editing.'}</strong>{' '}
          {changedParts(conflict.before, conflict.notice)} Your changes aren’t saved yet.
          <div><button type="button" onClick={() => setShowTheirs(s => !s)} style={linkBtn('#92400e')}>{showTheirs ? 'Hide their version' : 'Show their version'}</button></div>
          {showTheirs && (
            <div style={{ marginTop: 8, padding: 10, borderRadius: 8, background: '#fff', color: '#334155' }}>
              <div style={{ fontWeight: 700 }}>{conflict.notice.title}</div>
              <div style={{ whiteSpace: 'pre-wrap', marginTop: 4, fontSize: 13 }}>{conflict.notice.body}</div>
              <div style={{ marginTop: 4, fontSize: 12, color: '#64748b' }}>
                {[conflict.notice.showUntil ? `Until ${dateLabel(conflict.notice.showUntil)}` : 'No end date', conflict.notice.effectiveFrom && effectiveLabel(conflict.notice.effectiveFrom)].filter(Boolean).join(' · ')}
              </div>
            </div>
          )}
        </div>
      )}
      {gone && <div ref={banner} role="alert" style={{ ...bannerStyle, background: '#fef2f2', border: '1px solid #fecaca', color: '#991b1b' }}>This notice was deleted while you were editing.</div>}
      {/* The newer, more specific band wins: never two stacked. */}
      {draftChanged && !conflict && !gone && <StaffNoteBand onPage>{DRAFT_CHANGED}</StaffNoteBand>}

      <div>
        <label htmlFor="notice-title" style={label}>Title</label>
        <input id="notice-title" style={field} value={f.title} onChange={e => set({ title: e.target.value })} />
        {counter(counterLabel(f.title.trim().length, NOTICE_TITLE_MAX, TITLE_COUNTER_FROM))}
      </div>
      <div>
        <label htmlFor="notice-text" style={label}>Text</label>
        <textarea id="notice-text" style={{ ...field, minHeight: 160, resize: 'vertical', lineHeight: 1.5 }} value={f.body} onChange={e => set({ body: e.target.value })} />
        {counter(counterLabel(f.body.length, NOTICE_TEXT_MAX, TEXT_COUNTER_FROM))}
      </div>
      <div>
        <span style={label}>Photos and PDFs (optional)</span>
        {keptFiles.length > 0 && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 8 }}>
            {keptFiles.map(a => (
              <span key={a.id} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, maxWidth: '100%', padding: '4px 4px 4px 10px', borderRadius: 999, background: '#f1f5f9', fontSize: 13 }}>
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{a.name}</span>
                <button type="button" aria-label={`Remove ${a.name}`} onClick={() => setKeep(k => k.filter(x => x !== a.id))} style={{
                  width: 32, height: 32, border: 'none', borderRadius: '50%', background: '#e2e8f0', color: '#334155', cursor: 'pointer',
                }}><FontAwesomeIcon icon={faXmark} /></button>
              </span>
            ))}
          </div>
        )}
        <AttachmentPicker files={files} onChange={setFiles} rules={noticeAttachmentRules(keep.length)} theme={{ accent: t.accent, muted: t.muted, border: '#cbd5e1' }} disabled={!!busy} addLabel="Add photos or documents" />
      </div>

      <AudienceField idPrefix="notice" accent={t.accent} tone={admin ? 'default' : 'staff'} labelStyle={label} audience={f.audience} onChange={setAudience}
        branches={branches} departments={departments.data ?? []}
        count={{ value: count.data?.count ?? null, stale: count.isPlaceholderData, fetching: count.isFetching }} />

      <div style={{ borderTop: '1px solid #e2e8f0', paddingTop: 16, display: 'flex', flexDirection: 'column', gap: 14 }}>
        <FormSwitch accent={t.accent} trailing={isMobile} look={admin ? undefined : 'staff'} on={f.pinned} onChange={v => set({ pinned: v })} title="Pin to the top" hint="Above other notices until unpinned or it ends." />
        <FormSwitch accent={t.accent} trailing={isMobile} look={admin ? undefined : 'staff'} on={f.asksConfirm} onChange={v => set({ asksConfirm: v })} title="Ask staff to confirm"
          hint={switchedOff ? `Stops asking. The ${plural(confirmedNow, 'confirmation')} stay in History.` : 'Staff tap “I’ve read this”. You see who hasn’t.'} />
        {/* Optional; any real day, past included (BR-NB-143, 144). Shown to staff only — it moves nothing (147). */}
        <div>
          <label htmlFor="notice-effective" style={label}>Effective from (optional)</label>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <input id="notice-effective" ref={effectiveInput} type="date" value={f.effectiveFrom ?? ''}
              aria-invalid={effectiveUnfinished || undefined} aria-describedby={effectiveUnfinished ? 'notice-effective-error' : undefined}
              onChange={e => { setEffectiveUnfinished(e.target.validity.badInput); set({ effectiveFrom: e.target.value || null }); }}
              // Typing part of a date changes nothing Chrome reports, so the field is read again on leaving it.
              onBlur={e => setEffectiveUnfinished(e.target.validity.badInput)}
              style={{ ...field, width: 'auto', ...(effectiveUnfinished ? { border: '1px solid #b91c1c' } : {}) }} />
            {(f.effectiveFrom !== null || effectiveUnfinished) && (
              <button type="button" onClick={() => {
                // A part-typed date isn't in the state, so the field itself is emptied too.
                if (effectiveInput.current) effectiveInput.current.value = '';
                setEffectiveUnfinished(false); set({ effectiveFrom: null });
              }} aria-label="Clear Effective from" style={linkBtn(t.accent)}>Clear</button>
            )}
          </div>
          {effectiveUnfinished && <div id="notice-effective-error" style={{ marginTop: 6, fontSize: 12.5, color: '#b91c1c', lineHeight: 1.5 }}>Choose a valid Effective from date.</div>}
        </div>
        <div>
          <label htmlFor="notice-until" style={label}>Show until</label>
          {f.showUntil === null ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, fontSize: 14, color: '#334155' }}>
              No end date
              <button type="button" onClick={() => setUntil(defaultShowUntil(new Date(), showDays))} style={linkBtn(t.accent)}>Set a date</button>
            </div>
          ) : (
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <input id="notice-until" type="date" min={today} value={f.showUntil} onChange={e => setUntil(e.target.value || null)} style={{ ...field, width: 'auto' }} />
              <button type="button" onClick={() => setUntil(null)} style={linkBtn(t.accent)}>Clear</button>
            </div>
          )}
          <div style={{ marginTop: 6, fontSize: 12.5, color: dateWrong ? '#b91c1c' : '#475569', lineHeight: 1.5 }}>
            {dateWrong ? 'Show until can’t be before today.'
              : f.showUntil === null ? 'No end date — it stays until withdrawn.'
              : f.asksConfirm ? <><FontAwesomeIcon icon={faCircleInfo} /> After {dateLabel(f.showUntil)} it stops asking and moves to Past notices. For a lasting policy, clear the date.</>
              : 'Then it moves to Past notices.'}
          </div>
        </div>
      </div>

      <div style={{ padding: '12px 14px', borderRadius: 12, background: '#f8fafc', border: '1px solid #e2e8f0', fontSize: 13, color: '#475569', lineHeight: 1.5 }}>
        <div><FontAwesomeIcon icon={faShieldHalved} style={{ marginRight: 6 }} />Everyone in the audience can read this. Leave out children’s personal details and staff pay, health or discipline. Photos showing children only with parents’ consent for staff use.</div>
        <div style={{ marginTop: 6 }}><FontAwesomeIcon icon={faCircleInfo} style={{ marginRight: 6 }} />Staff see it when they open the app — call or WhatsApp if urgent.</div>
      </div>

      {choosing && (
        <fieldset style={{ border: 'none', margin: 0, padding: 0 }}>
          <legend style={label}>When you save</legend>
          {[
            { v: false, title: `Keep the ${plural(confirmedNow, 'confirmation')}`, hint: 'For a small fix. Nobody is told.' },
            { v: true, title: 'Ask everyone to confirm again', hint: `Clears Seen and Confirmed. All ${started?.counts?.total ?? 0} staff get “Updated notice”.` },
          ].map(o => (
            <label key={String(o.v)} style={{ display: 'flex', gap: 10, alignItems: 'flex-start', minHeight: 44, padding: '6px 0', cursor: 'pointer' }}>
              <input type="radio" name="reconfirm" checked={reconfirm === o.v} onChange={() => setReconfirm(o.v)} style={{ marginTop: 3, accentColor: t.accent }} />
              <span><span style={{ display: 'block', fontSize: 14, fontWeight: 600, color: '#334155' }}>{o.title}</span><span style={{ display: 'block', fontSize: 12.5, color: '#64748b' }}>{o.hint}</span></span>
            </label>
          ))}
        </fieldset>
      )}
      {switchedOn && (
        <div style={{ padding: '12px 14px', borderRadius: 12, background: '#fffbeb', border: '1px solid #fcd34d', color: '#78350f', fontSize: 14 }}>
          <strong>Everyone will be asked to confirm.</strong> Seen is cleared and all {started?.counts?.total ?? 0} staff get “Updated notice”.
        </div>
      )}

      {(saveError || problem) && (
        <div role="status" style={{ fontSize: 13, fontWeight: 600, color: saveError || problem?.tone === 'wrong' ? '#b91c1c' : '#64748b' }}>
          <FontAwesomeIcon icon={saveError || problem?.tone === 'wrong' ? faCircleExclamation : faCircleInfo} /> {saveError ?? problem?.text}
        </div>
      )}

      <div style={{ display: 'flex', flexDirection: isMobile ? 'column' : 'row-reverse', gap: isMobile ? 4 : 10, alignItems: isMobile ? 'stretch' : 'center' }}>
        <button type="button" disabled={primaryOff} onClick={() => void save(posted ? 'draft' : 'post', conflict?.notice.version)} style={{
          minHeight: 48, padding: '0 22px', border: 'none', borderRadius: 12, background: t.accent, color: '#fff', fontSize: 16, fontWeight: 700,
          fontFamily: 'inherit', cursor: primaryOff ? 'default' : 'pointer', opacity: primaryOff ? 0.5 : 1,
        }}>{busy === 'post' || (busy === 'save' && posted) ? sendingLabel(true, progress, primaryLabel) : conflict ? 'Save anyway' : primaryLabel}</button>
        {!posted && (
          <button type="button" disabled={!!busy || gone || !!draftProblem} onClick={() => void save('draft', conflict?.notice.version)} style={{
            minHeight: 44, padding: '0 16px', border: isMobile ? 'none' : `1px solid ${t.border}`, borderRadius: 10, background: isMobile ? 'transparent' : '#fff',
            color: t.accent, fontSize: 15, fontWeight: 700, fontFamily: 'inherit', cursor: busy || draftProblem ? 'default' : 'pointer', opacity: busy || gone || draftProblem ? 0.5 : 1,
          }}>{busy === 'save' ? 'Saving…' : 'Save draft'}</button>
        )}
        {conflict && <button type="button" onClick={useTheirs} style={linkBtn('#475569')}>Use their version</button>}
        {!isMobile && <button type="button" onClick={cancel} style={{ ...linkBtn('#475569'), marginRight: 'auto' }}>Cancel</button>}
      </div>
      {dialog}
    </div>
  );
}

/** Attachments the other person added — kept, so "Save anyway" doesn't silently drop them. */
function newIds(before: Notice | null, after: Notice): string[] {
  const had = new Set((before?.attachments ?? []).map(a => a.id));
  return after.attachments.filter(a => !had.has(a.id)).map(a => a.id);
}

/** "They changed the text and Show until." — comparing what the form started from with the latest version. */
function changedParts(before: Notice | null, after: Notice): string {
  if (!before) return '';
  const files = (n: Notice) => n.attachments.map(a => a.id).sort().join(',');
  const parts = [
    before.title !== after.title && 'the title', before.body !== after.body && 'the text',
    JSON.stringify(before.audience) !== JSON.stringify(after.audience) && 'who it’s for',
    before.showUntil !== after.showUntil && 'Show until', before.effectiveFrom !== after.effectiveFrom && 'Effective from',
    before.asksConfirm !== after.asksConfirm && 'the confirmation',
    before.pinnedFlag !== after.pinnedFlag && 'the pin', files(before) !== files(after) && 'the attachments', before.status !== after.status && 'its status',
  ].filter((p): p is string => !!p);
  if (!parts.length) return '';
  const list = parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
  return `They changed ${list}.`;
}

const linkBtn = (color: string): React.CSSProperties => ({
  minHeight: 44, padding: '0 4px', border: 'none', background: 'transparent', color, fontSize: 14, fontWeight: 700, fontFamily: 'inherit', cursor: 'pointer',
});
