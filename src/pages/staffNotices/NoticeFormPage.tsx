import { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faArrowUpRightFromSquare, faChevronDown, faCircleExclamation, faCircleInfo, faShieldHalved, faTriangleExclamation, faUsers, faXmark,
} from '@fortawesome/free-solid-svg-icons';
import { fetchSettings } from '../../api/settings.js';
import { fetchNoticeCategories, noticeCategoriesKey, type NoticeCategory } from '../../api/staffNoticeCategories.js';
import { fetchDepartments } from '../../api/salary.js';
import {
  NOTICE_TEXT_MAX, NOTICE_TITLE_MAX, SHOW_DAYS_DEFAULT, SHOW_DAYS_SETTING, conflictOf, createNotice, editNotice, fetchAudienceCount,
  fetchNotice, invalidateStaffNotices, noticeKey, postDraft, type Notice, type NoticeConflict, type NoticeInput,
} from '../../api/staffNotices.js';
import { ApiError } from '../../api/client.js';
import AttachmentPicker from '../../components/common/AttachmentPicker.js';
import { FormSwitch } from '../../components/common/FormRow.js';
import LoadingSpinner from '../../components/common/LoadingSpinner.js';
import MultiSearchSelect from '../../components/common/MultiSearchSelect.js';
import SegmentedControl from '../../components/common/SegmentedControl.js';
import { TEACHER_CONTENT_TOP } from '../../components/common/TeacherTopBar.js';
import { useToast } from '../../components/common/Toast.js';
import { useGoBack } from '../../hooks/useGoBack.js';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import { todayInMalaysia } from '../../utils/malaysiaDate.js';
import { SR_ONLY } from '../../utils/srOnly.js';
import { useCanOpenSettingsPath } from '../settings/useSettingsAccess.js';
import CategoryTile from './CategoryTile.js';
import { branchesFrom } from '../branches/useBranch.js';
import { sendingLabel } from '../facilities/facilityDisplay.js';
import { ADMIN_THEME, STAFF_THEME, StateCard, type NoticeTheme } from './NoticeParts.js';
import {
  TEXT_COUNTER_FROM, TITLE_COUNTER_FROM, counterLabel, dateLabel, dateTimeLabel, defaultShowUntil, formProblem, noticeAttachmentRules, plural,
  changesOnlyCategory, startsWithLabel,
} from './noticeDisplay.js';

// New notice / Edit notice (design spec F) — the staff app's page and HRMS → Staff notices share it (`admin`).
// Nothing typed is ever cut or changed: the reason is said above the button (grey while something is still missing,
// red when it's wrong) and Post / Save stay off. Two people editing at once: the later save gets 409 — the form says who
// changed it and when, takes the latest version's state but keeps what was typed, and offers "Save anyway" or "Use
// their version". The server checks every rule again.

const EMPTY_AUDIENCE: NoticeInput['audience'] = { everyone: true, branchIds: [], departmentIds: [] };
const inputOf = (n: Notice): NoticeInput => ({
  title: n.title, body: n.body, pinned: !!n.pinnedFlag, asksConfirm: n.asksConfirm, showUntil: n.showUntil,
  audience: n.audience ?? EMPTY_AUDIENCE, categoryId: n.category.id,
});
/** What a category starts a new notice with (BR-NB-51): its confirm setting, and no end date or the school's default. */
const startingValues = (c: NoticeCategory | undefined, showDays: number): Pick<NoticeInput, 'asksConfirm' | 'showUntil'> => ({
  asksConfirm: !!c?.newNoticesAskConfirm, showUntil: c?.newNoticesNoEnd ? null : defaultShowUntil(new Date(), showDays),
});
const prefersLessMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export default function NoticeFormPage({ admin = false }: { admin?: boolean }) {
  const { id = '', noticeId } = useParams<{ id: string; noticeId?: string }>();
  const base = admin ? '/hr/staff-notices' : `/teachers/${id}/notices`;
  const t = admin ? ADMIN_THEME : STAFF_THEME;
  const { isMobile } = useIsMobile();
  const existing = useQuery({ queryKey: noticeKey(noticeId ?? ''), queryFn: () => fetchNotice(noticeId!), enabled: !!noticeId, retry: false });
  const settings = useQuery({ queryKey: ['settings'], queryFn: fetchSettings });
  // Refetched on return from Settings → Notice categories ("Manage categories" opens it in a new tab).
  const categories = useQuery({ queryKey: noticeCategoriesKey, queryFn: fetchNoticeCategories, refetchOnWindowFocus: 'always' });
  const ready = (!noticeId || existing.isSuccess) && settings.isSuccess && categories.isSuccess;
  return (
    <div style={{
      paddingTop: admin ? 28 : isMobile ? TEACHER_CONTENT_TOP : 28, paddingLeft: isMobile ? 16 : 32, paddingRight: isMobile ? 16 : 32, paddingBottom: 48,
      minHeight: '100vh', fontFamily: admin ? undefined : '"Nunito", "Segoe UI", Roboto, Arial, sans-serif', color: t.text, background: '#f8fafc',
    }}>
      <div style={{ maxWidth: 640, margin: '0 auto' }}>
        <h1 style={{ margin: '0 0 20px', paddingLeft: admin ? 0 : 4, fontSize: !admin && isMobile ? 30 : 24, fontWeight: 800, color: '#334155', letterSpacing: '-0.02em' }}>
          {!noticeId ? 'New notice' : 'Edit notice'}
        </h1>
        {noticeId && existing.isError ? <StateCard t={t} title="This notice isn’t available." body="It may have been deleted." />
          : settings.isError || (categories.isError && !categories.data) ? <StateCard t={t} title="Couldn’t load the form." action={{ label: 'Retry', onClick: () => { void settings.refetch(); void categories.refetch(); } }} />
          : !ready ? <LoadingSpinner />
          : <NoticeForm key={noticeId ?? 'new'} t={t} base={base} notice={existing.data ?? null}
              showDays={Number((settings.data as Record<string, unknown>)?.[SHOW_DAYS_SETTING]) || SHOW_DAYS_DEFAULT}
              branches={branchesFrom(settings.data as Record<string, unknown>)}
              categories={(categories.data?.categories ?? []).filter(c => c.builtIn !== 'SCHOOL_NEWS')} />}
      </div>
    </div>
  );
}

function NoticeForm({ t, base, notice, showDays, branches, categories }: {
  t: NoticeTheme; base: string; notice: Notice | null; showDays: number; branches: { id: string; name: string }[];
  /** The categories a notice may have, in list order (New students left out — BR-NB-50). */
  categories: NoticeCategory[];
}) {
  const qc = useQueryClient();
  const { showToast } = useToast();
  const goBack = useGoBack(base);
  const { isMobile } = useIsMobile();
  const today = todayInMalaysia();
  const departments = useQuery({ queryKey: ['departments'], queryFn: fetchDepartments });
  const banner = useRef<HTMLDivElement>(null);
  // Posting needs only "Post staff notices"; the categories page also needs its settings access — link only if it opens.
  const canManageCategories = useCanOpenSettingsPath(CATEGORIES_PATH).allowed;

  /** The version on the server the form is working from — moved on after each save, and to the latest on a clash. */
  const [started, setStarted] = useState<Notice | null>(notice);
  // A new notice starts on the default category, with its starting values (BR-NB-44 / 51).
  const [f, setF] = useState<NoticeInput>(() => {
    if (notice) return inputOf(notice);
    const start = categories.find(c => c.builtIn === 'DEFAULT') ?? categories[0];
    return { title: '', body: '', audience: EMPTY_AUDIENCE, pinned: false, categoryId: start?.id ?? '', ...startingValues(start, showDays) };
  });
  /** Set by hand — a category picked afterwards no longer changes it (new notices only). */
  const [confirmTouched, setConfirmTouched] = useState(false);
  const [untilTouched, setUntilTouched] = useState(false);
  const [keep, setKeep] = useState<string[]>(() => notice?.attachments.map(a => a.id) ?? []);
  const [files, setFiles] = useState<File[]>([]);
  const [reconfirm, setReconfirm] = useState(false);
  const [busy, setBusy] = useState<'post' | 'save' | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [conflict, setConflict] = useState<(NoticeConflict & { before: Notice | null }) | null>(null);
  const [showTheirs, setShowTheirs] = useState(false);
  const [gone, setGone] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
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
  // A change of category alone is an edit, but never asks staff again (BR-NB-54) — so no "When you save" choice.
  const onlyCategory = !!started && changesOnlyCategory(inputOf(started), f, files.length > 0 || keep.length !== started.attachments.length);
  const choosing = live && f.asksConfirm && !!started?.asksConfirm && someone && !onlyCategory;
  const category = categories.find(c => c.id === f.categoryId);
  const pickCategory = (id: string) => {
    const c = categories.find(x => x.id === id);
    const start = startingValues(c, showDays);
    set({
      categoryId: id,
      // Starting values follow the category on a new notice, unless that field was set by hand (BR-NB-51).
      ...(!started && !confirmTouched ? { asksConfirm: start.asksConfirm } : {}),
      ...(!started && !untilTouched ? { showUntil: start.showUntil } : {}),
    });
  };
  const setUntil = (showUntil: string | null) => { setUntilTouched(true); set({ showUntil }); };

  // The live "12 staff". While it recounts, the old number shows dimmed — but doesn't decide anything.
  const someStaffEmpty = !f.audience.everyone && !f.audience.branchIds.length && !f.audience.departmentIds.length;
  const count = useQuery({
    queryKey: ['staff-notices', 'audience-count', JSON.stringify(f.audience)], queryFn: () => fetchAudienceCount(f.audience),
    placeholderData: prev => prev, enabled: !someStaffEmpty,
  });
  const audienceCount = count.isPlaceholderData ? null : count.data?.count ?? null;

  // The server checks Show until on posting and whenever it changed (a typo fix on a past notice keeps its date).
  const dateChanged = !started || f.showUntil !== started.showUntil;
  // Deleted meanwhile (in another tab): say so under the field and keep Post / Save off until another is picked.
  const categoryGone = !category;
  const categoryProblem = categoryGone ? { tone: 'wrong' as const, text: CATEGORY_GONE } : null;
  const postProblem = categoryProblem ?? formProblem(f, { forPosting: true, audienceCount: someStaffEmpty ? null : audienceCount, today, checkDate: !posted || dateChanged });
  const draftProblem = categoryProblem ?? formProblem(f, { forPosting: false, audienceCount: null, today, checkDate: dateChanged });
  const problem = gone ? null : postProblem;
  const dateWrong = !!f.showUntil && f.showUntil < today && (!posted || dateChanged);

  async function save(action: 'post' | 'draft', overVersion?: number) {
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
      void invalidateStaffNotices(qc);
      goBack();
    } catch (e) {
      const c = conflictOf(e);
      if (c) {
        // Keep what was typed; take the latest version's state (status, confirmation, counts, files) to save against.
        setConflict({ ...c, before: started }); setShowTheirs(false);
        setStarted(c.notice); setKeep(k => [...new Set([...k.filter(x => c.notice.attachments.some(a => a.id === x)), ...newIds(started, c.notice)])]);
      } else if (e instanceof ApiError && e.status === 404 && started) setGone(true);
      else {
        // A 400 may mean the chosen category was deleted meanwhile: reload the list so the "deleted" state takes over
        // (refetch-on-focus never fires while the poster stays on the page).
        if (e instanceof ApiError && e.status === 400) void qc.invalidateQueries({ queryKey: noticeCategoriesKey });
        setSaveError(e instanceof Error ? e.message : 'Couldn’t save the notice.');
      }
    } finally { setBusy(null); setProgress(null); }
  }

  const useTheirs = () => {
    if (!conflict) return;
    setF(inputOf(conflict.notice)); setKeep(conflict.notice.attachments.map(a => a.id)); setFiles([]); setConflict(null);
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
              <div style={{ marginTop: 4, fontSize: 12, color: '#64748b' }}>{conflict.notice.showUntil ? `Until ${dateLabel(conflict.notice.showUntil)}` : 'No end date'}</div>
            </div>
          )}
        </div>
      )}
      {gone && <div ref={banner} role="alert" style={{ ...bannerStyle, background: '#fef2f2', border: '1px solid #fecaca', color: '#991b1b' }}>This notice was deleted while you were editing.</div>}

      <div>
        <label htmlFor="notice-title" style={label}>Title</label>
        <input id="notice-title" style={field} value={f.title} onChange={e => set({ title: e.target.value })} />
        {counter(counterLabel(f.title.trim().length, NOTICE_TITLE_MAX, TITLE_COUNTER_FROM))}
      </div>
      <div>
        <label htmlFor="notice-category" style={label}>Category</label>
        <span className="frame" style={{
          display: 'flex', alignItems: 'center', gap: 10, height: isMobile ? 44 : 40, padding: '0 12px', boxSizing: 'border-box',
          borderRadius: 10, border: `1px solid ${categoryGone ? '#b91c1c' : '#e2e8f0'}`, background: '#fff',
        }}>
          {category && <CategoryTile color={category.color} icon={category.icon} />}
          <select id="notice-category" className="in-frame" value={category ? f.categoryId : ''} onChange={e => pickCategory(e.target.value)}
            aria-invalid={categoryGone || undefined} aria-describedby={categoryGone ? 'notice-category-gone' : undefined} style={{
              flex: 1, minWidth: 0, height: '100%', border: 'none', background: 'transparent', appearance: 'none', cursor: 'pointer',
              fontSize: isMobile ? 16 : 14, fontFamily: 'inherit', color: '#0f172a',
            }}>
            {categoryGone && <option value="" disabled>Choose a category</option>}
            {categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <FontAwesomeIcon icon={faChevronDown} aria-hidden style={{ fontSize: 12, color: '#64748b', pointerEvents: 'none' }} />
        </span>
        {categoryGone
          ? <div id="notice-category-gone" role="alert" style={{ marginTop: 6, fontSize: 12, fontWeight: 600, color: '#b91c1c' }}><FontAwesomeIcon icon={faCircleExclamation} /> {CATEGORY_GONE}</div>
          : !started && startsWithLabel(category) && <div style={{ marginTop: 6, fontSize: 12, color: '#64748b' }}>{startsWithLabel(category)}</div>}
        {/* A new tab: leaving would lose the form. */}
        {canManageCategories && (
          <a href={CATEGORIES_PATH} target="_blank" rel="noopener noreferrer" style={{
            display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: isMobile ? 44 : 28, marginTop: isMobile ? 4 : 6,
            fontSize: 13, fontWeight: 600, color: t.accent, textDecoration: 'none',
          }}>
            Manage categories <FontAwesomeIcon icon={faArrowUpRightFromSquare} aria-hidden style={{ fontSize: 10 }} />
            <span style={SR_ONLY}>(opens in a new tab)</span>
          </a>
        )}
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
        <AttachmentPicker files={files} onChange={setFiles} rules={noticeAttachmentRules(keep.length)} theme={{ accent: t.accent, muted: t.muted, border: '#cbd5e1' }} disabled={!!busy} />
      </div>

      <div>
        <span style={label}>Who it’s for</span>
        <SegmentedControl ariaLabel="Who it’s for" accent={t.accent} value={f.audience.everyone ? 'all' : 'some'}
          segments={[{ key: 'all', label: 'Everyone' }, { key: 'some', label: 'Some staff' }]}
          onChange={k => setAudience({ everyone: k === 'all' })} />
        {!f.audience.everyone && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 10 }}>
            {branches.length > 1 && (
              <div>
                <label htmlFor="notice-branches" style={{ ...label, fontWeight: 600 }}>Branches</label>
                {/* "Any branch" only once a department is picked — before that it would read as everyone. */}
                <MultiSearchSelect id="notice-branches" accent={t.accent} placeholder={f.audience.departmentIds.length ? 'Any branch' : 'Choose branches'}
                  values={f.audience.branchIds} options={branches.map(b => ({ value: b.id, label: b.name }))} onChange={v => setAudience({ branchIds: v })} />
              </div>
            )}
            <div>
              <label htmlFor="notice-depts" style={{ ...label, fontWeight: 600 }}>Departments</label>
              <MultiSearchSelect id="notice-depts" accent={t.accent} placeholder={f.audience.branchIds.length ? 'Any department' : 'Choose departments'}
                values={f.audience.departmentIds} options={(departments.data ?? []).map(d => ({ value: d.departmentId, label: d.name }))} onChange={v => setAudience({ departmentIds: v })} />
            </div>
            {someStaffEmpty && <div style={{ fontSize: 12, color: '#64748b' }}>Choose at least one branch or department.</div>}
          </div>
        )}
        {!someStaffEmpty && count.data && (count.data.count === 0 && !count.isPlaceholderData ? (
          <div style={{ marginTop: 8, fontSize: 13, fontWeight: 600, color: '#b91c1c' }}><FontAwesomeIcon icon={faCircleExclamation} /> No staff match. Choose another branch or department.</div>
        ) : (
          <div style={{ marginTop: 8, fontSize: 13, fontWeight: 600, color: '#475569', fontVariantNumeric: 'tabular-nums', opacity: count.isFetching ? 0.5 : 1 }}>
            <FontAwesomeIcon icon={faUsers} style={{ fontSize: 12 }} /> {count.data.count} staff
          </div>
        ))}
      </div>

      <div style={{ borderTop: '1px solid #e2e8f0', paddingTop: 16, display: 'flex', flexDirection: 'column', gap: 14 }}>
        <FormSwitch accent={t.accent} trailing={isMobile} on={f.pinned} onChange={v => set({ pinned: v })} title="Pin to the top" hint="Above other notices until unpinned or it ends." />
        <FormSwitch accent={t.accent} trailing={isMobile} on={f.asksConfirm} onChange={v => { setConfirmTouched(true); set({ asksConfirm: v }); }} title="Ask staff to confirm"
          hint={switchedOff ? `Stops asking. The ${plural(confirmedNow, 'confirmation')} stay in History.` : 'Staff tap “I’ve read this”. You see who hasn’t.'} />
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
        {!isMobile && <button type="button" onClick={goBack} style={{ ...linkBtn('#475569'), marginRight: 'auto' }}>Cancel</button>}
      </div>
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
    before.showUntil !== after.showUntil && 'Show until', before.asksConfirm !== after.asksConfirm && 'the confirmation',
    before.pinnedFlag !== after.pinnedFlag && 'the pin', files(before) !== files(after) && 'the attachments', before.status !== after.status && 'its status',
    before.category.id !== after.category.id && 'the category',
  ].filter((p): p is string => !!p);
  if (!parts.length) return '';
  const list = parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
  return `They changed ${list}.`;
}

const CATEGORY_GONE = 'That category was deleted. Choose another.';
const CATEGORIES_PATH = '/settings/notice-categories';

const linkBtn = (color: string): React.CSSProperties => ({
  minHeight: 44, padding: '0 4px', border: 'none', background: 'transparent', color, fontSize: 14, fontWeight: 700, fontFamily: 'inherit', cursor: 'pointer',
});
