import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faMagnifyingGlass } from '@fortawesome/free-solid-svg-icons';
import { fetchReadList, invalidateStaffNotices, readListKey, remindNotice, type ReadState } from '../../api/staffNotices.js';
import ConfirmDialog from '../../components/common/ConfirmDialog.js';
import LoadingSpinner from '../../components/common/LoadingSpinner.js';
import SegmentedControl from '../../components/common/SegmentedControl.js';
import { useToast } from '../../components/common/Toast.js';
import { RefreshFailedLine, StateCard, cardStyle, type NoticeTheme } from './NoticeParts.js';
import { dateTimeLabel, dayLabel } from './noticeDisplay.js';
import { malaysiaDay, todayInMalaysia } from '../../utils/malaysiaDate.js';
import { useFailedLoad } from '../../hooks/useFailedLoad.js';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import { FRESH } from '../../api/refresh.js';
import StaffSearchField from '../../components/common/StaffSearchField.js';

// A notice's read list (design spec C) — Not yet / Seen / Confirmed with counts, and Remind (once a day) to everyone not
// yet confirmed. The staff app's Read list page and HRMS → Staff notices share it.

const SEARCH_FROM = 20;

/** `embedded`: inside the HRMS notice page, under its own heading — no repeated title, a smaller count. */
export default function NoticeReadList({ noticeId, title, t, embedded = false }: {
  noticeId: string; title: string; t: NoticeTheme; embedded?: boolean;
}) {
  const qc = useQueryClient();
  const { showToast } = useToast();
  const { isMobile } = useIsMobile();
  const q = useQuery({ queryKey: readListKey(noticeId), queryFn: () => fetchReadList(noticeId), ...FRESH });
  const load = useFailedLoad(q);
  const [pane, setPane] = useState<ReadState | null>(null);
  const [query, setQuery] = useState('');
  const [asking, setAsking] = useState(false);
  const remind = useMutation({
    mutationFn: () => remindNotice(noticeId),
    onSuccess: () => { setAsking(false); showToast('Reminder sent'); void invalidateStaffNotices(qc); },
    onError: (e: unknown) => { setAsking(false); showToast(e instanceof Error ? e.message : 'Couldn’t send the reminder.', 'error'); },
  });

  if (load.failed) return <StateCard t={t} tone="error" title="Couldn’t load the read list." action={{ label: 'Retry', onClick: load.retry, busy: load.retrying }} />;
  if (!q.data) return <LoadingSpinner />;
  const list = q.data;
  const states: ReadState[] = list.asksConfirm ? ['NOT_YET', 'SEEN', 'CONFIRMED'] : ['NOT_YET', 'SEEN'];
  // "Seen" on a confirming notice = seen but not yet confirmed; without confirmation, Seen includes everyone who opened it.
  const inPane = (s: ReadState, state: ReadState) => (list.asksConfirm ? s === state : s === 'NOT_YET' ? state === 'NOT_YET' : state !== 'NOT_YET');
  const count = (s: ReadState) => list.people.filter(p => inPane(s, p.state)).length;
  const shown = pane ?? (count('NOT_YET') ? 'NOT_YET' : states[states.length - 1]);
  const people = list.people.filter(p => inPane(shown, p.state) && p.name.toLowerCase().includes(query.trim().toLowerCase()));
  const notYet = list.people.filter(p => p.state !== 'CONFIRMED').length;
  const label: Record<ReadState, string> = { NOT_YET: 'Not yet', SEEN: 'Seen', CONFIRMED: 'Confirmed' };
  const empty: Record<ReadState, string> = {
    NOT_YET: list.asksConfirm ? 'Everyone has confirmed.' : 'Everyone has seen it.',
    SEEN: 'Nobody here yet.', CONFIRMED: 'No confirmations yet.',
  };
  const remindedToday = !!list.lastRemindedAt && malaysiaDay(new Date(list.lastRemindedAt)) === todayInMalaysia();
  // Remind shows on a notice that can be reminded, or one already reminded today (then it says so); not on a past or
  // withdrawn one.
  const showRemind = list.asksConfirm && notYet > 0 && (list.canRemind || remindedToday);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div>
        {/* No category here: the title already says which notice this is (designer, 2026-12-01). */}
        {!embedded && (
          <div style={{ fontSize: 15, fontWeight: 700, color: t.text, overflow: 'hidden', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical' }}>{title}</div>
        )}
        <div style={{ fontSize: embedded ? 16 : 24, fontWeight: embedded ? 700 : 800, color: t.strong, fontVariantNumeric: 'tabular-nums', marginTop: 2 }}>
          {list.asksConfirm ? `${list.confirmed} of ${list.total} confirmed` : `${list.seen} of ${list.total} seen`}
        </div>
      </div>
      {/* Remind sits under the count, not in a pane: it goes to everyone not yet confirmed (Not yet and Seen). */}
      {showRemind && (
        <div>
          <button type="button" disabled={!list.canRemind} onClick={() => setAsking(true)} style={{
            width: isMobile ? '100%' : 'auto', padding: '0 18px', minHeight: 44, border: 'none', borderRadius: 12, background: list.canRemind ? t.accent : '#e2e8f0',
            color: list.canRemind ? '#fff' : '#64748b', fontSize: 15, fontWeight: 700, fontFamily: 'inherit', cursor: list.canRemind ? 'pointer' : 'default',
          }}>{list.canRemind ? `Remind ${notYet} staff` : 'Reminded today'}</button>
          {list.lastRemindedAt && (
            <div style={{ fontSize: 12, color: t.muted, marginTop: 6 }}>
              {remindedToday ? `Sent at ${dateTimeLabel(list.lastRemindedAt).split(', ')[1]}. You can remind again tomorrow.` : `Last reminded ${dayLabel(list.lastRemindedAt)}.`}
            </div>
          )}
        </div>
      )}
      <div style={{ maxWidth: isMobile ? undefined : 480 }}>
        <SegmentedControl<ReadState> ariaLabel="Who has read it" accent={t.accent} value={shown} onChange={setPane}
          segments={states.map(s => ({ key: s, label: label[s], count: count(s) }))} />
      </div>
      {/* The staff app's page: the shared staff search on the wash; HRMS keeps its framed field (the input draws no box of its own). */}
      {list.total > SEARCH_FROM && !embedded && <StaffSearchField value={query} onChange={setQuery} placeholder="Search staff" />}
      {list.total > SEARCH_FROM && embedded && (
        <label className="frame" style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '0 12px', minHeight: 40, borderRadius: 10, border: '1px solid #cbd5e1', background: '#fff' }}>
          <FontAwesomeIcon icon={faMagnifyingGlass} style={{ color: t.muted, fontSize: 13 }} />
          <input className="in-frame" aria-label="Search staff" placeholder="Search staff" value={query} onChange={e => setQuery(e.target.value)}
            style={{ flex: 1, border: 'none', outline: 'none', fontSize: 15, fontFamily: 'inherit', background: 'transparent' }} />
        </label>
      )}
      {people.length === 0 ? <StateCard t={t} title={query ? 'Nobody matches.' : empty[shown]} /> : (
        <div style={cardStyle(t)}>
          {people.map((p, i) => (
            <div key={p.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 14px', borderTop: i ? `1px solid ${t.border}` : 'none', minHeight: 44 }}>
              <span style={{ flex: 1, minWidth: 0 }}>
                <span style={{ display: 'block', fontSize: 14, fontWeight: 600, color: t.text }}>{p.name}</span>
                {p.positionName && <span style={{ display: 'block', fontSize: 12, color: t.muted }}>{p.positionName}</span>}
              </span>
              {(p.confirmedAt ?? p.seenAt) && <span style={{ fontSize: 12, color: t.muted, fontVariantNumeric: 'tabular-nums' }}>{dateTimeLabel((p.confirmedAt ?? p.seenAt)!)}</span>}
            </div>
          ))}
        </div>
      )}
      {q.isError && <RefreshFailedLine t={t} what="the read list" onRetry={() => void q.refetch()} />}
      {asking && (
        <ConfirmDialog title={`Remind ${notYet} staff?`} confirmLabel="Remind" loading={remind.isPending}
          message={`They get a notification asking them to confirm “${title}”.`} onConfirm={() => remind.mutate()} onCancel={() => setAsking(false)} />
      )}
    </div>
  );
}
