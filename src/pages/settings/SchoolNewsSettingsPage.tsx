import { useState } from 'react';
import { useQuery, useQueryClient, useMutation } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCircleExclamation, faCircleInfo } from '@fortawesome/free-solid-svg-icons';
import { fetchSettings, patchSetting } from '../../api/settings.js';
import {
  ENROLMENT_NEWS_SETTING, NEWS_SHOW_DAYS_DEFAULT, NEWS_SHOW_DAYS_MAX, NEWS_SHOW_DAYS_MIN, NEWS_SHOW_DAYS_SETTING, enrolmentNewsOn,
} from '../../api/schoolNews.js';
import LoadingSpinner from '../../components/common/LoadingSpinner.js';
import { useToast } from '../../components/common/Toast.js';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import { daysProblem } from '../staffNotices/noticeDisplay.js';
import SettingsNote from './SettingsNote.js';

// Settings → Students → School news: whether a new enrolment is posted on every staff member's Home (and they're
// told) — on unless switched off — and how long each post shows on Home and the board (BR-NB-77; default 4 days).
// The switch saves at once; the days field has its own Save (UI-CONVENTIONS §5 "A number-of-days setting").

const C = { text: '#0f172a', sub: '#334155', muted: '#64748b', border: '#e2e8f0', accent: '#5a67d8', red: '#b91c1c' };

/** The saved period as days — the default when nothing valid is saved. */
function savedDays(stored: unknown): number {
  const n = Number(stored);
  return Number.isInteger(n) && n >= NEWS_SHOW_DAYS_MIN && n <= NEWS_SHOW_DAYS_MAX ? n : NEWS_SHOW_DAYS_DEFAULT;
}

export default function SchoolNewsSettingsPage() {
  const qc = useQueryClient();
  const { isMobile } = useIsMobile();
  const { data, isPending, isError, refetch } = useQuery({ queryKey: ['settings'], queryFn: fetchSettings });
  const settings = data as Record<string, unknown> | undefined;
  const on = enrolmentNewsOn(settings?.[ENROLMENT_NEWS_SETTING]);
  const save = useMutation({
    mutationFn: (next: boolean) => patchSetting(ENROLMENT_NEWS_SETTING, next),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['settings'] }),
  });

  if (isPending) return <div className="m-pad"><h1>School news</h1><LoadingSpinner /></div>;
  // Never show defaults as if they were saved — a failed load can't be edited (Save would overwrite the real values).
  // A failed refetch after a load keeps the form (and whatever is typed).
  if (isError && !data) return (
    <div className="m-pad">
      <h1>School news</h1>
      {/* One wrapper, so the settings column centres the message and Retry together. */}
      <div>
        <p style={{ fontSize: 14, color: C.text }}>Couldn’t load these settings.</p>
        <button type="button" onClick={() => void refetch()} style={{ minHeight: isMobile ? 44 : 36, padding: '0 16px', border: `1px solid ${C.border}`, borderRadius: 8, background: '#fff', color: C.accent, fontSize: 13, fontWeight: 600, fontFamily: 'inherit', cursor: 'pointer' }}>Retry</button>
      </div>
    </div>
  );
  return (
    <div className="m-pad">
      <h1>School news</h1>
      <SettingsNote>Posts share only the class and start date, never the child’s name. Whoever enrols a child can choose not to announce it. A first day more than 30 days ago isn’t announced unless they tick it.</SettingsNote>
      <div style={{ background: '#fff', border: `1px solid ${C.border}`, borderRadius: 12 }}>
        <label style={{ display: 'flex', alignItems: 'center', gap: 16, padding: 16, cursor: 'pointer' }}>
          <span style={{ flex: 1, minWidth: 0 }}>
            <span style={{ display: 'block', fontSize: 14, fontWeight: 600, color: C.text }}>Share new enrolments</span>
            <span style={{ display: 'block', marginTop: 2, fontSize: 13, color: C.muted }}>When a child is given a package, everyone on the staff sees it on Home and gets a notification.</span>
          </span>
          <input type="checkbox" role="switch" checked={on} disabled={save.isPending} aria-label="Share new enrolments"
            onChange={e => save.mutate(e.target.checked)} style={{ width: 20, height: 20, accentColor: C.accent, cursor: save.isPending ? 'default' : 'pointer' }} />
          <span style={{ width: 28, fontSize: 13, fontWeight: 700, color: on ? C.accent : C.muted }}>{on ? 'On' : 'Off'}</span>
        </label>
        <ShowDaysRow saved={savedDays(settings?.[NEWS_SHOW_DAYS_SETTING])} />
      </div>
      {save.error && <p role="alert" style={{ margin: '8px 0 0', fontSize: 13, color: C.red }}>{(save.error as Error).message}</p>}
    </div>
  );
}

const HINT = 'On Home and the Notices board, from when each post is made. A change applies at once, to posts already showing too.';

/** "Show school news for [4] days [Save]" — kept as typed, never clamped; Save on whenever valid (unchanged just says Saved). */
function ShowDaysRow({ saved }: { saved: number }) {
  const qc = useQueryClient();
  const { showToast } = useToast();
  const { isMobile } = useIsMobile();
  // What's typed; null = the saved value (so a reload never overwrites typing).
  const [typed, setTyped] = useState<string | null>(null);
  const text = typed ?? String(saved);
  const problem = daysProblem(text, NEWS_SHOW_DAYS_MIN, NEWS_SHOW_DAYS_MAX);
  const missing = text.trim() === '';
  const wrong = !!problem && !missing; // red; an empty field is only "not filled in yet" (grey)
  const save = useMutation({
    mutationFn: (days: number) => patchSetting(NEWS_SHOW_DAYS_SETTING, days),
    // Put the new value in the cache before dropping the edit, so the field never shows the old value under "Saved".
    onSuccess: (_r, days) => {
      qc.setQueryData(['settings'], (s: Record<string, unknown> | undefined) => (s ? { ...s, [NEWS_SHOW_DAYS_SETTING]: days } : s));
      setTyped(null);
      showToast('Saved');
      void qc.invalidateQueries({ queryKey: ['settings'] });
    },
  });
  const submit = () => {
    if (problem || save.isPending) return;
    if (Number(text) === saved) { setTyped(null); showToast('Saved'); return; }
    save.mutate(Number(text));
  };
  const busy = !!problem || save.isPending;
  const height = isMobile ? 44 : 36;

  const problemLine = problem && (
    <p id="school-news-days-problem" role={wrong ? 'alert' : undefined} style={{
      margin: isMobile ? 0 : '2px 0 0', fontSize: 13, lineHeight: 1.5, color: wrong ? C.red : C.muted, display: 'flex', alignItems: 'baseline', gap: 6,
    }}>
      <FontAwesomeIcon icon={missing ? faCircleInfo : faCircleExclamation} style={{ fontSize: 12 }} />
      <span>{problem}</span>
    </p>
  );
  // Desktop: the problem replaces the one-line hint (nothing moves). Phone: the three-line hint stays and the problem goes
  // under the field, so the field doesn't jump under the thumb.
  const hintLine = <p id="school-news-days-hint" style={{ margin: '2px 0 0', fontSize: 13, lineHeight: 1.5, color: C.muted }}>{HINT}</p>;

  return (
    <form onSubmit={e => { e.preventDefault(); submit(); }} style={{ padding: 16, borderTop: `1px solid ${C.border}` }}>
      <div style={{ display: 'flex', flexDirection: isMobile ? 'column' : 'row', alignItems: isMobile ? 'stretch' : 'center', gap: isMobile ? 12 : 16 }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <label htmlFor="school-news-days" style={{ display: 'block', fontSize: 14, fontWeight: 600, color: C.text }}>Show school news for</label>
          {isMobile || !problem ? hintLine : problemLine}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: isMobile ? 'space-between' : undefined, gap: 16 }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <input id="school-news-days" inputMode="numeric" value={text} onChange={e => setTyped(e.target.value)}
              aria-invalid={wrong} aria-describedby={problem ? 'school-news-days-problem' : 'school-news-days-hint'}
              style={{ width: 72, minHeight: height, padding: '6px 10px', fontSize: isMobile ? 16 : 14, borderRadius: 8, fontFamily: 'inherit', boxSizing: 'border-box' }} />
            <span style={{ fontSize: 13, color: C.muted }}>days</span>
          </span>
          <button type="submit" disabled={busy} style={{
            minHeight: height, padding: '0 16px', border: 'none', borderRadius: 8, background: C.accent, color: '#fff', fontSize: 13, fontWeight: 600,
            fontFamily: 'inherit', opacity: busy ? 0.5 : 1, cursor: busy ? 'default' : 'pointer',
          }}>
            {save.isPending ? 'Saving…' : 'Save'}
          </button>
        </div>
        {isMobile && problemLine}
      </div>
      {save.error && <p role="alert" style={{ margin: '8px 0 0', fontSize: 13, color: C.red }}>{(save.error as Error).message}</p>}
    </form>
  );
}
