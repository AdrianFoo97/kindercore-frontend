import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faChevronRight, faCircleCheck, faCircleExclamation, faClock, faEyeSlash, faPen, faThumbtack } from '@fortawesome/free-solid-svg-icons';
import {
  POST_NOTICES_VIEW, confirmNotice, fetchNotice, invalidateStaffNotices, markNoticeSeen, noticeBoardKey, noticeKey,
  noticeUnreadKey, type BoardItem, type Notice,
} from '../../api/staffNotices.js';
import { ApiError } from '../../api/client.js';
import { TEACHER_CONTENT_TOP } from '../../components/common/TeacherTopBar.js';
import LoadingSpinner from '../../components/common/LoadingSpinner.js';
import { useGoBack } from '../../hooks/useGoBack.js';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import { usePermissions } from '../../hooks/usePermissions.js';
import { useOthersStaffApp } from '../../hooks/useOthersStaffApp.js';
import { STAFF } from '../../components/common/staffTheme.js';
import CategoryTile from './CategoryTile.js';
import { NoticeMenu } from './NoticeMenu.js';
import { NoticeFiles, NoticeText, STAFF_THEME as T, StateCard, StatusPill, cardStyle } from './NoticeParts.js';
import { dateLabel, dateTimeLabel, dayLabel, effectiveLabel } from './noticeDisplay.js';

// Staff app → one notice (design: "staff-app reading view"): one card — pills, title, when it was posted, the text, files,
// and "I've read this" at the end when it asks (for the version on screen; a notice changed meanwhile is reloaded first).
// Opening it marks it seen. Posters also see how many have confirmed (→ read list) and a ⋯ menu: in the top bar on a
// phone, in the card's top row on a wider screen.

export default function NoticeDetailPage() {
  const { id = '', noticeId = '' } = useParams<{ id: string; noticeId: string }>();
  const navigate = useNavigate();
  const goBack = useGoBack(`/teachers/${id}/notices`);
  const qc = useQueryClient();
  const { isMobile } = useIsMobile();
  const { hasView } = usePermissions();
  // In someone else's staff app (View Staff App) the notice is read-only: nothing is marked seen and there's no "I've
  // read this" (both are the person's own acts), and the poster's tools (menu, read list, Draft/Withdrawn) stay off — they're the viewer's, not the person's.
  const own = !useOthersStaffApp(id);
  const poster = own && hasView(POST_NOTICES_VIEW);
  const q = useQuery({ queryKey: noticeKey(noticeId), queryFn: () => fetchNotice(noticeId), retry: false });

  // Opening it = seen (only a posted one in their audience counts — the server checks). The badge refreshes, and the
  // board row loses its dot at once (only that row: refetching the board would clear the school-news dots too).
  const markedFor = useRef<string | null>(null);
  useEffect(() => {
    if (!own || !q.data || q.data.status !== 'POSTED' || q.data.seenAt || markedFor.current === noticeId) return;
    markedFor.current = noticeId;
    void markNoticeSeen(noticeId).then(() => {
      void qc.invalidateQueries({ queryKey: noticeUnreadKey });
      qc.setQueryData<BoardItem[]>(noticeBoardKey, items => items?.map(i => (i.type === 'NOTICE' && i.id === noticeId ? { ...i, seen: true } : i)));
    }).catch(() => { /* not in its audience (a poster opening any notice) */ });
  }, [own, q.data, noticeId, qc]);

  return (
    <div style={{
      paddingTop: isMobile ? TEACHER_CONTENT_TOP : 28, paddingLeft: isMobile ? 16 : 32, paddingRight: isMobile ? 16 : 32, paddingBottom: 40,
      minHeight: '100vh', fontFamily: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif', color: T.text, background: '#f8fafc',
    }}>
      <div style={{ maxWidth: 640, margin: '0 auto' }}>
        {q.isPending ? <LoadingSpinner />
          : q.isError ? <StateCard t={T} title="This notice isn’t available." body="It may have been withdrawn or deleted."
              action={{ label: 'Back to Notices', onClick: () => navigate(`/teachers/${id}/notices`) }} />
          : <NoticeView n={q.data} own={own} poster={poster} base={`/teachers/${id}/notices`} onGone={goBack} />}
      </div>
    </div>
  );
}

/**
 * The notice as one card on the wash (design: "staff-app reading view"): its category and status pills, title, when, the text,
 * its files, and — when it asks this person — "I've read this" as the card's footer, after the reading. Posters get
 * their summary as a row above the card.
 */
function NoticeView({ n, own, poster, base, onGone }: { n: Notice; own: boolean; poster: boolean; base: string; onGone: () => void }) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { isMobile } = useIsMobile();
  const [error, setError] = useState<string | null>(null);
  const confirm = useMutation({
    mutationFn: () => confirmNotice(n.id, n.version),
    onSuccess: () => { setError(null); void invalidateStaffNotices(qc); },
    // Changed since it was opened, or no longer asks: say why and reload it.
    onError: (e: unknown) => {
      if (e instanceof ApiError && e.status === 409) { setError(e.message); void invalidateStaffNotices(qc); }
      else setError('Couldn’t save. Try again.');
    },
  });
  const confirmed = n.asksConfirm && !!n.confirmedAt;
  const pills = [
    n.canConfirm && <StatusPill key="c" icon={faCircleExclamation} label="To confirm" fg="#b45309" bg="#fffbeb" />,
    confirmed && <StatusPill key="d" icon={faCircleCheck} label="Confirmed" fg="#047857" bg="#ecfdf5" />,
    n.pinned && <StatusPill key="p" icon={faThumbtack} label="Pinned" fg={STAFF.dusk} bg={STAFF.tileFill} />,
    !n.current && n.endedOn && <StatusPill key="e" icon={faClock} label={`Ended ${dateLabel(n.endedOn)}`} fg={STAFF.dusk} bg={STAFF.tileFill} />,
    poster && n.status === 'DRAFT' && <StatusPill key="r" icon={faPen} label="Draft" fg={STAFF.dusk} bg={STAFF.tileFill} />,
    poster && n.status === 'WITHDRAWN' && <StatusPill key="w" icon={faEyeSlash} label="Withdrawn" fg={STAFF.dusk} bg={STAFF.tileFill} />,
  ].filter(Boolean);
  // The time line: posted, edited, and the day it takes effect beside them (BR-NB-145).
  const when = [n.postedAt && dateTimeLabel(n.postedAt), n.editedAt && `Edited ${dayLabel(n.editedAt)}`, n.effectiveFrom && effectiveLabel(n.effectiveFrom)].filter(Boolean).join(' · ');
  const rule = <div style={{ height: 1, background: T.border, margin: '16px 0' }} />;
  return (
    <>
      {poster && isMobile && <NoticeMenu n={n} base={base} onGone={onGone} />}
      {poster && n.counts && (
        <button type="button" onClick={() => navigate(`${base}/${n.id}/read-list`)} className="tap" style={{
          ...cardStyle(T), display: 'flex', alignItems: 'center', gap: 8, width: '100%', padding: '12px 14px', marginBottom: 12, textAlign: 'left', cursor: 'pointer', font: 'inherit',
        }}>
          <span style={{ flex: 1 }}>
            <span style={{ display: 'block', fontSize: 15, fontWeight: 700, color: T.strong, fontVariantNumeric: 'tabular-nums' }}>
              {n.asksConfirm ? `${n.counts.confirmed} of ${n.counts.total} confirmed` : `${n.counts.seen} of ${n.counts.total} seen`}
            </span>
            <span style={{ display: 'block', fontSize: 12, color: T.muted, marginTop: 2 }}>
              {[n.asksConfirm && `${n.counts.seen} seen`, n.showUntil ? `Until ${dateLabel(n.showUntil)}` : 'No end date'].filter(Boolean).join(' · ')}
            </span>
          </span>
          <FontAwesomeIcon icon={faChevronRight} aria-hidden style={{ fontSize: 13, color: STAFF.chevron }} />
        </button>
      )}
      <article style={{ ...cardStyle(T), overflow: 'visible', padding: isMobile ? 20 : 24 }}>
        {/* Top row: the category, then the pills that apply (wrapping); the ⋯ at its right on a wider screen. */}
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8, marginBottom: 12 }}>
          <div style={{ flex: 1, minWidth: 0, display: 'flex', flexWrap: 'wrap', alignItems: 'center', columnGap: 12, rowGap: 6 }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, minWidth: 0, fontSize: 14, fontWeight: 700, color: T.text }}>
              <CategoryTile color={n.category.color} icon={n.category.icon} size={28} />{n.category.name}
            </span>
            {pills.length > 0 && <span style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>{pills}</span>}
          </div>
          {poster && !isMobile && <NoticeMenu n={n} base={base} onGone={onGone} />}
        </div>
        <h1 style={{ margin: 0, fontSize: 22, fontWeight: 800, color: T.strong, letterSpacing: '-0.01em', lineHeight: 1.3, overflowWrap: 'anywhere' }}>{n.title}</h1>
        {/* When — not who: staff aren't shown who posted it (user, 2026-12-01). */}
        {when && <div style={{ marginTop: 6, fontSize: 13, color: T.muted }}>{when}</div>}
        {rule}
        <NoticeText text={n.body} t={T} size={isMobile ? 17 : 15} />
        <NoticeFiles noticeId={n.id} files={n.attachments} t={T} />
        {own && n.status === 'POSTED' && n.asksConfirm && (confirmed || n.canConfirm) && (
          <>
            {rule}
            <div aria-live="polite">
              {confirmed ? (
                <div style={{ fontSize: 14, fontWeight: 600, color: '#047857' }}>
                  <FontAwesomeIcon icon={faCircleCheck} /> You confirmed this on {dateTimeLabel(n.confirmedAt!)}.
                </div>
              ) : (
                <>
                  <div style={{ fontSize: 14, color: T.muted, marginBottom: 10 }}>Please confirm you’ve read this.</div>
                  <button type="button" onClick={() => confirm.mutate()} disabled={confirm.isPending} style={{
                    width: '100%', minHeight: 48, border: 'none', borderRadius: 999, background: T.accent, color: '#fff', fontSize: 16, fontWeight: 700,
                    fontFamily: 'inherit', cursor: confirm.isPending ? 'default' : 'pointer', opacity: confirm.isPending ? 0.7 : 1,
                  }}>{confirm.isPending ? 'Saving…' : 'I’ve read this'}</button>
                  {error && <div role="alert" style={{ marginTop: 6, fontSize: 12, fontWeight: 700, color: '#b91c1c' }}>{error}</div>}
                </>
              )}
            </div>
          </>
        )}
      </article>
    </>
  );
}
