import type { CSSProperties, ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faEye } from '@fortawesome/free-solid-svg-icons';
import type { IconDefinition } from '@fortawesome/fontawesome-svg-core';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import { useDelayedFlag } from '../../hooks/useDelayedFlag.js';
import { useSignedInUser } from '../../utils/signedInUser.js';
import { viewedStaffId } from '../../utils/staffAppWindow.js';
import LoadingSpinner from '../../components/common/LoadingSpinner.js';
import { TEACHER_CONTENT_TOP } from '../../components/common/TeacherTopBar.js';
import { TEACHER_WASH_FULL } from '../../components/common/teacherPageBg.js';
import { isOwnRewardsView, isPreview } from './rewardsViewer.js';
import { malaysiaDay } from '../../utils/malaysiaDate.js';
import type { PointsRewardItem, RewardRedemption } from '../../api/points.js';

// The staff Rewards pages' shared frame (UI-CONVENTIONS §5; FB-102): Home's section eyebrow, white hairline cards,
// 24 between sections, the four states, and the view-only band for anyone who isn't the owner (BR-PTS-33, 34).

export const RC = {
  text: '#0f172a',
  strong: '#334155',
  sub: '#475569',
  muted: '#64748b',
  border: '#eceef2',
  hairline: '#eef0f3',
  accent: '#7c3aed',
  accentSoft: '#f5f3ff',
  green: '#047857',
  amber: '#b45309',
  red: '#b91c1c',
} as const;

export const fmtPts = (n: number) => n.toLocaleString('en-MY');
/** What a reward still costs past the balance: "1 more point", "150 more points". */
export const morePts = (n: number) => `${fmtPts(n)} more ${n === 1 ? 'point' : 'points'}`;

/** Why the owner can't redeem this reward now, or null when they can (BR-PTS-202): sold out first, then too few points. */
export const cantRedeem = (item: Pick<PointsRewardItem, 'stock' | 'cost'>, balance: number): string | null =>
  item.stock === 'out' ? 'Sold out — check again later.'
    : item.cost > balance ? `You need ${morePts(item.cost - balance)}.`
    : null;

/** The Malaysian day a reward was cancelled ('YYYY-MM-DD' for `fmtDay`) — its redeemed day if the time wasn't kept. */
export const cancelledDay = (r: Pick<RewardRedemption, 'cancelledAt' | 'redeemedDate'>): string =>
  r.cancelledAt ? malaysiaDay(new Date(r.cancelledAt)) : r.redeemedDate;

/** The Malaysian day a reward was received — its redeemed day if the time wasn't kept. */
export const deliveredDay = (r: Pick<RewardRedemption, 'deliveredAt' | 'redeemedDate'>): string =>
  r.deliveredAt ? malaysiaDay(new Date(r.deliveredAt)) : r.redeemedDate;

/** Still on its way: in the wallet (Requested) or being arranged — not yet received or cancelled. */
export const isWaiting = (r: Pick<RewardRedemption, 'status'>): boolean => r.status === 'redeemed' || r.status === 'pending';

/** Received and still theirs to use: not used, not expired — Rewards' Ready to use (asked to use included, its pill says so). */
export const isHeld = (r: Pick<RewardRedemption, 'status' | 'expired'>): boolean =>
  (r.status === 'delivered' && !r.expired) || r.status === 'use_requested';

/** The Malaysian day its use was approved — its received day if the time wasn't kept. */
export const usedDay = (r: Pick<RewardRedemption, 'usedAt' | 'deliveredAt' | 'redeemedDate'>): string =>
  r.usedAt ? malaysiaDay(new Date(r.usedAt)) : deliveredDay(r);

/** When a past reward ended (received or cancelled), for newest-first order on Past rewards and in Rewards' Received (BR-PTS-66, 149). */
export const endedAt = (r: Pick<RewardRedemption, 'deliveredAt' | 'cancelledAt' | 'updatedAt'>): string =>
  r.deliveredAt ?? r.cancelledAt ?? r.updatedAt;

/** "3 Dec" this year, "3 Dec 2025" otherwise. Ledger and redemption dates are Malaysian 'YYYY-MM-DD'. */
export function fmtDay(iso: string): string {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  const sameYear = y === new Date().getFullYear();
  return date.toLocaleDateString('en-MY', { day: 'numeric', month: 'short', ...(sameYear ? {} : { year: 'numeric' }), timeZone: 'UTC' });
}

/**
 * Whether the person looking is the owner of these points. Only the owner redeems; a manager, HR, an admin or the
 * Settings preview (?preview=1) sees the page with Redeem off (BR-PTS-33, 34).
 */
export function useRewardsViewer(teacherId: string | undefined): {
  isOwner: boolean; preview: boolean; link: (path: string) => string;
} {
  const user = useSignedInUser();
  const { search } = useLocation();
  const preview = isPreview(search);
  // A preview stays a preview on every rewards page it opens.
  const link = (path: string) => (preview ? `${path}${path.includes('?') ? '&' : '?'}preview=1` : path);
  // A View Staff App window shows the person's own screens as they see them (user, 2026-12-29); the server refuses any
  // change there (ADR 0067) and the View only pill says so.
  const viewing = !preview && !!teacherId && viewedStaffId() === teacherId;
  return { isOwner: viewing || isOwnRewardsView(teacherId, user?.teacherId, search), preview, link };
}

/** The staff app's font stack (as Notices); one place to change when the staff font is settled. */
const STAFF_FONT = '"Nunito", "Segoe UI", Roboto, Arial, sans-serif';

/**
 * Page frame: phone gutters 16, title 30/800 (24 on wider screens), max 640. A page about one item leaves the title out
 * and makes the item's name its h1 (the top bar already says what kind of page it is).
 * `fullWash`: on a phone, violet all the way down instead of just behind the title (the Leaderboard).
 */
export function RewardsFrame({ title, fullWash = false, children }: { title?: string; fullWash?: boolean; children: ReactNode }) {
  const { isMobile } = useIsMobile();
  const full = fullWash && isMobile;
  return (
    <div data-own-wash={full || undefined} style={{
      paddingTop: isMobile ? TEACHER_CONTENT_TOP : 32, paddingLeft: isMobile ? 16 : 32,
      paddingRight: isMobile ? 16 : 32, paddingBottom: 24, fontFamily: STAFF_FONT,
      ...(full ? { background: TEACHER_WASH_FULL, flex: 1 } : null),
    }}>
      <div style={{ maxWidth: 640, margin: '0 auto' }}>
        {title && (
          <h1 tabIndex={-1} style={{
            outline: 'none', margin: '0 0 16px', paddingLeft: 2, fontSize: isMobile ? 30 : 24, fontWeight: 800,
            color: RC.strong, letterSpacing: '-0.02em',
          }}>
            {title}
          </h1>
        )}
        {children}
      </div>
    </div>
  );
}

export const sectionGap: CSSProperties = { marginBottom: 24 };

/** Section heading on the staff scale: 20 / 800, sentence case (matches Home, My Pay, Rewards). `flush`: no margin of its own, inside a row that spaces it. */
export function SectionLabel({ id, children, flush = false }: { id?: string; children: ReactNode; flush?: boolean }) {
  return (
    <h2 id={id} style={{
      margin: flush ? 0 : '0 2px 12px', fontSize: 20, fontWeight: 800, color: RC.text,
      letterSpacing: '-0.01em', lineHeight: 1.25,
    }}>
      {children}
    </h2>
  );
}

export const card: CSSProperties = { background: '#fff', border: `1px solid ${RC.border}`, borderRadius: 16 };

/** Long lists show this many, then this many more as you scroll. */
export const PAGE = 20;

/**
 * Loading (spinner only after 250 ms) or error with Retry, inside a card — or `bare`, without the card's own look (inside
 * a card that stays drawn, like the balance card). Null once there's data.
 */
export function LoadState({ loading, error, onRetry, what, bare = false }: {
  loading: boolean; error: boolean; onRetry: () => void; what: string; bare?: boolean;
}) {
  const showSpinner = useDelayedFlag(loading);
  const box: CSSProperties = bare ? {} : card;
  if (error) {
    return (
      <div role="alert" style={{ ...box, padding: bare ? 0 : 20, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
        <span style={{ fontSize: 15, color: RC.strong }}>Couldn’t load {what}.</span>
        <button type="button" onClick={onRetry} style={textButton}>Retry</button>
      </div>
    );
  }
  if (loading) {
    return (
      <div style={{ ...box, minHeight: bare ? 66 : 120, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        {showSpinner && <LoadingSpinner inline label={`Loading ${what}`} />}
      </div>
    );
  }
  return null;
}

/** "Nothing yet" inside a card: the title, and an optional line under it. One look in every view. */
export function EmptyCard({ children, line }: { children: ReactNode; line?: ReactNode }) {
  return (
    <div style={{ ...card, padding: 20 }}>
      <p style={{ margin: 0, fontSize: 15, color: RC.strong }}>{children}</p>
      {line && <p style={{ margin: '4px 0 0', fontSize: 13, color: RC.muted }}>{line}</p>}
    </div>
  );
}

/** Only the owner asks for points for a colleague: "Only Amelia can use this." / "… can see this." (ADR 0045). */
export const onlyOwnerCanUse = (name: string | null | undefined, verb: 'use' | 'see' = 'use') => `Only ${name ?? 'they'} can ${verb} this.`;

/** Why a viewer can't redeem: "Only Amelia can …", or "Only they can …" before the name has loaded. */
export const onlyOwnerCan = (name: string | null | undefined) => `Only ${name ?? 'they'} can redeem.`;

/** "you redeem" for the owner, "Amelia redeems" for anyone else, "they redeem" while the name isn't known. */
export const whoDoes = (isOwner: boolean, name: string | null | undefined, verb: string) =>
  isOwner ? `you ${verb}` : name ? `${name} ${verb}s` : `they ${verb}`;

/** The band's id, for a control that's off because the viewer isn't the owner to point aria-describedby at. */
export const VIEW_ONLY_BAND_ID = 'rewards-view-only';

/**
 * Shown under the title when the person looking isn't the owner. `item` is for one redeemed reward, where there's
 * nothing to redeem: just "Viewing Amelia's reward." `text` replaces the sentence on a page with nothing to spend
 * (the Leaderboard: "Viewing the Leaderboard as Amelia sees it."). `what` names a list with nothing to spend on it
 * ("past rewards" → "Viewing Amelia's past rewards.").
 */
export function ViewOnlyBand({ name, preview, item = false, text, what }: {
  name: string | null | undefined; preview: boolean; item?: boolean; text?: ReactNode; what?: string;
}) {
  // In the View Staff App window the floating "View only" pill already says it (user, 2026-12-28).
  if (viewedStaffId()) return null;
  const whose = name ? `${name}’s` : 'someone else’s';
  return (
    <div id={VIEW_ONLY_BAND_ID} role="note" style={{
      display: 'flex', alignItems: 'flex-start', gap: 10, padding: '12px 16px', marginBottom: 24,
      background: '#f1f5f9', borderRadius: 12, fontSize: 13, color: RC.sub, lineHeight: 1.45,
    }}>
      <FontAwesomeIcon icon={faEye} style={{ marginTop: 2, color: RC.muted }} />
      <span>{text ?? <>{preview ? 'Preview of' : 'Viewing'} {whose} {what ? `${what}.` : item ? 'reward.' : <>rewards. {onlyOwnerCan(name)}</>}</>}</span>
    </div>
  );
}

/** Quiet text button, 44 high for touch. */
export const textButton: CSSProperties = {
  minHeight: 44, padding: '0 8px', margin: '0 -8px', border: 'none', background: 'none',
  color: RC.accent, fontSize: 15, fontWeight: 700, fontFamily: 'inherit', cursor: 'pointer',
};

/** Filled primary, 48 high. */
export const primaryButton: CSSProperties = {
  display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, width: '100%', minHeight: 48,
  border: 'none', borderRadius: 12, background: RC.accent, color: '#fff',
  fontSize: 15, fontWeight: 700, fontFamily: 'inherit', cursor: 'pointer', textDecoration: 'none',
};

/** A control the viewer can't use: still there, greyed (not faded — fading fails contrast), with the reason in words under it. */
export const offStyle: CSSProperties = { background: '#f1f5f9', color: RC.muted, borderColor: '#f1f5f9', cursor: 'default' };

/** A reward's icon in a soft violet tile. */
export function Tile({ icon }: { icon: IconDefinition }) {
  return (
    <span aria-hidden style={{
      width: 36, height: 36, borderRadius: 10, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center',
      background: RC.accentSoft, color: RC.accent, fontSize: 15,
    }}>
      <FontAwesomeIcon icon={icon} />
    </span>
  );
}

/** A status word with its icon (never colour alone). */
export function StatusPill({ label, color, bg, icon }: { label: string; color: string; bg: string; icon: IconDefinition }) {
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center', gap: 5, padding: '3px 8px', borderRadius: 999,
      background: bg, color, fontSize: 13, fontWeight: 700, whiteSpace: 'nowrap',
    }}>
      <FontAwesomeIcon icon={icon} style={{ fontSize: 12 }} /> {label}
    </span>
  );
}
