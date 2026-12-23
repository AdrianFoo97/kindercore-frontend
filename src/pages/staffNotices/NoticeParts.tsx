import { useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import type { IconDefinition } from '@fortawesome/fontawesome-svg-core';
import {
  faArrowUpRightFromSquare, faChevronRight, faCircleCheck, faEyeSlash, faFilePdf, faPaperclip,
} from '@fortawesome/free-solid-svg-icons';
import CategoryTile, { categoryTone } from './CategoryTile.js';
import WelcomeTile, { ON_TINT } from './WelcomeTile.js';
import { fetchNoticeAttachment, type BoardItem, type BoardNews, type BoardNotice, type NoticeAttachment, type PastNotice } from '../../api/staffNotices.js';
import PrivateAttachments from '../../components/common/PrivateAttachments.js';
import { POPUP_BLOCKED_TEXT, openPrivatePdf } from '../../components/common/privateFiles.js';
import { useToast } from '../../components/common/Toast.js';
import { fileSizeLabel } from '../facilities/facilityDisplay.js';
import { SR_ONLY } from '../../utils/srOnly.js';
import { isSafeExternalUrl } from '../../utils/externalLink.js';
import { boardGroups, dateLabel, whenLabel } from './noticeDisplay.js';
import EventRow from '../schoolEvents/EventRow.js';
import VisitRow from './VisitRow.js';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import NewsBody from './NewsBody.js';

// Staff noticeboard — the pieces the staff app and HRMS → Staff notices share (design spec, UI-CONVENTIONS §5 "staff-app
// reading list in groups"). Each takes a theme: the staff app's violet or the admin indigo.

export interface NoticeTheme { accent: string; soft: string; strong: string; text: string; muted: string; card: string; border: string; /** Card corner: 16 in the staff app, 12 in the admin screens. */ radius: number }
export const STAFF_THEME: NoticeTheme = { accent: '#7c3aed', soft: '#f5f3ff', strong: '#0f172a', text: '#334155', muted: '#64748b', card: '#ffffff', border: '#eceef2', radius: 16 };
export const ADMIN_THEME: NoticeTheme = { accent: '#5a67d8', soft: '#eef2ff', strong: '#0f172a', text: '#334155', muted: '#64748b', card: '#ffffff', border: '#e2e8f0', radius: 12 };

const GREEN = '#047857';

export const eyebrow = (t: NoticeTheme): React.CSSProperties => ({ fontSize: 11, fontWeight: 800, color: t.muted, textTransform: 'uppercase', letterSpacing: '0.09em', margin: '0 2px 8px' });
export const cardStyle = (t: NoticeTheme): React.CSSProperties => ({ background: t.card, border: `1px solid ${t.border}`, borderRadius: t.radius, overflow: 'hidden' });

/**
 * A group heading with links at its end (the label may be empty — the links then stand alone on the line). The heading
 * sits 8 px above its card like every other group's: the links share its baseline, and on a phone their taller tap area
 * reaches up into the space above (as Home's "See all") instead of pushing the heading away from its card.
 */
export function HeadingLine({ t, label, end, isMobile }: { t: NoticeTheme; label: string; end: React.ReactNode; isMobile: boolean }) {
  return (
    <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 16, margin: '0 2px 8px' }}>
      <span style={{ ...eyebrow(t), margin: 0 }}>{label}</span>
      <span style={{ display: 'flex', alignItems: 'baseline', gap: 16, marginTop: isMobile ? -16 : 0 }}>{end}</span>
    </div>
  );
}

/** A quiet text link (a heading line's links, the end-of-list Retry), as Home's "See all": 44 px tall on a phone, 28 px at desktop width — its word at the bottom of that area. */
export function TextLink({ t, label, onClick, isMobile }: { t: NoticeTheme; label: string; onClick: () => void; isMobile: boolean }) {
  return (
    <button type="button" onClick={onClick} style={{
      display: 'inline-flex', alignItems: 'flex-end', minHeight: isMobile ? 44 : 28, padding: 0, border: 'none', background: 'transparent',
      color: t.accent, fontSize: 13, fontWeight: 700, fontFamily: 'inherit', cursor: 'pointer',
    }}>{label}</button>
  );
}

/** A notice in a list: unread dot + heavier title, one-line preview, meta line; the whole row opens it (with a chevron). */
/** `ended`: a past notice — says when it ended instead of when it went up. */
export function NoticeRow({ n, t, onOpen, divider, ended = false }: { n: BoardNotice | PastNotice; t: NoticeTheme; onOpen: () => void; divider: boolean; ended?: boolean }) {
  const unread = !n.seen;
  const counts = 'counts' in n ? n.counts : null;
  return (
    <button type="button" onClick={onOpen} className="tap" style={{
      display: 'flex', alignItems: 'center', gap: 8, width: '100%', textAlign: 'left', padding: '12px 14px 12px 6px', minHeight: 44,
      border: 'none', borderTop: divider ? `1px solid ${t.border}` : 'none', background: 'transparent', cursor: 'pointer', font: 'inherit', color: 'inherit',
      WebkitTapHighlightColor: 'transparent',
    }}>
      {/* Top-aligned with the tile and title (as SchoolNewsRow), not centred on the row. */}
      <span aria-hidden style={{ width: 16, flexShrink: 0, display: 'flex', justifyContent: 'center', alignSelf: 'flex-start', paddingTop: 14 }}>
        {unread && <span style={{ width: 8, height: 8, borderRadius: '50%', background: t.accent }} />}
      </span>
      <span style={{ alignSelf: 'flex-start', marginRight: 4 }}><CategoryTile color={n.category.color} icon={n.category.icon} size={36} /></span>
      <span style={{ flex: 1, minWidth: 0 }}>
        {unread && <span style={SR_ONLY}>Unread. </span>}
        <span style={{ display: 'block', fontSize: 15, fontWeight: unread ? 800 : 600, color: unread ? t.strong : t.text, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{n.title}</span>
        {n.preview && <span style={{ display: 'block', fontSize: 13, color: t.muted, marginTop: 2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{n.preview}</span>}
        <span style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6, fontSize: 12, color: t.muted, marginTop: 4, fontVariantNumeric: 'tabular-nums' }}>
          {/* Category · when — not who: staff aren't shown who posted it (user, 2026-12-01). */}
          <span>{n.category.name} · {ended && n.showUntil ? `Ended ${dateLabel(n.showUntil)}` : whenLabel(n.at)}</span>
          {n.attachmentCount > 0 && <span><FontAwesomeIcon icon={faPaperclip} aria-label="Attachments" style={{ fontSize: 10.5 }} /> {n.attachmentCount}</span>}
          {n.confirmed && <span style={{ color: GREEN, fontWeight: 700 }}><FontAwesomeIcon icon={faCircleCheck} style={{ fontSize: 11 }} /> Confirmed</span>}
          {counts && n.asksConfirm && <span>· {counts.confirmed} of {counts.total} confirmed</span>}
        </span>
      </span>
      <FontAwesomeIcon icon={faChevronRight} aria-hidden style={{ fontSize: 13, color: '#94a3b8', flexShrink: 0 }} />
    </button>
  );
}

/**
 * A school-news post: its whole text, no chevron (nothing more to open), Hide for the Students module. Dressed as a
 * welcome (UI-CONVENTIONS §5): the row tinted in the New students colour, its tile wearing a heart.
 */
export function SchoolNewsRow({ n, t, divider, onHide, highlight }: { n: BoardNews; t: NoticeTheme; divider: boolean; onHide?: () => void; highlight?: boolean }) {
  const unread = !n.seen;
  return (
    <div id={`news-${n.id}`} className={highlight ? 'notice-flash' : undefined} style={{ display: 'flex', alignItems: 'flex-start', gap: 8, padding: '12px 6px 12px 6px', borderTop: divider ? `1px solid ${t.border}` : 'none', background: categoryTone(n.category.color).tint }}>
      <span aria-hidden style={{ width: 16, flexShrink: 0, display: 'flex', justifyContent: 'center', paddingTop: 14 }}>
        {unread && <span style={{ width: 8, height: 8, borderRadius: '50%', background: t.accent }} />}
      </span>
      {/* The built-in New students category (BR-NB-50). */}
      <span style={{ marginRight: 4 }}><WelcomeTile color={n.category.color} icon={n.category.icon} size={36} pop={unread} /></span>
      <div style={{ flex: 1, minWidth: 0 }}>
        {unread && <span style={SR_ONLY}>Unread. </span>}
        <div style={{ fontSize: 15, fontWeight: unread ? 800 : 600, color: unread ? t.strong : t.text }}>{n.title}</div>
        <div style={{ fontSize: 13, color: t.text, marginTop: 2, lineHeight: 1.45 }}><NewsBody body={n.body} /></div>
        <div style={{ fontSize: 12, color: ON_TINT, marginTop: 4 }}>{n.category.name} · {whenLabel(n.at)}</div>
      </div>
      {onHide && (
        <button type="button" onClick={onHide} aria-label={`Hide “${n.title}” for everyone`} title="Hide for everyone" style={{
          width: 44, height: 44, flexShrink: 0, border: 'none', background: 'transparent', color: ON_TINT, cursor: 'pointer', borderRadius: 12,
        }}>
          <FontAwesomeIcon icon={faEyeSlash} />
        </button>
      )}
    </div>
  );
}

/** The board's groups: To confirm, Pinned, School visits, Latest — each a card of rows. */
export function NoticeGroups({ items, t, onOpen, onOpenEvent, onHideNews, highlightNews, headerEnd }: {
  items: BoardItem[]; t: NoticeTheme; onOpen: (id: string) => void; onHideNews?: (n: BoardNews) => void; highlightNews?: string | null;
  /** Opens a school event (its own page under Notices). */
  onOpenEvent: (id: string) => void;
  /** Shown at the end of the first group's heading line (the board's Drafts / Past notices links — design: board length). */
  headerEnd?: React.ReactNode;
}) {
  const { isMobile } = useIsMobile();
  return (
    <>
      {boardGroups(items).map((g, n) => (
        <section key={g.key} aria-label={g.label || 'Notices'} style={{ marginBottom: 24 }}>
          {n === 0 && headerEnd ? <HeadingLine t={t} label={g.label} end={headerEnd} isMobile={isMobile} /> : g.label && <div style={eyebrow(t)}>{g.label}</div>}
          <div data-board-card style={cardStyle(t)}>
            {g.items.map((i, k) => i.type === 'NOTICE'
              ? <NoticeRow key={i.id} n={i} t={t} divider={k > 0} onOpen={() => onOpen(i.id)} />
              : i.type === 'EVENT'
                ? <EventRow key={i.id} e={i} t={t} divider={k > 0} onOpen={() => onOpenEvent(i.id)} />
                : i.type === 'VISIT'
                  ? <VisitRow key={i.id} v={i} t={t} divider={k > 0} />
                  : <SchoolNewsRow key={i.id} n={i} t={t} divider={k > 0} highlight={highlightNews === i.id} onHide={onHideNews ? () => onHideNews(i) : undefined} />)}
          </div>
        </section>
      ))}
    </>
  );
}

/** Three rows of real height in the real card — shown only when loading takes over 250 ms (useDelayedFlag). */
export function NoticeSkeleton({ t }: { t: NoticeTheme }) {
  const bar = (w: string, h: number): React.CSSProperties => ({ width: w, height: h, borderRadius: 6, background: '#eef0f4' });
  return (
    <div aria-busy="true" aria-label="Loading notices" style={cardStyle(t)}>
      {[0, 1, 2].map(i => (
        <div key={i} style={{ padding: '14px 14px 14px 22px', borderTop: i ? `1px solid ${t.border}` : 'none', display: 'flex', flexDirection: 'column', gap: 8 }}>
          <span style={bar('60%', 14)} /><span style={bar('85%', 11)} /><span style={bar('35%', 10)} />
        </div>
      ))}
    </div>
  );
}

/** A notice's photos (thumbnails, tap for full screen) and PDFs (a row each that opens it in a new tab) — reading view. */
export function NoticeFiles({ noticeId, files, t }: { noticeId: string; files: NoticeAttachment[]; t: NoticeTheme }) {
  const [problem, setProblem] = useState<string | null>(null);
  const { showToast } = useToast();
  const photos = files.filter(f => f.kind === 'image').map(f => ({ ...f, kind: 'image' as const }));
  const pdfs = files.filter(f => f.kind === 'pdf');
  const openPdf = async (f: NoticeAttachment) => {
    setProblem(null);
    const result = await openPrivatePdf(() => fetchNoticeAttachment(noticeId, f.id));
    if (result.outcome === 'opened') return;
    if (result.outcome === 'blocked') showToast(POPUP_BLOCKED_TEXT, 'error');
    else setProblem(result.reason);
  };
  if (!files.length) return null;
  return (
    <div style={{ marginTop: 16 }}>
      {photos.length > 0 && <PrivateAttachments files={photos} cacheKey={['staff-notice-file', noticeId]} load={fileId => fetchNoticeAttachment(noticeId, fileId)} />}
      {pdfs.map(f => (
        <button key={f.id} type="button" onClick={() => void openPdf(f)} className="tap" style={{
          display: 'flex', alignItems: 'center', gap: 12, width: '100%', minHeight: 56, marginTop: 8, padding: '8px 12px', textAlign: 'left',
          border: '1px solid #eceef2', borderRadius: 12, background: '#fff', cursor: 'pointer', font: 'inherit', color: t.text,
        }}>
          {/* Grey, not red — red means a problem here. */}
          <span aria-hidden style={{ width: 36, height: 36, borderRadius: 10, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#f1f5f9', color: '#475569', fontSize: 16 }}>
            <FontAwesomeIcon icon={faFilePdf} />
          </span>
          <span style={{ flex: 1, minWidth: 0 }}>
            <span style={{ display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontSize: 15, fontWeight: 600 }}>{f.name}</span>
            <span style={{ display: 'block', fontSize: 12, color: t.muted }}>PDF · {fileSizeLabel(f.size)}</span>
          </span>
          <FontAwesomeIcon icon={faArrowUpRightFromSquare} aria-hidden style={{ fontSize: 12, color: '#94a3b8' }} />
        </button>
      ))}
      {problem && <div role="alert" style={{ marginTop: 6, fontSize: 12, fontWeight: 700, color: '#b91c1c' }}>{problem}</div>}
    </div>
  );
}

const URL_RE = /(https:\/\/[^\s<>"]+)/g;
/** Punctuation that ends a sentence, not the link ("see https://x.com/a." → the link is …/a). */
const TRAILING = /[.,;:!?)\]]+$/;
const LINK_CHARS = 32;

/** A link as people read it: no "https://" or "www.", cut at about 32 characters. */
export function prettyUrl(url: string): string {
  const bare = url.replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/$/, '');
  return bare.length > LINK_CHARS ? `${bare.slice(0, LINK_CHARS - 1)}…` : bare;
}

function Linked({ text, t }: { text: string; t: NoticeTheme }) {
  return (
    <>
      {text.split(URL_RE).map((p, i) => {
        if (i % 2 === 0) return p;
        const tail = p.match(TRAILING)?.[0] ?? '';
        const url = tail ? p.slice(0, -tail.length) : p;
        if (!isSafeExternalUrl(url)) return p;
        return (
          <span key={i}>
            <a href={url} target="_blank" rel="noopener noreferrer" title={url} aria-label={`${prettyUrl(url)}, opens in a new tab`}
              style={{ color: t.accent, textDecoration: 'underline', textDecorationThickness: 1, textUnderlineOffset: 2 }}>
              {prettyUrl(url)}<FontAwesomeIcon icon={faArrowUpRightFromSquare} aria-hidden style={{ fontSize: '0.75em', marginLeft: 3 }} />
            </a>{tail}
          </span>
        );
      })}
    </>
  );
}

/** A notice's text (BR-NB-8): a blank line starts a paragraph; https:// links are tappable — never HTML. */
export function NoticeText({ text, t, size = 17 }: { text: string; t: NoticeTheme; size?: number }) {
  const paragraphs = text.split(/\n{2,}/);
  return (
    <div style={{ fontSize: size, color: t.text, lineHeight: 1.55, overflowWrap: 'anywhere' }}>
      {paragraphs.map((p, i) => (
        <p key={i} style={{ margin: i === paragraphs.length - 1 ? 0 : '0 0 12px', whiteSpace: 'pre-wrap' }}><Linked text={p} t={t} /></p>
      ))}
    </div>
  );
}

/** A small status label — icon + word, never colour alone. */
export function StatusPill({ icon, label, fg, bg }: { icon: IconDefinition; label: string; fg: string; bg: string }) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, height: 24, padding: '0 10px', borderRadius: 999, background: bg, color: fg, fontSize: 12, fontWeight: 700, whiteSpace: 'nowrap' }}>
      <FontAwesomeIcon icon={icon} style={{ fontSize: 11 }} />{label}
    </span>
  );
}

/** An empty / error card: a title, an optional line, an optional button. */
export function StateCard({ t, title, body, action }: { t: NoticeTheme; title: string; body?: string; action?: { label: string; onClick: () => void } }) {
  return (
    <div style={{ ...cardStyle(t), padding: 16 }}>
      <div style={{ fontSize: 15, fontWeight: 700, color: t.text }}>{title}</div>
      {body && <div style={{ fontSize: 14, color: t.muted, marginTop: 4, lineHeight: 1.5 }}>{body}</div>}
      {action && (
        <button type="button" onClick={action.onClick} className="tap" style={{
          marginTop: 12, minHeight: 36, padding: '0 14px', borderRadius: 999, border: 'none', background: t.soft, color: t.accent,
          fontSize: 13, fontWeight: 700, fontFamily: 'inherit', cursor: 'pointer',
        }}>{action.label}</button>
      )}
    </div>
  );
}
