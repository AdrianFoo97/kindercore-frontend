import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCircleExclamation, faCircleInfo } from '@fortawesome/free-solid-svg-icons';
import { fetchSettings, patchSetting } from '../../api/settings.js';
import { SCHOOL_NEWS_KEY, NEWS_SHOW_DAYS_DEFAULT, NEWS_SHOW_DAYS_MAX, NEWS_SHOW_DAYS_MIN, NEWS_SHOW_DAYS_SETTING, ENROLMENT_NEWS_SETTING } from '../../api/schoolNews.js';
import { SHOW_DAYS_DEFAULT, SHOW_DAYS_SETTING, invalidateStaffNotices } from '../../api/staffNotices.js';
import LoadingSpinner from '../../components/common/LoadingSpinner.js';
import RowSwitch from '../../components/common/RowSwitch.js';
import { useToast } from '../../components/common/Toast.js';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import CategoryTile from '../staffNotices/CategoryTile.js';
import { BOARD_SWITCHES, switchOn, type BoardSwitch } from '../staffNotices/noticeKinds.js';
import { SHOW_DAYS_MAX, SHOW_DAYS_MIN, daysProblem } from '../staffNotices/noticeDisplay.js';
import SettingsNote from './SettingsNote.js';

// Settings → HRMS → Employee Relations → Staff notices (BR-NB-29; ADR 0075; UI-CONVENTIONS §5 "Settings → Staff notices"):
// the one place for what goes on the board. How long an item stays in Latest before Past notices (a new notice's Show until
// starts from it too; pinned and waiting-for-confirmation ones stay), then a switch per system kind — off hides it on the
// board at once, everywhere — and, under New enrolments, how many days a new post stays pinned. A switch
// saves at once; each days field has its own Save. For notice posters and admins.

const C = { text: '#0f172a', sub: '#334155', muted: '#64748b', border: '#e2e8f0', accent: '#5a67d8', red: '#b91c1c' };

type Settings = Record<string, unknown>;

/** A saved number of days, or the default when nothing valid is saved. */
const savedDays = (stored: unknown, min: number, max: number, fallback: number): number => {
  const n = Number(stored);
  return Number.isInteger(n) && n >= min && n <= max ? n : fallback;
};

export default function StaffNoticesSettingsPage() {
  const { isMobile } = useIsMobile();
  const { data, isPending, isError, refetch } = useQuery({ queryKey: ['settings'], queryFn: fetchSettings });
  const settings = data as Settings | undefined;

  if (isPending) return <div className="m-pad"><h1>Staff notices</h1><LoadingSpinner /></div>;
  // Never show defaults as if they were saved — a failed load can't be edited (Save would overwrite the real values).
  // A failed refetch after a load keeps the page (and whatever is typed).
  if (isError && !settings) return (
    <div className="m-pad">
      <h1>Staff notices</h1>
      <div>
        <p style={{ fontSize: 14, color: C.text }}>Couldn’t load these settings.</p>
        <button type="button" onClick={() => void refetch()} style={{ minHeight: isMobile ? 44 : 36, padding: '0 16px', border: `1px solid ${C.border}`, borderRadius: 8, background: '#fff', color: C.accent, fontSize: 13, fontWeight: 600, fontFamily: 'inherit', cursor: 'pointer' }}>Retry</button>
      </div>
    </div>
  );
  const card: React.CSSProperties = { background: '#fff', border: `1px solid ${C.border}`, borderRadius: 12 };
  return (
    <div className="m-pad">
      <h1>Staff notices</h1>
      <SettingsNote>Pinned notices, and notices waiting for confirmation, stay on the board. New student posts show the class and start date, never the child’s name.</SettingsNote>
      <div style={{ ...card, padding: 16 }}>
        <DaysRow id="notice-show-days" label="Keep in Latest for" setting={SHOW_DAYS_SETTING} min={SHOW_DAYS_MIN} max={SHOW_DAYS_MAX}
          saved={savedDays(settings?.[SHOW_DAYS_SETTING], SHOW_DAYS_MIN, SHOW_DAYS_MAX, SHOW_DAYS_DEFAULT)} />
      </div>
      <h2 style={{ margin: '24px 0 8px', fontSize: 13, fontWeight: 700, color: C.sub }}>On the board</h2>
      <div style={card}>
        {BOARD_SWITCHES.map((s, i) => (
          <div key={s.key} style={{ borderTop: i ? `1px solid ${C.border}` : 'none' }}>
            <SwitchRow item={s} on={switchOn(settings?.[s.key])} />
            {s.key === ENROLMENT_NEWS_SETTING && switchOn(settings?.[s.key]) && (
              <div style={{ padding: '0 16px 12px 52px' }}>
                <DaysRow id="news-pin-days" label="Pin for" setting={NEWS_SHOW_DAYS_SETTING} min={NEWS_SHOW_DAYS_MIN} max={NEWS_SHOW_DAYS_MAX} small
                  saved={savedDays(settings?.[NEWS_SHOW_DAYS_SETTING], NEWS_SHOW_DAYS_MIN, NEWS_SHOW_DAYS_MAX, NEWS_SHOW_DAYS_DEFAULT)} />
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

/** What a board switch or the pin days change: the settings, the board's lists and badge, and Home's school news. */
function useRefreshBoard() {
  const qc = useQueryClient();
  return () => {
    void qc.invalidateQueries({ queryKey: ['settings'] });
    void invalidateStaffNotices(qc);
    void qc.invalidateQueries({ queryKey: SCHOOL_NEWS_KEY });
  };
}

/** A kind's row: its tile, its name, a switch that saves at once (no toast); a failure puts it back and says so. */
function SwitchRow({ item, on }: { item: BoardSwitch; on: boolean }) {
  const qc = useQueryClient();
  const { showToast } = useToast();
  const refresh = useRefreshBoard();
  const save = useMutation({
    mutationFn: (next: boolean) => patchSetting(item.key, next),
    // Shown in its new place at once; put back if the save fails.
    onMutate: next => qc.setQueryData(['settings'], (s: Settings | undefined) => (s ? { ...s, [item.key]: next } : s)),
    onError: (_e, next) => {
      qc.setQueryData(['settings'], (s: Settings | undefined) => (s ? { ...s, [item.key]: !next } : s));
      showToast(`Couldn’t switch ${next ? 'on' : 'off'} ${item.label}.`, 'error');
    },
    onSettled: refresh,
  });
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 12, minHeight: 52, padding: '12px 8px 12px 16px', boxSizing: 'border-box' }}>
      <CategoryTile color={item.kind.color} icon={item.kind.icon} size={24} />
      <span style={{ flex: 1, minWidth: 0, fontSize: 14, fontWeight: 600, color: C.text, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{item.label}</span>
      <RowSwitch on={on} label={item.label} busy={save.isPending} onChange={next => save.mutate(next)} />
    </div>
  );
}

/**
 * "Keep in Latest for [7] days [Save]" — kept as typed, never clamped; Save on whenever valid (unchanged just says
 * Saved). `small`: the pin row under New enrolments, its label in the row's quieter size.
 */
function DaysRow({ id, label, setting, saved, min, max, small = false }: {
  id: string; label: string; setting: string; saved: number; min: number; max: number; small?: boolean;
}) {
  const qc = useQueryClient();
  const { showToast } = useToast();
  const { isMobile } = useIsMobile();
  const refresh = useRefreshBoard();
  // What's typed; null = the saved value (so a reload never overwrites typing).
  const [typed, setTyped] = useState<string | null>(null);
  const text = typed ?? String(saved);
  const problem = daysProblem(text, min, max);
  const missing = text.trim() === '';
  const wrong = !!problem && !missing; // red; an empty field is only "not filled in yet" (grey)
  const save = useMutation({
    mutationFn: (days: number) => patchSetting(setting, days),
    // The new value goes in the cache before the edit is dropped, so the field never shows the old value under "Saved".
    onSuccess: (_r, days) => {
      qc.setQueryData(['settings'], (s: Settings | undefined) => (s ? { ...s, [setting]: days } : s));
      setTyped(null);
      showToast('Saved');
      refresh();
    },
  });
  const submit = () => {
    if (problem || save.isPending) return;
    if (Number(text) === saved) { setTyped(null); showToast('Saved'); return; }
    save.mutate(Number(text));
  };
  const busy = !!problem || save.isPending;
  const height = isMobile ? 44 : 36;
  const problemId = `${id}-problem`;
  return (
    <form onSubmit={e => { e.preventDefault(); submit(); }}>
      <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '8px 12px' }}>
        <label htmlFor={id} style={{ fontSize: small ? 13 : 14, fontWeight: 600, color: small ? C.sub : C.text }}>{label}</label>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
          <input id={id} inputMode="numeric" value={text} onChange={e => setTyped(e.target.value)}
            aria-invalid={wrong} aria-describedby={problem ? problemId : undefined}
            style={{ width: 72, minHeight: height, padding: '6px 10px', fontSize: isMobile ? 16 : 14, border: '1px solid #cbd5e1', borderRadius: 8, fontFamily: 'inherit', boxSizing: 'border-box' }} />
          <span style={{ fontSize: 13, color: C.muted }}>days</span>
        </span>
        <button type="submit" disabled={busy} style={{
          minHeight: height, padding: '0 16px', border: 'none', borderRadius: 8, background: C.accent, color: '#fff', fontSize: 13, fontWeight: 600,
          fontFamily: 'inherit', opacity: busy ? 0.5 : 1, cursor: busy ? 'default' : 'pointer',
        }}>
          {save.isPending ? 'Saving…' : 'Save'}
        </button>
      </div>
      {problem && (
        <p id={problemId} role={wrong ? 'alert' : undefined} style={{ margin: '6px 0 0', fontSize: 13, lineHeight: 1.5, color: wrong ? C.red : C.muted, display: 'flex', alignItems: 'baseline', gap: 6 }}>
          <FontAwesomeIcon icon={missing ? faCircleInfo : faCircleExclamation} style={{ fontSize: 12 }} />
          <span>{problem}</span>
        </p>
      )}
      {save.error && <p role="alert" style={{ margin: '6px 0 0', fontSize: 13, color: C.red }}>{(save.error as Error).message}</p>}
    </form>
  );
}
