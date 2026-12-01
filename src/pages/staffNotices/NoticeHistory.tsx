import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import type { IconDefinition } from '@fortawesome/fontawesome-svg-core';
import {
  faBell, faCircleCheck, faEyeSlash, faPaperPlane, faPen, faRotateLeft, faRotateRight, faThumbtack,
} from '@fortawesome/free-solid-svg-icons';
import { fetchNoticeHistory, noticeHistoryKey } from '../../api/staffNotices.js';
import LoadingSpinner from '../../components/common/LoadingSpinner.js';
import { StateCard, cardStyle, eyebrow, type NoticeTheme } from './NoticeParts.js';
import { dateTimeLabel, dayLabel } from './noticeDisplay.js';

// A notice's history (design spec D), newest first — and the records of people no longer in its audience.
// Shared by the staff app's History page and HRMS → Staff notices.

const ICON: Record<string, IconDefinition> = {
  POSTED: faPaperPlane, EDITED: faPen, ASKED_AGAIN: faRotateRight, CONFIRM_OFF: faCircleCheck, PINNED: faThumbtack,
  UNPINNED: faThumbtack, REMINDED: faBell, WITHDRAWN: faEyeSlash, RESTORED: faRotateLeft,
};

type Detail = Record<string, unknown> | null;

function sentence(kind: string, by: string, d: Detail): string {
  switch (kind) {
    case 'POSTED': return `Posted by ${by}`;
    case 'EDITED': return `Edited by ${by}`;
    case 'ASKED_AGAIN': return `Edited by ${by} — asked everyone to confirm again`;
    case 'CONFIRM_OFF': return `Confirmation switched off by ${by} — ${Number(d?.confirmationsKept ?? 0)} confirmations kept`;
    case 'PINNED': return `Pinned by ${by}`;
    case 'UNPINNED': return `Unpinned by ${by}`;
    case 'REMINDED': return `${by} reminded ${Number(d?.count ?? 0)} staff`;
    case 'WITHDRAWN': return `Withdrawn by ${by}`;
    case 'RESTORED': return `Put back by ${by}`;
    default: return `${kind} by ${by}`;
  }
}

export default function NoticeHistory({ noticeId, t }: { noticeId: string; t: NoticeTheme }) {
  const q = useQuery({ queryKey: noticeHistoryKey(noticeId), queryFn: () => fetchNoticeHistory(noticeId) });
  if (q.isPending) return <LoadingSpinner />;
  if (q.isError) return <StateCard t={t} title="Couldn’t load the history." action={{ label: 'Retry', onClick: () => void q.refetch() }} />;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      <div style={cardStyle(t)}>
        {q.data.events.map((e, i) => (
          <div key={e.id} style={{ display: 'flex', gap: 10, padding: '12px 14px', borderTop: i ? `1px solid ${t.border}` : 'none' }}>
            <FontAwesomeIcon icon={ICON[e.kind] ?? faPen} style={{ fontSize: 14, color: t.muted, marginTop: 2, width: 16 }} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 14, color: t.text }}>{sentence(e.kind, e.byName ?? 'Someone', e.detail)}</div>
              <div style={{ fontSize: 12, color: t.muted, marginTop: 2 }}>{dateTimeLabel(e.at)}</div>
              {e.kind === 'ASKED_AGAIN' && e.detail && <Before d={e.detail} t={t} />}
            </div>
          </div>
        ))}
        {q.data.events.length === 0 && <div style={{ padding: 14, fontSize: 14, color: t.muted }}>Nothing yet.</div>}
      </div>
      {q.data.noLongerInAudience.length > 0 && (
        <section>
          <div style={eyebrow(t)}>No longer in the audience</div>
          <div style={cardStyle(t)}>
            {q.data.noLongerInAudience.map((p, i) => (
              <div key={`${p.name}-${i}`} style={{ display: 'flex', gap: 8, padding: '10px 14px', borderTop: i ? `1px solid ${t.border}` : 'none', fontSize: 14 }}>
                <span style={{ flex: 1, color: t.text }}>{p.name}</span>
                <span style={{ fontSize: 12, color: t.muted }}>{p.confirmedAt ? `Confirmed ${dayLabel(p.confirmedAt)}` : `Seen ${dayLabel(p.seenAt)}`}</span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

/** "Show what it said before": the earlier words, the counts, and (on request) who had read it. */
function Before({ d, t }: { d: Record<string, unknown>; t: NoticeTheme }) {
  const [open, setOpen] = useState(false);
  const [names, setNames] = useState(false);
  const records = (Array.isArray(d.records) ? d.records : []) as { name: string; seenAt: string; confirmedAt: string | null }[];
  const btn: React.CSSProperties = { minHeight: 36, padding: 0, border: 'none', background: 'transparent', color: t.accent, fontSize: 13, fontWeight: 700, fontFamily: 'inherit', cursor: 'pointer' };
  return (
    <div style={{ marginTop: 4 }}>
      <button type="button" aria-expanded={open} onClick={() => setOpen(o => !o)} style={btn}>{open ? 'Hide what it said before' : 'Show what it said before'}</button>
      {open && (
        <div style={{ padding: 10, borderRadius: 8, background: '#f8fafc', fontSize: 13, color: t.text }}>
          <div style={{ fontWeight: 700 }}>{String(d.title ?? '')}</div>
          <div style={{ whiteSpace: 'pre-wrap', marginTop: 4 }}>{String(d.body ?? '')}</div>
          <div style={{ marginTop: 6, color: t.muted }}>{Number(d.confirmed ?? 0)} had confirmed, {Number(d.seen ?? 0)} had seen</div>
          {records.length > 0 && <button type="button" onClick={() => setNames(n => !n)} style={btn}>{names ? 'Hide names' : 'Show names'}</button>}
          {names && records.map((r, i) => <div key={i} style={{ fontSize: 12 }}>{r.name} · {r.confirmedAt ? 'Confirmed' : 'Seen'}</div>)}
        </div>
      )}
    </div>
  );
}
