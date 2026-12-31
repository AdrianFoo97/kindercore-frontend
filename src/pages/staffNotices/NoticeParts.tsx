import { useId, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import type { IconDefinition } from '@fortawesome/fontawesome-svg-core';
import {
  faArrowRight, faArrowUpRightFromSquare, faCalendarCheck, faCircleCheck, faEyeSlash, faFilePdf, faPaperclip,
} from '@fortawesome/free-solid-svg-icons';
import { STAFF, STAFF_CARD, STAFF_H3, STAFF_RADIUS } from '../../components/common/staffTheme.js';
import StaffStateCard, { RefreshFailedLine as StaffRefreshFailedLine, type StaffStateCardProps } from '../../components/common/StaffStateCard.js';
import CategoryTile from './CategoryTile.js';
import { categoryTone } from '../../components/common/categoryTone.js';
import { DotGutter, RowChevron, RowLine, accentText, isStaffLook, rowFrame, rowTileSize, tileSlot } from './boardRow.js';
import WelcomeTile, { ON_TINT } from './WelcomeTile.js';
import { fetchNoticeAttachment, type BoardItem, type BoardNews, type BoardNotice, type BoardPool, type NoticeAttachment, type PastNotice } from '../../api/staffNotices.js';
import PrivateAttachments from '../../components/common/PrivateAttachments.js';
import { POPUP_BLOCKED_TEXT, openPrivatePdf } from '../../components/common/privateFiles.js';
import { useToast } from '../../components/common/Toast.js';
import { fileSizeLabel } from '../facilities/facilityDisplay.js';
import { SR_ONLY } from '../../utils/srOnly.js';
import { isSafeExternalUrl } from '../../utils/externalLink.js';
import { boardGroups, dateLabel, effectiveLabel, whenLabel } from './noticeDisplay.js';
import EventRow from '../schoolEvents/EventRow.js';
import VisitRow from './VisitRow.js';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import NewsBody from './NewsBody.js';

// Staff noticeboard — the pieces the staff app and HRMS → Staff notices share (design spec, UI-CONVENTIONS §5 "staff-app
// reading list in groups"). Each takes a theme: the staff app's (the v4 look, staffTheme.ts) or the admin indigo.

export interface NoticeTheme {
  accent: string;
  /** Small accent text (links, "See all", Retry, the Review button) when it needs a darker tone than the accent's fills. */
  accentText?: string;
  soft: string; strong: string; text: string; muted: string; card: string; border: string;
  /** Card corner: 24 in the staff app, 12 in the admin screens. */
  radius: number;
  /** 'staff': the staff app's look — real group headings, borderless cards, round tiles. Left out: the admin look. */
  look?: 'staff' | 'admin';
}
export const STAFF_THEME: NoticeTheme = {
  accent: STAFF.violet, accentText: STAFF.violetText, soft: STAFF.lilac, strong: STAFF.plum, text: STAFF.ink, muted: STAFF.dusk,
  card: STAFF.card, border: STAFF.hairline, radius: STAFF_RADIUS.group, look: 'staff',
};
export const ADMIN_THEME: NoticeTheme = { accent: '#5a67d8', soft: '#eef2ff', strong: '#0f172a', text: '#334155', muted: '#64748b', card: '#ffffff', border: '#e2e8f0', radius: 12 };

const GREEN = '#047857';

/** A group's label: a sentence-case heading in the staff look, the small ALL-CAPS eyebrow in the admin look. */
export const eyebrow = (t: NoticeTheme): React.CSSProperties => (isStaffLook(t)
  ? STAFF_H3
  : { fontSize: 11, fontWeight: 800, color: t.muted, textTransform: 'uppercase', letterSpacing: '0.09em', margin: '0 2px 8px' });
/** A group's card: borderless and rounder in the staff look. */
export const cardStyle = (t: NoticeTheme): React.CSSProperties => (isStaffLook(t)
  ? STAFF_CARD
  : { background: t.card, border: `1px solid ${t.border}`, borderRadius: t.radius, overflow: 'hidden' });

/**
 * A group's label as the page draws it: a real <h2> in the staff look, so screen readers get the board's structure.
 * `id`: for the group's section to be named by it (aria-labelledby), so the name is written once.
 */
export function GroupLabel({ t, label, id, style }: { t: NoticeTheme; label: string; id?: string; style?: React.CSSProperties }) {
  if (!label) return <span />;
  const look = { ...eyebrow(t), ...style };
  return isStaffLook(t) ? <h2 id={id} style={look}>{label}</h2> : <div id={id} style={look}>{label}</div>;
}

/**
 * A group heading with links at its end (the label may be empty — the links then stand alone on the line). The heading
 * sits 8 px above its card like every other group's: the links share its baseline, and on a phone their taller tap area
 * reaches up into the space above (as Home's "See all") instead of pushing the heading away from its card.
 */
export function HeadingLine({ t, label, labelId, end, isMobile, heading }: {
  t: NoticeTheme; label: string; end: React.ReactNode; isMobile: boolean;
  /** The label's id, for its section to be named by it. */
  labelId?: string;
  /** A real heading in place of the eyebrow label (Action required), 12 above its first card. */
  heading?: React.ReactNode;
}) {
  return (
    <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 16, margin: `0 2px ${heading || isStaffLook(t) ? 12 : 8}px` }}>
      {heading ?? <GroupLabel t={t} label={label} id={labelId} style={{ margin: 0 }} />}
      <span style={{ display: 'flex', alignItems: 'baseline', gap: 16, marginTop: isMobile ? -16 : 0 }}>{end}</span>
    </div>
  );
}

/** A quiet text link (a heading line's links, the end-of-list Retry), as Home's "See all": 44 px tall on a phone, 28 px at desktop width — its word at the bottom of that area. */
export function TextLink({ t, label, onClick, isMobile }: { t: NoticeTheme; label: string; onClick: () => void; isMobile: boolean }) {
  const staff = isStaffLook(t);
  return (
    <button type="button" onClick={onClick} style={{
      display: 'inline-flex', alignItems: 'flex-end', minHeight: isMobile ? 44 : 28, padding: 0, border: 'none', background: 'transparent',
      color: accentText(t), fontSize: staff ? 14 : 13, fontWeight: staff ? 800 : 700, fontFamily: 'inherit', cursor: 'pointer',
    }}>{label}</button>
  );
}

/**
 * Under rows already shown when a refresh fails (UI-CONVENTIONS §5; staff-noticeboard.md §15): the rows stay, with this
 * quiet line and a Retry. Show it when the read failed and there is data. The staff look is the one staff-app copy
 * (StaffStateCard.tsx); the admin look stays its own.
 */
export function RefreshFailedLine({ t, what, onRetry }: { t: NoticeTheme; what: string; onRetry: () => void }) {
  if (isStaffLook(t)) return <StaffRefreshFailedLine what={what} onRetry={onRetry} />;
  return <AdminRefreshFailedLine t={t} what={what} onRetry={onRetry} />;
}

function AdminRefreshFailedLine({ t, what, onRetry }: { t: NoticeTheme; what: string; onRetry: () => void }) {
  const { isMobile } = useIsMobile();
  return (
    <div role="status" style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'center', gap: 8, fontSize: 13, color: t.muted }}>
      Couldn’t refresh {what}.
      <TextLink t={t} isMobile={isMobile} label="Retry" onClick={onRetry} />
    </div>
  );
}

/** A notice in a list: unread dot + heavier title, one-line preview, meta line; the whole row opens it (with a chevron). */
/** `ended`: a past notice — says when it ended instead of when it went up. */
export function NoticeRow({ n, t, onOpen, divider, endedOn }: {
  n: BoardNotice | PastNotice; t: NoticeTheme; onOpen: () => void; divider: boolean;
  /** In Past notices: the day it left the board ("Ended 13 Dec"). */
  endedOn?: string;
}) {
  const unread = !n.seen;
  const counts = 'counts' in n ? n.counts : null;
  return (
    <button type="button" onClick={onOpen} className="tap" style={{
      // border first, so the admin look's borderTop from rowFrame lands after it.
      border: 'none', ...rowFrame(t, divider), width: '100%', textAlign: 'left', background: 'transparent', cursor: 'pointer', font: 'inherit', color: 'inherit', WebkitTapHighlightColor: 'transparent',
    }}>
      <RowLine t={t} show={divider} />
      {/* Top-aligned with the tile and title (as SchoolNewsRow), not centred on the row. */}
      <DotGutter t={t} unread={unread} />
      <span style={tileSlot(t)}><CategoryTile color={n.category.color} icon={n.category.icon} size={rowTileSize(t)} round={isStaffLook(t)} /></span>
      <span style={{ flex: 1, minWidth: 0 }}>
        {unread && <span style={SR_ONLY}>Unread. </span>}
        <span style={{ display: 'block', fontSize: 15, fontWeight: unread ? 800 : 600, color: unread ? t.strong : t.text, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{n.title}</span>
        {n.preview && <span style={{ display: 'block', fontSize: 13, color: t.muted, marginTop: 2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{n.preview}</span>}
        <span style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6, fontSize: 12, color: t.muted, marginTop: 4, fontVariantNumeric: 'tabular-nums' }}>
          {/* Category · when — not who: staff aren't shown who posted it (user, 2026-12-01). */}
          <span>{n.category.name} · {endedOn ? `Ended ${dateLabel(endedOn)}` : whenLabel(n.at)}</span>
          {n.attachmentCount > 0 && <span><FontAwesomeIcon icon={faPaperclip} aria-label="Attachments" style={{ fontSize: 10.5 }} /> {n.attachmentCount}</span>}
          {n.confirmed && <span style={{ color: GREEN, fontWeight: 700 }}><FontAwesomeIcon icon={faCircleCheck} style={{ fontSize: 11 }} /> Confirmed</span>}
          {counts && n.asksConfirm && <span>· {counts.confirmed} of {counts.total} confirmed</span>}
        </span>
      </span>
      <RowChevron t={t} />
    </button>
  );
}

/**
 * A school-news post: its whole text, no chevron (nothing more to open), Hide for the Students module. Dressed as a
 * welcome (UI-CONVENTIONS §5): the row tinted in the New students colour, its tile wearing a heart.
 */
export function SchoolNewsRow({ n, t, divider, onHide, highlight, endedOn }: {
  n: BoardNews; t: NoticeTheme; divider: boolean; onHide?: () => void; highlight?: boolean;
  /** In Past notices: the day it left the board ("Ended 23 Dec"). */
  endedOn?: string;
}) {
  const unread = !n.seen;
  const staff = isStaffLook(t);
  return (
    <div id={`news-${n.id}`} className={highlight ? 'notice-flash' : undefined} style={{
      ...rowFrame(t, divider), alignItems: 'flex-start', background: categoryTone(n.category.color).tint,
      // No chevron here (nothing more to open): the Hide button, when shown, takes the row's end.
      ...(staff ? { paddingRight: onHide ? 4 : 16 } : { padding: '12px 6px 12px 6px', minHeight: undefined }),
    }}>
      <RowLine t={t} show={divider} />
      <DotGutter t={t} unread={unread} />
      {/* The built-in New students category (BR-NB-50). */}
      <span style={tileSlot(t)}><WelcomeTile color={n.category.color} icon={n.category.icon} size={rowTileSize(t)} round={staff} pop={unread} /></span>
      <div style={{ flex: 1, minWidth: 0 }}>
        {unread && <span style={SR_ONLY}>Unread. </span>}
        <div style={{ fontSize: 15, fontWeight: unread ? 800 : 600, color: unread ? t.strong : t.text }}>{n.title}</div>
        <div style={{ fontSize: 13, color: t.text, marginTop: 2, lineHeight: 1.45 }}><NewsBody body={n.body} /></div>
        <div style={{ fontSize: 12, color: ON_TINT, marginTop: 4 }}>{n.category.name} · {endedOn ? `Ended ${dateLabel(endedOn)}` : whenLabel(n.at)}</div>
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

/**
 * A month's team pool or annual bonus published (design: "A team pool published"): the notice row's frame with the kind's
 * tile, the title, "See My Pay.", the meta line and a chevron — never unread, so the dot gutter stays empty. Opens My Pay.
 */
export function PoolRow({ p, t, onOpen, divider, endedOn }: {
  p: BoardPool; t: NoticeTheme; onOpen: () => void; divider: boolean;
  /** In Past notices: the day it left the board ("Ended 23 Dec"). */
  endedOn?: string;
}) {
  return (
    <button type="button" onClick={onOpen} className="tap" style={{
      border: 'none', ...rowFrame(t, divider), width: '100%', textAlign: 'left', background: 'transparent', cursor: 'pointer', font: 'inherit', color: 'inherit',
      WebkitTapHighlightColor: 'transparent',
    }}>
      <RowLine t={t} show={divider} />
      <DotGutter t={t} unread={false} />
      <span style={tileSlot(t)}><CategoryTile color={p.category.color} icon={p.category.icon} size={rowTileSize(t)} round={isStaffLook(t)} /></span>
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ display: 'block', fontSize: 15, fontWeight: 600, color: t.text }}>{p.title}</span>
        {p.body && <span style={{ display: 'block', fontSize: 13, color: t.muted, marginTop: 2 }}>{p.body}</span>}
        <span style={{ display: 'block', fontSize: 12, color: t.muted, marginTop: 4 }}>{p.category.name} · {endedOn ? `Ended ${dateLabel(endedOn)}` : whenLabel(p.at)}</span>
      </span>
      <RowChevron t={t} />
    </button>
  );
}

const AMBER = { text: '#b45309', bg: '#fffbeb', border: '#fcd34d' };

/** "Action required" — a real heading (the group asks something of the person) with an amber count pill (UI-CONVENTIONS §5). */
function ActionHeading({ t, count, labelId }: { t: NoticeTheme; count: number; labelId: string }) {
  // The staff look: a borderless 24 pill on the staff amber; the admin look as built.
  const pill: React.CSSProperties = isStaffLook(t)
    ? { height: 24, minWidth: 24, padding: '0 8px', border: 'none', background: STAFF.amberBg, color: STAFF.amberText }
    : { height: 20, minWidth: 20, padding: '0 6px', border: `1px solid ${AMBER.border}`, background: AMBER.bg, color: AMBER.text };
  return (
    // Named whole ("Action required, 2 notices to confirm") — the count pill is only seen.
    <h2 aria-label={`Action required, ${count} ${count === 1 ? 'notice' : 'notices'} to confirm`} style={{
      ...STAFF_H3, display: 'flex', alignItems: 'center', gap: 8, margin: 0, color: t.strong,
    }}>
      {/* The section's name: "Action required" alone (its count is the heading's). */}
      <span id={labelId}>Action required</span>
      <span aria-hidden style={{
        display: 'inline-flex', alignItems: 'center', justifyContent: 'center', boxSizing: 'border-box', borderRadius: 999, ...pill,
        fontSize: 12, fontWeight: 800, letterSpacing: 0, fontVariantNumeric: 'tabular-nums',
      }}>{count}</span>
    </h2>
  );
}

/** "Posted 1 Dec" / "Posted today" — or "Edited 2 Dec" when edited since. */
function postedLabel(n: BoardNotice): string {
  const when = whenLabel(n.editedAt ?? n.at);
  return `${n.editedAt ? 'Edited' : 'Posted'} ${when === 'Today' || when === 'Yesterday' ? when.toLowerCase() : when}`;
}

/**
 * A notice waiting for this person's confirmation (UI-CONVENTIONS §5 "Action required on the board"): the whole card is
 * one button opening the notice — where "I've read this" ends the reading. "Review notice" only looks like a button.
 */
function ActionCard({ n, t, onOpen, isMobile }: { n: BoardNotice; t: NoticeTheme; onOpen: () => void; isMobile: boolean }) {
  const metaId = useId();
  const effectiveId = useId();
  const staff = isStaffLook(t);
  // The staff look: a 999 pill, heavier, 40 tall at desktop width; the admin look as built.
  const ctaSize: React.CSSProperties = isMobile ? { width: '100%', height: 44 } : { width: 'fit-content', height: staff ? 40 : 36, padding: '0 16px' };
  return (
    <button type="button" onClick={onOpen} className="action-card" aria-label={`Review notice: ${n.title}`}
      aria-describedby={n.effectiveFrom ? `${metaId} ${effectiveId}` : metaId} style={{
      display: 'block', width: '100%', boxSizing: 'border-box', padding: 16, textAlign: 'left', background: t.card,
      border: staff ? 'none' : `1px solid ${t.border}`, borderRadius: t.radius, cursor: 'pointer', font: 'inherit', color: 'inherit',
    }}>
      <span style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <CategoryTile color={n.category.color} icon={n.category.icon} size={44} round={staff} />
        <span id={metaId} style={{ minWidth: 0, fontSize: 13, fontWeight: 600, color: t.muted }}>{n.category.name} · {postedLabel(n)}</span>
      </span>
      <span style={{
        display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical', overflow: 'hidden', overflowWrap: 'anywhere', marginTop: 12,
        fontSize: 20, fontWeight: 800, lineHeight: 1.25, letterSpacing: '-0.01em', color: t.strong,
      }}>{n.title}</span>
      {/* The day it takes effect, when HR set one (BR-NB-145) — nothing shows without it. */}
      {n.effectiveFrom && (
        <span id={effectiveId} style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 4, fontSize: 14, fontWeight: 700, color: t.text }}>
          <FontAwesomeIcon icon={faCalendarCheck} aria-hidden style={{ fontSize: 13, color: t.muted }} />{effectiveLabel(n.effectiveFrom)}
        </span>
      )}
      <span aria-hidden className="action-card-cta" style={{
        display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 16, borderRadius: staff ? 999 : 12, background: t.soft,
        color: accentText(t), fontSize: 15, fontWeight: staff ? 800 : 700, boxSizing: 'border-box', ...ctaSize,
      }}>
        Review notice<FontAwesomeIcon icon={faArrowRight} style={{ fontSize: 13 }} />
      </span>
    </button>
  );
}

/** The last row of the Upcoming events card with 3 or more upcoming: "See all 5 events" — opens the board on Events. */
function SeeAllEventsRow({ t, count, onOpen }: { t: NoticeTheme; count: number; onOpen: () => void }) {
  const staff = isStaffLook(t);
  return (
    <button type="button" onClick={onOpen} className="tap" style={{
      display: 'flex', alignItems: 'center', width: '100%', minHeight: 44, padding: staff ? '0 16px 0 68px' : '0 14px 0 78px', textAlign: 'left',
      border: 'none', borderTop: `1px solid ${t.border}`, background: 'transparent', cursor: 'pointer', font: 'inherit',
      fontSize: 14, fontWeight: staff ? 800 : 700, color: accentText(t), WebkitTapHighlightColor: 'transparent',
    }}>
      <span style={{ flex: 1 }}>See all {count} events</span>
      <RowChevron t={t} />
    </button>
  );
}

/** The board's groups: Action required (a card per notice), New students, Pinned, Upcoming events, School visits, Latest — each a card of rows. */
export function NoticeGroups({ items, t, onOpen, onOpenEvent, onOpenPool, onHideNews, highlightNews, headerEnd, allEvents, viewKind }: {
  items: BoardItem[]; t: NoticeTheme; onOpen: (id: string) => void; onHideNews?: (n: BoardNews) => void; highlightNews?: string | null;
  /** A one-kind view's kind (its line names it, so the news group is headed "Pinned"); none on the whole board. */
  viewKind?: string | null;
  /** Opens a school event (its own page under Notices). */
  onOpenEvent: (id: string) => void;
  /** Opens a published team pool (My Pay's pools, on its quarter). */
  onOpenPool: (p: BoardPool) => void;
  /** Shown at the end of the first group's heading line (the board's Drafts / Past notices links — design: board length). */
  headerEnd?: React.ReactNode;
  /** With 3 or more upcoming events on the whole board: the "See all" row ending the Upcoming events card. */
  allEvents?: { count: number; onOpen: () => void };
}) {
  const { isMobile } = useIsMobile();
  const idBase = useId();
  const headingId = (group: string) => `${idBase}-${group}`;
  return (
    <>
      {boardGroups(items, viewKind).map((g, n) => {
        if (g.key === 'confirm') {
          // Action required: a real heading and a card per notice (only notices ever wait), never one shared card.
          const notices = g.items.filter((i): i is BoardNotice => i.type === 'NOTICE');
          const heading = <ActionHeading t={t} count={notices.length} labelId={headingId(g.key)} />;
          return (
            <section key={g.key} aria-labelledby={headingId(g.key)} style={{ marginBottom: 24 }}>
              {n === 0 && headerEnd
                ? <HeadingLine t={t} label={g.label} heading={heading} end={headerEnd} isMobile={isMobile} />
                : <div style={{ margin: '0 2px 12px' }}>{heading}</div>}
              <div data-board-card style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                {notices.map(i => <ActionCard key={i.id} n={i} t={t} isMobile={isMobile} onOpen={() => onOpen(i.id)} />)}
              </div>
            </section>
          );
        }
        return (
          // Named by its heading; a group with none (the board's first, unlabelled) is just "Notices".
          <section key={g.key} {...(g.label ? { 'aria-labelledby': headingId(g.key) } : { 'aria-label': 'Notices' })} style={{ marginBottom: 24 }}>
            {n === 0 && headerEnd
              ? <HeadingLine t={t} label={g.label} labelId={headingId(g.key)} end={headerEnd} isMobile={isMobile} />
              : g.label && <GroupLabel t={t} label={g.label} id={headingId(g.key)} />}
            <div data-board-card style={cardStyle(t)}>
              {g.items.map((i, k) => i.type === 'NOTICE'
                ? <NoticeRow key={i.id} n={i} t={t} divider={k > 0} onOpen={() => onOpen(i.id)} />
                : i.type === 'EVENT'
                  ? <EventRow key={i.id} e={i} t={t} divider={k > 0} upcoming onOpen={() => onOpenEvent(i.id)} />
                  : i.type === 'VISIT'
                    ? <VisitRow key={i.id} v={i} t={t} divider={k > 0} />
                    : i.type === 'TEAM_POOL' || i.type === 'ANNUAL_BONUS'
                      ? <PoolRow key={i.id} p={i} t={t} divider={k > 0} onOpen={() => onOpenPool(i)} />
                      : <SchoolNewsRow key={i.id} n={i} t={t} divider={k > 0} highlight={highlightNews === i.id} onHide={onHideNews ? () => onHideNews(i) : undefined} />)}
              {g.key === 'events' && allEvents && allEvents.count >= 3 && <SeeAllEventsRow t={t} count={allEvents.count} onOpen={allEvents.onOpen} />}
            </div>
          </section>
        );
      })}
    </>
  );
}

/** Three rows of real height in the real card — shown only when loading takes over 250 ms (useDelayedFlag). */
export function NoticeSkeleton({ t }: { t: NoticeTheme }) {
  if (isStaffLook(t)) return <StaffSkeleton t={t} />;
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

/** The staff look's skeleton: three rows of a 40 circle and two round bars, all hairline lilac. */
function StaffSkeleton({ t }: { t: NoticeTheme }) {
  const bar = (w: string | number, h: number): React.CSSProperties => ({ width: w, height: h, flexShrink: 0, borderRadius: 999, background: t.border });
  return (
    <div aria-busy="true" aria-label="Loading notices" style={{ ...cardStyle(t), padding: '4px 0' }}>
      {[0, 1, 2].map(i => (
        <div key={i} style={{ display: 'flex', gap: 12, padding: '12px 16px 12px 28px' }}>
          <span style={bar(40, 40)} />
          <span style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 8, paddingTop: 4 }}><span style={bar('60%', 12)} /><span style={bar('85%', 10)} /></span>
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
  const staff = isStaffLook(t);
  // The staff look: a soft lilac row, no edge, the file in a lilac circle; the admin look as built.
  const row: React.CSSProperties = staff
    ? { border: 'none', borderRadius: STAFF_RADIUS.tile, background: STAFF.lilacSoft }
    : { border: '1px solid #eceef2', borderRadius: 12, background: '#fff' };
  const tile: React.CSSProperties = staff
    ? { borderRadius: STAFF_RADIUS.pill, background: STAFF.lilac, color: STAFF.dusk }
    : { borderRadius: 10, background: '#f1f5f9', color: '#475569' };
  return (
    <div style={{ marginTop: 16 }}>
      {photos.length > 0 && <PrivateAttachments files={photos} cacheKey={['staff-notice-file', noticeId]} load={fileId => fetchNoticeAttachment(noticeId, fileId)} />}
      {pdfs.map(f => (
        <button key={f.id} type="button" onClick={() => void openPdf(f)} className={staff ? 'tap kc-press-row' : 'tap'} style={{
          display: 'flex', alignItems: 'center', gap: 12, width: '100%', minHeight: 56, marginTop: 8, padding: '8px 12px', textAlign: 'left',
          ...row, cursor: 'pointer', font: 'inherit', color: t.text,
        }}>
          {/* Neutral, not red — red means a problem here. */}
          <span aria-hidden style={{ width: 36, height: 36, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', ...tile, fontSize: 16 }}>
            <FontAwesomeIcon icon={faFilePdf} />
          </span>
          <span style={{ flex: 1, minWidth: 0 }}>
            <span style={{ display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontSize: 15, fontWeight: 600 }}>{f.name}</span>
            <span style={{ display: 'block', fontSize: 12, color: t.muted }}>PDF · {fileSizeLabel(f.size)}</span>
          </span>
          <FontAwesomeIcon icon={faArrowUpRightFromSquare} aria-hidden style={{ fontSize: 12, color: staff ? STAFF.chevron : '#94a3b8' }} />
        </button>
      ))}
      {problem && <div role="alert" style={{ marginTop: 6, fontSize: 12, fontWeight: 700, color: staff ? STAFF.errorText : '#b91c1c' }}>{problem}</div>}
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

interface StateCardProps extends StaffStateCardProps { t: NoticeTheme }

/** An empty / error card: a title, an optional line, an optional button — in the staff look centred, with a circle icon. */
export function StateCard(props: StateCardProps) {
  if (isStaffLook(props.t)) return <StaffStateCard {...props} />;
  const { t, title, body, action, role, tone } = props;
  return (
    <div role={role ?? (tone === 'error' ? 'alert' : undefined)} style={{ ...cardStyle(t), padding: 16 }}>
      <div style={{ fontSize: 15, fontWeight: 700, color: t.text }}>{title}</div>
      {body && <div style={{ fontSize: 14, color: t.muted, marginTop: 4, lineHeight: 1.5 }}>{body}</div>}
      {action && (
        // A retry under way: "Trying again…", off until it answers.
        <button type="button" onClick={action.onClick} disabled={action.busy} className="tap" style={{
          marginTop: 12, minHeight: 36, padding: '0 14px', borderRadius: 999, border: 'none', background: t.soft, color: action.busy ? t.muted : t.accent,
          fontSize: 13, fontWeight: 700, fontFamily: 'inherit', cursor: action.busy ? 'default' : 'pointer',
        }}>{action.busy ? 'Trying again…' : action.label}</button>
      )}
    </div>
  );
}

