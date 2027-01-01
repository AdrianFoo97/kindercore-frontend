import { useEffect, useState, useMemo, type CSSProperties, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faLock, faXmark, faCheck, faCircle, faCircleCheck, faStar } from '@fortawesome/free-solid-svg-icons';
import { MissionWithProgress, MissionCategory } from '../../api/career-missions.js';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import { useCategoryMeta } from '../../utils/missionCategoryIcons.js';
import { PHONE_POPUP_CLASS, PHONE_POPUP_CSS, PHONE_POPUP_MAX_HEIGHT, PHONE_POPUP_PADDING } from '../common/phonePopup.js';
import { STAFF } from '../common/staffTheme.js';
import { categoryToneStyle } from '../common/categoryTone.js';
import RingTile, { RING_TILE_CSS } from './RingTile.js';
import { useScrollLock } from '../../hooks/useScrollLock.js';

// Skill Badges — capability identities the teacher earns by completing
// real missions, not decorative points. Shared between the HR career
// view and the teacher-facing My Career hub so both surfaces agree on
// "unlocked / in progress / locked" framing.
//
// Mobile: horizontal scroll row of compact tappable cards + a centred
// pop-up detail (never a bottom sheet). Desktop: wrapped grid with the
// same card design + a centered modal on tap.

const C = {
  text:      '#0f172a',
  textSub:   '#3f4b5c',
  muted:     '#64748b',
  mutedSoft: '#64748b',
  card:      '#ffffff',
  cardBorder:'#eceef2',
  divider:   '#eef0f3',
  slateSoft: '#f1f5f9',
};
/** The staff app's "done" green: an earned medal's ring and tick. */
const EARNED_FILL = '#16A34A';
const PIP_SHADOW = '0 1px 3px rgba(46,16,101,.15)';
const SP = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 24 };
const TRANSITION = 'all 160ms cubic-bezier(0.4, 0, 0.2, 1)';

export type BadgeState = 'unlocked' | 'in_progress' | 'locked';

export interface BadgeView {
  category: MissionCategory;
  total: number;
  completed: number;
  state: BadgeState;
  meta: ReturnType<ReturnType<typeof useCategoryMeta>['getMeta']>;
}

// Shared hook — computes the sorted list of badge views from a
// teacher's missions. Used by the My Career strip and the dedicated
// Skill Badges gallery page. Centralises the unlocked / in-progress
// / locked tiering + sort logic so both surfaces show the same
// ordering.
export function useBadgeViews(missions: MissionWithProgress[]): BadgeView[] {
  const { categories, getMeta } = useCategoryMeta();
  return useMemo<BadgeView[]>(() => {
    const byCategory = new Map<MissionCategory, { total: number; completed: number }>();
    for (const m of missions) {
      const slot = byCategory.get(m.category) ?? { total: 0, completed: 0 };
      slot.total++;
      if (m.progress?.status === 'COMPLETED') slot.completed++;
      byCategory.set(m.category, slot);
    }
    return categories
      .filter(c => byCategory.has(c.code))
      .map<BadgeView>(c => {
        const { total, completed } = byCategory.get(c.code)!;
        const state: BadgeState =
          total > 0 && completed === total ? 'unlocked'
          : completed > 0 ? 'in_progress'
          : 'locked';
        return { category: c.code, total, completed, state, meta: getMeta(c.code) };
      })
      .sort((a, b) => {
        const tier = (s: BadgeState) => s === 'unlocked' ? 0 : s === 'in_progress' ? 1 : 2;
        const ta = tier(a.state), tb = tier(b.state);
        if (ta !== tb) return ta - tb;
        if (ta === 1) {
          const pa = a.completed / a.total, pb = b.completed / b.total;
          if (pa !== pb) return pb - pa;
        }
        return 0;
      });
  }, [missions, categories, getMeta]);
}

export function AchievementStrip({ missions, compact = false, limit }: {
  missions: MissionWithProgress[];
  /** Compact mode skips the section title/subtitle, drops the status
   *  pill from each card, and renders smaller medallions so the strip
   *  can ride inside a hero card without dominating it. */
  compact?: boolean;
  /** Cap the number of badges rendered. Useful for the My Career
   *  hub where the strip acts as a teaser and the rest live behind
   *  a "View all" toggle. Omit to show every badge. */
  limit?: number;
}) {
  const { isMobile } = useIsMobile();
  const [openCategory, setOpenCategory] = useState<MissionCategory | null>(null);
  const badges = useBadgeViews(missions);

  if (badges.length === 0) return null;

  // Cap the rendered list when a limit is set. Sort already pushes
  // unlocked → in-progress → locked, so the first N are the most
  // meaningful badges to surface as a teaser.
  const visibleBadges = limit != null ? badges.slice(0, limit) : badges;

  const openBadge = openCategory ? badges.find(b => b.category === openCategory) ?? null : null;
  const openMissions = openCategory ? missions.filter(m => m.category === openCategory) : [];

  return (
    <div>
      {!compact && (
        <div style={{ marginBottom: SP.md }}>
          <div style={{
            fontSize: 11, fontWeight: 700, color: C.muted,
            textTransform: 'uppercase' as const, letterSpacing: '0.08em',
            marginBottom: 4,
          }}>Skill Badges</div>
          <div style={{
            fontSize: 12, fontWeight: 500, color: C.mutedSoft, lineHeight: 1.45,
          }}>
            Earn badges by completing real teaching milestones.
          </div>
        </div>
      )}

      {/* Mobile = horizontal scroll, desktop = wrap grid. The negative
          horizontal margin on mobile lets cards run to the screen edge
          for a "swipeable shelf" feel while the title above stays in
          the section's padding. */}
      <div
        className="kc-skill-strip"
        style={isMobile ? {
          display: 'flex', gap: SP.sm,
          overflowX: 'auto' as const, overflowY: 'hidden' as const,
          scrollSnapType: 'x mandatory' as any,
          WebkitOverflowScrolling: 'touch' as any,
          margin: `0 -${SP.md}px`,
          padding: `4px ${SP.md}px ${SP.sm}px`,
        } : {
          display: 'flex', gap: SP.lg,
          flexWrap: 'wrap', justifyContent: 'flex-start',
        }}
      >
        <style>{`
          .kc-skill-strip::-webkit-scrollbar { display: none; }
          .kc-skill-strip { scrollbar-width: none; }
          @media (prefers-reduced-motion: no-preference) {
            .kc-badge-card:active { transform: scale(0.97); }
          }
          ${compact ? RING_TILE_CSS : ''}
        `}</style>
        {visibleBadges.map(b => (compact ? (
          <SkillBadgeTile key={b.category} badge={b} onTap={() => setOpenCategory(b.category)} width={isMobile ? 104 : 116} />
        ) : (
          <BadgeCard key={b.category} badge={b} onTap={() => setOpenCategory(b.category)} isMobile={isMobile} />
        )))}
      </div>

      {openBadge && (
        <BadgeDetailSheet
          badge={openBadge}
          relatedMissions={openMissions}
          onClose={() => setOpenCategory(null)}
          isMobile={isMobile}
        />
      )}
    </div>
  );
}

// ── Badge card ───────────────────────────────────────────────────────────────
// Compact tappable tile. Three visual states keep status legible
// without dense text inside the card itself.

function BadgeCard({ badge, onTap, isMobile }: {
  badge: BadgeView;
  onTap: () => void;
  isMobile: boolean;
}) {
  const { meta, total, completed, state } = badge;
  const cardWidth = isMobile ? 130 : 144;
  const iconSize = isMobile ? 56 : 64;
  const pct = total > 0 ? completed / total : 0;
  const ringDeg = Math.max(0.001, pct * 360);

  // State-driven visuals
  const isUnlocked = state === 'unlocked';
  const isLocked   = state === 'locked';
  const isInProgress = state === 'in_progress';

  const ringFill = isUnlocked
    ? meta.color
    : isInProgress
      ? `conic-gradient(${meta.color} 0deg ${ringDeg}deg, ${C.cardBorder} ${ringDeg}deg 360deg)`
      : C.cardBorder;
  const innerBg = isUnlocked
    ? `radial-gradient(circle at 30% 28%, color-mix(in srgb, ${meta.color} 22%, #fff) 0%, color-mix(in srgb, ${meta.color} 10%, #fff) 100%)`
    : isInProgress
      ? `color-mix(in srgb, ${meta.color} 12%, #fff)`
      : '#fff';
  const iconColor = isUnlocked || isInProgress ? meta.color : C.mutedSoft;
  const cardShadow = isUnlocked
    ? `0 4px 14px ${meta.color}33, 0 1px 2px rgba(15,23,42,0.04)`
    : isInProgress
      ? `0 2px 8px ${meta.color}1f, 0 1px 2px rgba(15,23,42,0.03)`
      : '0 1px 2px rgba(15,23,42,0.03)';

  const statusLabel = isUnlocked
    ? 'Unlocked'
    : isInProgress
      ? 'In progress'
      : 'Locked';
  const statusColor = isUnlocked
    ? meta.color
    : isInProgress
      ? meta.color
      : C.mutedSoft;
  const statusBg = isUnlocked
    ? `color-mix(in srgb, ${meta.color} 12%, #fff)`
    : isInProgress
      ? `color-mix(in srgb, ${meta.color} 8%, #fff)`
      : C.slateSoft;

  return (
    <button
      type="button"
      onClick={onTap}
      className="kc-badge-card"
      style={{
        display: 'flex', flexDirection: 'column', alignItems: 'center',
        flexShrink: 0,
        width: cardWidth,
        scrollSnapAlign: 'start' as any,
        padding: '14px 10px 12px',
        background: C.card,
        border: `1px solid ${isUnlocked
          ? `color-mix(in srgb, ${meta.color} 30%, ${C.cardBorder})`
          : C.cardBorder}`,
        borderRadius: 14,
        boxShadow: cardShadow,
        cursor: 'pointer',
        fontFamily: 'inherit',
        textAlign: 'center' as const,
        opacity: isLocked ? 0.78 : 1,
        transition: TRANSITION,
      }}
    >
      {/* Icon medallion */}
      <div style={{
        position: 'relative',
        width: iconSize, height: iconSize, borderRadius: '50%',
        background: ringFill,
        padding: 3, boxSizing: 'border-box',
        marginBottom: SP.sm,
        boxShadow: isUnlocked ? 'inset 0 0 0 1px rgba(255,255,255,0.4)' : 'none',
      }}>
        <div style={{
          width: '100%', height: '100%', borderRadius: '50%',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          background: innerBg,
          color: iconColor,
          fontSize: isMobile ? 18 : 22,
          filter: isLocked ? 'grayscale(0.4)' : undefined,
        }}>
          <FontAwesomeIcon icon={meta.icon} />
        </div>
        {/* Mastered = star pip; Locked = lock pip */}
        {isUnlocked && (
          <span style={{
            position: 'absolute', top: -3, right: -3,
            width: 20, height: 20, borderRadius: '50%',
            background: 'linear-gradient(135deg, #fbbf24 0%, #f59e0b 100%)',
            color: '#fff',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: 10, fontWeight: 700,
            border: '2px solid #fff',
            boxShadow: '0 2px 4px rgba(245,158,11,0.35)',
          }}><FontAwesomeIcon icon={faStar} aria-hidden /></span>
        )}
        {isLocked && (
          <span style={{
            position: 'absolute', top: -3, right: -3,
            width: 20, height: 20, borderRadius: '50%',
            background: '#fff',
            color: C.mutedSoft,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: 10,
            border: `1px solid ${C.cardBorder}`,
            boxShadow: '0 1px 2px rgba(15,23,42,0.06)',
          }}>
            <FontAwesomeIcon icon={faLock} />
          </span>
        )}
      </div>

      {/* Identity — fixed min-height so 2-line and 3-line names land
          on the same baseline across the strip. */}
      <div style={{
        fontSize: 12, fontWeight: 700,
        color: isLocked ? C.muted : C.text,
        lineHeight: 1.3,
        letterSpacing: '-0.005em',
        minHeight: 32,
        textAlign: 'center' as const,
        display: '-webkit-box' as any,
        WebkitLineClamp: 2 as any,
        WebkitBoxOrient: 'vertical' as any,
        overflow: 'hidden',
        wordBreak: 'normal' as const,
      }}>
        {meta.achievementName}
      </div>

      {/* Status pill — colour-coded. */}
      <span style={{
        marginTop: 6,
        display: 'inline-flex', alignItems: 'center', gap: 4,
        padding: '2px 8px', borderRadius: 999,
        background: statusBg, color: statusColor,
        fontSize: 10, fontWeight: 800,
        textTransform: 'uppercase' as const, letterSpacing: '0.05em',
        fontVariantNumeric: 'tabular-nums',
      }}>
        {statusLabel}
        {isInProgress && (
          <>
            <span aria-hidden style={{ opacity: 0.5 }}>·</span>
            <span>{completed}/{total}</span>
          </>
        )}
      </span>
    </button>
  );
}

// ── Medal (compact: My career) ───────────────────────────────────────────────
// A quiet medal: the category's tile inside a ring of progress, a soft contact shadow under it, the name, then how far.
// Earned: a green ring and a tick; locked (none done yet): a grey tile and a lock.

const MEDAL_SIZE = 64;
const PIP: CSSProperties = {
  position: 'absolute', width: 22, height: 22, borderRadius: '50%', boxSizing: 'border-box',
  display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 10,
};

/** The words under an earned badge: the done green (#047857 on white, 5.5:1), with its tick — never colour alone. */
const EARNED_TEXT = '#047857';

/**
 * One skill badge — the same tile on My career's teaser and the Skill badges page. A button (`onTap`) or a link (`to`);
 * `width` a fixed shelf width, or fills its grid cell when left out. `size`: the ring, 64 on the teaser.
 */
export function SkillBadgeTile({ badge, onTap, to, width, size = MEDAL_SIZE }: {
  badge: BadgeView; onTap?: () => void; to?: string; width?: number; size?: number;
}) {
  const { meta, total, completed, state } = badge;
  const earned = state === 'unlocked';
  const locked = state === 'locked';
  const label = `${meta.achievementName}, ${earned ? 'earned' : `${completed} of ${total}`}`;
  const style: CSSProperties = {
    display: 'flex', flexDirection: 'column', alignItems: 'center', flexShrink: 0, width: width ?? '100%', minWidth: 0,
    boxSizing: 'border-box', scrollSnapAlign: 'start', padding: '6px 4px', background: 'transparent', border: 'none',
    cursor: 'pointer', fontFamily: 'inherit', textAlign: 'center', textDecoration: 'none', color: 'inherit', transition: TRANSITION,
  };
  const body: ReactNode = (
    <>
      <RingTile
        size={size}
        icon={meta.icon}
        pct={total > 0 ? (completed / total) * 100 : 0}
        arcColour={earned ? EARNED_FILL : meta.color}
        tile={locked ? { background: STAFF.tileFill, color: STAFF.chevron } : categoryToneStyle(meta.color)}
      >
        {earned && (
          <span style={{ ...PIP, right: -2, bottom: -2, background: EARNED_FILL, border: '2px solid #fff', color: '#fff' }}>
            <FontAwesomeIcon icon={faCheck} />
          </span>
        )}
        {locked && (
          <span style={{ ...PIP, right: -2, top: -2, background: '#fff', boxShadow: PIP_SHADOW, color: STAFF.chevron }}>
            <FontAwesomeIcon icon={faLock} />
          </span>
        )}
      </RingTile>
      <span aria-hidden style={{
        width: Math.round(size * 0.875), height: 8, marginTop: -4, borderRadius: '50%',
        background: 'radial-gradient(closest-side, rgba(76,29,149,.12), transparent)',
      }} />
      <span style={{
        marginTop: SP.sm, fontSize: 14, fontWeight: 700, lineHeight: 1.3, color: STAFF.plum, overflowWrap: 'break-word', hyphens: 'auto',
        display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical', overflow: 'hidden',
      }}>
        {meta.achievementName}
      </span>
      <span style={{
        marginTop: 2, fontSize: 13, fontWeight: 600, color: earned ? EARNED_TEXT : STAFF.dusk, fontVariantNumeric: 'tabular-nums',
        display: 'inline-flex', alignItems: 'center', gap: 4,
      }}>
        {earned ? <><FontAwesomeIcon icon={faCircleCheck} aria-hidden style={{ fontSize: 12 }} />Earned</> : `${completed} of ${total}`}
      </span>
    </>
  );
  return to
    ? <Link to={to} aria-label={label} className="kc-badge-card kc-press" style={style}>{body}</Link>
    : <button type="button" onClick={onTap} aria-label={label} className="kc-badge-card" style={style}>{body}</button>;
}

// ── Detail sheet ─────────────────────────────────────────────────────────────
// Mobile = a centred pop-up, 16 px from the edges (UI-CONVENTIONS §5
// "Phone pop-ups" — never a bottom sheet). Desktop = centered modal.
// The backdrop, Close and Escape dismiss it. Same content: name, status, progress,
// requirement, why-it-matters, and the list of related missions with
// completion ticks.

export function BadgeDetailSheet({ badge, relatedMissions, onClose, isMobile }: {
  badge: BadgeView;
  relatedMissions: MissionWithProgress[];
  onClose: () => void;
  isMobile: boolean;
}) {
  // On a phone the page behind scrolls, so a pop-up holds it still (UI-CONVENTIONS §5).
  useScrollLock(true);
  const { meta, total, completed, state } = badge;
  const isUnlocked = state === 'unlocked';
  const isLocked = state === 'locked';
  const isInProgress = state === 'in_progress';
  const remaining = total - completed;
  const statusLabel = isUnlocked ? 'Unlocked' : isInProgress ? 'In progress' : 'Locked';
  const statusColor = isLocked ? C.muted : meta.color;
  const statusBg = isLocked ? C.slateSoft : `color-mix(in srgb, ${meta.color} 12%, #fff)`;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !e.defaultPrevented) { e.preventDefault(); onClose(); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      onClick={onClose}
      style={{
        position: 'fixed', inset: 0, zIndex: 1000,
        background: 'rgba(15,23,42,0.45)',
        backdropFilter: 'blur(2px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        boxSizing: 'border-box',
        padding: isMobile ? PHONE_POPUP_PADDING : 16,
        animation: 'kc-sheet-fade 180ms ease',
      }}
    >
      <style>{`
        @keyframes kc-sheet-fade {
          from { opacity: 0; }
          to   { opacity: 1; }
        }
        @keyframes kc-sheet-slide {
          from { transform: translateY(20px); opacity: 0; }
          to   { transform: translateY(0);    opacity: 1; }
        }
      `}</style>
      {isMobile && <style>{PHONE_POPUP_CSS}</style>}
      <div
        role="dialog" aria-modal="true" aria-label={meta.achievementName}
        className={isMobile ? PHONE_POPUP_CLASS : undefined}
        onClick={e => e.stopPropagation()}
        style={{
          background: C.card,
          width: '100%',
          maxWidth: isMobile ? 420 : 460,
          maxHeight: isMobile ? PHONE_POPUP_MAX_HEIGHT : '90vh',
          overflowY: 'auto' as const,
          overscrollBehavior: 'contain',
          boxSizing: 'border-box',
          borderRadius: isMobile ? 20 : 18,
          padding: isMobile ? '18px 18px 20px' : '22px 24px',
          boxShadow: isMobile ? '0 24px 60px rgba(15,23,42,0.25)' : '0 -8px 32px rgba(15,23,42,0.16)',
          animation: isMobile ? undefined : 'kc-sheet-slide 220ms cubic-bezier(0.4, 0, 0.2, 1)',
        }}
      >

        {/* Header — icon + name + close */}
        <div style={{
          display: 'flex', alignItems: 'flex-start', gap: 14,
          marginBottom: 16,
        }}>
          <div style={{
            width: 56, height: 56, borderRadius: '50%',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            background: isLocked ? C.slateSoft : `color-mix(in srgb, ${meta.color} 14%, #fff)`,
            color: isLocked ? C.mutedSoft : meta.color,
            fontSize: 22,
            flexShrink: 0,
            boxShadow: isUnlocked
              ? `0 4px 14px ${meta.color}33`
              : isInProgress
                ? `0 2px 8px ${meta.color}1f`
                : 'none',
          }}>
            <FontAwesomeIcon icon={isLocked ? faLock : meta.icon} />
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{
              fontSize: 10, fontWeight: 800, color: C.muted,
              textTransform: 'uppercase' as const, letterSpacing: '0.08em',
              marginBottom: 2,
            }}>
              Skill Badge
            </div>
            <h2 style={{
              margin: 0, fontSize: 18, fontWeight: 800, color: C.text,
              letterSpacing: '-0.012em', lineHeight: 1.2,
            }}>
              {meta.achievementName}
            </h2>
            <span style={{
              marginTop: 6,
              display: 'inline-flex', alignItems: 'center', gap: 6,
              padding: '3px 10px', borderRadius: 999,
              background: statusBg, color: statusColor,
              fontSize: 10, fontWeight: 800,
              textTransform: 'uppercase' as const, letterSpacing: '0.06em',
              fontVariantNumeric: 'tabular-nums',
            }}>
              {statusLabel}
              {isInProgress && (
                <>
                  <span aria-hidden style={{ opacity: 0.5 }}>·</span>
                  <span>{completed}/{total}</span>
                </>
              )}
            </span>
          </div>
          {/* On a phone the target is 44 px round the same 32 px box (the margin keeps the header's layout). */}
          <button
            type="button"
            onClick={onClose}
            style={{
              width: isMobile ? 44 : 32, height: isMobile ? 44 : 32, margin: isMobile ? -6 : 0, padding: 0,
              display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
              background: 'none', border: 'none',
              cursor: 'pointer',
              flexShrink: 0,
            }}
            aria-label="Close" title="Close"
          >
            <span aria-hidden style={{
              width: 32, height: 32, borderRadius: 8, boxSizing: 'border-box',
              display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
              background: C.slateSoft, color: C.muted,
              border: `1px solid ${C.cardBorder}`,
            }}>
              <FontAwesomeIcon icon={faXmark} style={{ fontSize: 12 }} />
            </span>
          </button>
        </div>

        {/* Progress bar (only when not locked) */}
        {!isLocked && (
          <div style={{ marginBottom: 16 }}>
            <div style={{
              position: 'relative',
              height: 8, borderRadius: 999,
              background: C.slateSoft,
              overflow: 'hidden',
            }}>
              <div style={{
                position: 'absolute', insetBlock: 0, left: 0,
                width: `${total > 0 ? (completed / total) * 100 : 0}%`,
                background: meta.color,
                borderRadius: 999,
                transition: 'width 500ms cubic-bezier(0.4, 0, 0.2, 1)',
              }} />
            </div>
            <div style={{
              marginTop: 8,
              display: 'flex', alignItems: 'baseline', justifyContent: 'space-between',
              fontSize: 12, fontWeight: 600, color: C.muted,
              fontVariantNumeric: 'tabular-nums',
            }}>
              <span><span style={{ color: C.text, fontWeight: 800 }}>{completed}</span> of {total} completed</span>
              {isInProgress && remaining > 0 && (
                <span>{remaining} to unlock</span>
              )}
              {isUnlocked && (
                <span style={{ color: meta.color, fontWeight: 800 }}>Mastered <FontAwesomeIcon icon={faStar} aria-hidden /></span>
              )}
            </div>
          </div>
        )}

        {/* Requirement */}
        <DetailSection title="Requirement">
          {isUnlocked
            ? `All ${total} ${meta.label.toLowerCase()} missions complete.`
            : `Complete ${total} ${meta.label.toLowerCase()} mission${total === 1 ? '' : 's'} to unlock this badge.`}
        </DetailSection>

        {/* Why it matters */}
        {meta.description && (
          <DetailSection title="Why it matters">
            {meta.description}
          </DetailSection>
        )}

        {/* Related missions */}
        {relatedMissions.length > 0 && (
          <DetailSection title={`Related Missions (${relatedMissions.length})`}>
            <ul style={{
              margin: '4px 0 0', padding: 0, listStyle: 'none',
              display: 'flex', flexDirection: 'column', gap: 8,
            }}>
              {relatedMissions.map(m => {
                const done = m.progress?.status === 'COMPLETED';
                return (
                  <li key={m.id} style={{
                    display: 'flex', alignItems: 'flex-start', gap: 10,
                    padding: '8px 10px',
                    background: done
                      ? `color-mix(in srgb, ${meta.color} 6%, #fff)`
                      : C.slateSoft,
                    border: `1px solid ${done
                      ? `color-mix(in srgb, ${meta.color} 22%, ${C.cardBorder})`
                      : C.cardBorder}`,
                    borderRadius: 10,
                  }}>
                    <span style={{
                      width: 18, height: 18, borderRadius: '50%',
                      display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                      background: done ? meta.color : '#fff',
                      color: done ? '#fff' : C.mutedSoft,
                      border: `1px solid ${done ? meta.color : C.cardBorder}`,
                      fontSize: 10,
                      flexShrink: 0,
                      marginTop: 1,
                    }}>
                      <FontAwesomeIcon icon={done ? faCheck : faCircle} />
                    </span>
                    <span style={{
                      fontSize: 13, fontWeight: 600,
                      color: done ? C.text : C.textSub,
                      lineHeight: 1.4,
                      textDecoration: done ? 'line-through' : undefined,
                      textDecorationColor: done ? C.mutedSoft : undefined,
                    }}>
                      {m.title}
                    </span>
                  </li>
                );
              })}
            </ul>
          </DetailSection>
        )}
      </div>
    </div>
  );
}

function DetailSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div style={{ marginBottom: 14 }}>
      <div style={{
        fontSize: 10, fontWeight: 800, color: C.muted,
        textTransform: 'uppercase' as const, letterSpacing: '0.08em',
        marginBottom: 6,
      }}>
        {title}
      </div>
      <div style={{
        fontSize: 13, fontWeight: 500, color: C.textSub,
        lineHeight: 1.55, letterSpacing: '-0.003em',
      }}>
        {children}
      </div>
    </div>
  );
}
