import { useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { fetchNotificationSettings, saveNotificationSettings, type NotificationEventSetting } from '../../api/notifications.js';
import LoadingSpinner from '../../components/common/LoadingSpinner.js';
import { groupByCategory, groupBySource } from '../../components/common/notificationDisplay.js';

// Your notifications — personal, so not in Settings: account menu → My
// Notifications (/notifications/settings); inside the staff app,
// TeacherNotificationSettingsPage. Only what your roles (and, for staff,
// your own work) give you is listed — by category, then by where it comes
// from. Your own choice only. A tap saves that choice at once (no Save button).

const C = { text: '#1a1f36', sub: '#3c4257', muted: '#64748b', border: '#e2e8f0', divider: '#eef0f4', accent: '#4f5bd5', danger: '#b91c1c' };
const QUERY_KEY = ['notification-settings'];

/** Said under the title when a tap couldn't be saved; it stays until a save goes through. */
export const SAVE_FAILED = 'Couldn’t save that change. Check your connection and try again.';

const enabledKinds = (events: NotificationEventSetting[]) => new Set(events.filter(e => e.enabled).map(e => e.kind));
const sameKinds = (a: Set<string>, b: Set<string>) => a.size === b.size && [...a].every(k => b.has(k));

/**
 * Your choices, saved on each tap — both looks share it. The switch moves at once and the save runs behind it. The
 * server takes the whole list of what's off (one PUT), so saves go one at a time and the newest choices are what's sent
 * next: the last tap wins. A save that fails puts back what was last saved, and `failed` holds until one succeeds.
 */
export function useNotificationChoices() {
  const qc = useQueryClient();
  const { data, isLoading, isError, refetch } = useQuery({ queryKey: QUERY_KEY, queryFn: fetchNotificationSettings });
  const [on, setOn] = useState<Set<string> | null>(null);
  const [failed, setFailed] = useState(false);
  /** What the server has, what the taps ask for, and whether a save is on its way. */
  const saved = useRef<Set<string> | null>(null);
  const wanted = useRef<Set<string> | null>(null);
  const sending = useRef(false);

  useEffect(() => {
    if (!data || on) return;
    const start = enabledKinds(data.events);
    saved.current = start; wanted.current = start; setOn(start);
  }, [data, on]);

  const flush = async () => {
    if (sending.current || !data) return;
    sending.current = true;
    try {
      while (wanted.current && saved.current && !sameKinds(wanted.current, saved.current)) {
        const target = new Set(wanted.current);
        try {
          const r = await saveNotificationSettings(data.events.filter(e => !target.has(e.kind)).map(e => e.kind));
          qc.setQueryData(QUERY_KEY, r);
          saved.current = target;
          setFailed(false);
        } catch {
          // The taps not saved flip back.
          wanted.current = new Set(saved.current);
          setOn(new Set(saved.current));
          setFailed(true);
        }
      }
    } finally {
      sending.current = false;
    }
  };

  const toggle = (kind: string) => {
    if (!wanted.current) return;
    const next = new Set(wanted.current);
    if (next.has(kind)) next.delete(kind); else next.add(kind);
    wanted.current = next;
    setOn(next);
    void flush();
  };

  return { data, isLoading, isError, refetch, on, toggle, failed };
}

export default function NotificationSettingsPage() {
  const { data, isLoading, isError, refetch, on, toggle, failed } = useNotificationChoices();

  if (isLoading || (data && !on)) return <div className="m-pad"><LoadingSpinner /></div>;
  if (isError || !data || !on) {
    return (
      <div className="m-pad">
        <p style={{ fontSize: 14, color: C.danger }}>Couldn’t load your notification settings.</p>
        <button type="button" onClick={() => refetch()} style={s.secondary}>Retry</button>
      </div>
    );
  }

  return (
    <div className="m-pad">
      <h1 style={{ margin: failed ? '0 0 8px' : '0 0 24px', fontSize: 24, fontWeight: 700, color: C.text, letterSpacing: '-0.02em' }}>My Notifications</h1>
      {failed && <p role="alert" style={{ margin: '0 0 24px', fontSize: 13, fontWeight: 600, color: C.danger }}>{SAVE_FAILED}</p>}

      {data.events.length === 0 && (
        <div style={{ ...s.card, textAlign: 'center', color: C.muted, fontSize: 14, padding: 32 }}>
          None of your roles come with notifications yet.
        </div>
      )}
      {groupByCategory(data.events).map(g => (
        <section key={g.category} style={s.card} aria-labelledby={`cat-${g.category}`}>
          <h2 id={`cat-${g.category}`} style={s.catTitle}>{g.category}</h2>
          {groupBySource(g.events).map((src, si) => (
            <div key={src.label} style={{ marginTop: si ? 16 : 8 }}>
              <div style={s.source}>{src.label}</div>
              {src.events.map((e, i) => (
                <label key={e.kind} style={{ ...s.row, borderTop: i ? `1px solid ${C.divider}` : 'none' }}>
                  <input type="checkbox" checked={on.has(e.kind)} onChange={() => toggle(e.kind)}
                    style={{ width: 18, height: 18, marginTop: 2, accentColor: C.accent, cursor: 'pointer', flexShrink: 0 }} />
                  <span>
                    <span style={{ display: 'block', fontSize: 14, fontWeight: 600, color: C.text }}>{e.label}</span>
                    <span style={{ display: 'block', fontSize: 13, color: C.muted, marginTop: 2 }}>{e.description}</span>
                  </span>
                </label>
              ))}
            </div>
          ))}
        </section>
      ))}
    </div>
  );
}

const s: Record<string, React.CSSProperties> = {
  card: { background: '#fff', border: `1px solid ${C.border}`, borderRadius: 12, padding: '16px 24px', marginBottom: 16 },
  source: { fontSize: 12, fontWeight: 600, color: C.sub, marginBottom: 4 },
  catTitle: { margin: '0 0 4px', fontSize: 12, fontWeight: 700, color: C.muted, textTransform: 'uppercase', letterSpacing: '0.06em' },
  row: { display: 'flex', alignItems: 'flex-start', gap: 12, padding: '12px 0', cursor: 'pointer' },
  secondary: { minHeight: 36, padding: '0 16px', borderRadius: 8, border: `1px solid ${C.border}`, background: '#fff', color: C.sub, fontSize: 14, fontWeight: 600, fontFamily: 'inherit', cursor: 'pointer' },
};
