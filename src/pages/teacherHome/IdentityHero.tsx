import type { ReactNode } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import type { IconDefinition } from '@fortawesome/fontawesome-svg-core';
import { faFlag, faSeedling, faStar, faTrophy } from '@fortawesome/free-solid-svg-icons';
import { uploadUrl } from '../../api/upload.js';
import MyAvatar from '../../components/common/MyAvatar.js';
import { GOLD } from '../teacherPay/benefits/benefitsTheme.js';
import { STAFF } from '../../components/common/staffTheme.js';
import { HERO_BODY, HERO_WHO, RING, RING_R, RING_STROKE, heroFrame } from './heroLayout.js';
import ToyShelf from './ToyShelf.js';

// Teacher Home → the identity card (user, 2026-12-24; the warm redesign approved 2026-12-30). A toy shelf across the top
// (decoration), their favourite icon in a white circle top-right; their photo inside a progress ring (how close they are
// to the next rank) overlapping the shelf, the rank badge worn on its corner; beside it a greeting by the Malaysian clock
// and their name. Below: a gold "High performer" pill when it applies, their rank with its level stars, a track with a
// flag at the goal and one violet line ("11% of the way to Shadow Principal"). Under one hairline, their strengths row
// (Home's link to My strengths); none, no hairline. My career is the first Pay & growth tile, so the card is not a link.
// A High Performer's card is dressed in gold, like the high-performer benefits.

/** The photo inside the ring, with a white edge. */
const PHOTO = RING - RING_STROKE * 2;
const PHOTO_EDGE = 3;
const AVATAR = PHOTO - PHOTO_EDGE * 2;
/** The rank badge, worn on the photo — its own shape (a shield), no plate behind it. */
const BADGE = 30;
const CIRCUMFERENCE = 2 * Math.PI * RING_R;

/** A High Performer's ring: one full, solid ring of the Pay page's High Performer gold (progress is in the track below). */
const GOLD_RING = GOLD.ring;
const GOLD_GLOW = '0 0 0 2px rgba(234,179,8,0.22), 0 2px 10px rgba(234,179,8,0.30)';

const C = {
  accent: STAFF.violet, track: STAFF.track, card: STAFF.card, hairline: STAFF.hairline, star: '#f59e0b',
  /** The favourite icon's colour, whichever icon it is (the approved mock-up's seedling green). */
  icon: '#15803d',
};
export interface HeroProgress {
  /** 0–100 toward the next rank (the ring and the track). */
  pct: number;
  /** "11% of the way to Shadow Principal", "Ready for what's next", "Top role reached". */
  label: string;
}

interface Props {
  name: string;
  /** "Good morning," above the name (Home: by the Malaysian clock); left out, the name alone. */
  greeting?: string;
  /** Their own Home — show their profile photo (others see the initial). */
  ownPhoto: boolean;
  avatarColor: string;
  role: string | null;
  stars: number;
  badgeUrl: string | null;
  progress: HeroProgress | null;
  /** Their latest appraisal makes them a High Performer (as on the Pay page): the card turns gold. */
  topPerformer?: boolean;
  /** A link under a hairline (Home: My strengths). */
  footer?: ReactNode;
  /** Their favourite icon, top-right (My Profile; ADR 0078) — the seedling by default; null while it isn't known yet. */
  icon?: IconDefinition | null;
  /** Their career couldn't be loaded: one "Couldn’t load your progress." line with Retry, in place of the role and progress. */
  onRetry?: () => void;
  /** A Retry is on its way: "Trying again…", the button off. */
  retrying?: boolean;
}

export default function IdentityHero({ name, greeting, ownPhoto, avatarColor, role, stars, badgeUrl, progress, topPerformer = false, footer, icon = faSeedling, onRetry, retrying = false }: Props) {
  const look: React.CSSProperties = { background: avatarColor, color: '#fff', fontWeight: 800, fontSize: 28, letterSpacing: '-0.01em' };
  const pct = Math.max(0, Math.min(100, progress?.pct ?? 0));
  const who = [name || 'You', topPerformer ? 'High Performer' : null, role, progress?.label].filter(Boolean).join(', ');

  return (
    <section aria-label={who} style={heroFrame(topPerformer)}>
      <ToyShelf gold={topPerformer} />
      {/* Their favourite icon in a white circle, top-right — decoration only. Nothing while it isn't known (no seedling
          that then swaps). */}
      {icon && (
        <span aria-hidden style={{
          position: 'absolute', top: 12, right: 12, width: 44, height: 44, borderRadius: '50%', background: '#ffffff',
          boxShadow: '0 2px 8px rgba(46,16,101,0.10)', display: 'flex', alignItems: 'center', justifyContent: 'center',
          fontSize: 18, color: C.icon, pointerEvents: 'none',
        }}>
          <FontAwesomeIcon icon={icon} />
        </span>
      )}

      <div style={HERO_WHO}>
        {/* Photo in its progress ring, the rank badge worn on its corner like a medal. */}
        <span title={topPerformer ? 'High Performer on the latest appraisal' : undefined}
          style={{ position: 'relative', width: RING, height: RING, flexShrink: 0, borderRadius: '50%', boxShadow: topPerformer ? GOLD_GLOW : undefined }}>
          <svg width={RING} height={RING} aria-hidden style={{ position: 'absolute', inset: 0, transform: 'rotate(-90deg)' }}>
            <circle cx={RING / 2} cy={RING / 2} r={RING_R} fill={C.card} stroke={topPerformer ? GOLD_RING : C.track} strokeWidth={RING_STROKE} />
            {!topPerformer && progress && pct > 0 && (
              <circle cx={RING / 2} cy={RING / 2} r={RING_R} fill="none" stroke={C.accent} strokeWidth={RING_STROKE} strokeLinecap="round"
                strokeDasharray={CIRCUMFERENCE} strokeDashoffset={CIRCUMFERENCE * (1 - pct / 100)} />
            )}
          </svg>
          <span style={{
            position: 'absolute', top: RING_STROKE, left: RING_STROKE, width: PHOTO, height: PHOTO, padding: PHOTO_EDGE, boxSizing: 'border-box',
            borderRadius: '50%', background: C.card,
          }}>
            {ownPhoto
              ? <MyAvatar name={name || '?'} size={AVATAR} style={look} />
              : <span style={{ width: AVATAR, height: AVATAR, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', ...look }}>{(name || '?').charAt(0).toUpperCase()}</span>}
          </span>
          {badgeUrl && (
            // Just the shield — transparent, no plate, edge or shadow.
            <img src={uploadUrl(badgeUrl)} alt={role ? `${role} badge` : 'Position badge'} title={role ? `${role} badge` : undefined} style={{
              position: 'absolute', right: -4, bottom: 0, width: BADGE, height: BADGE, objectFit: 'contain', display: 'block',
            }} />
          )}
        </span>

        <span style={{ flex: 1, minWidth: 0 }}>
          {greeting && name && (
            <span style={{ display: 'block', fontSize: 15, fontWeight: 600, color: STAFF.dusk, lineHeight: 1.3 }}>{greeting}</span>
          )}
          <span style={{ display: 'block', fontSize: 28, fontWeight: 800, color: STAFF.plum, letterSpacing: '-0.02em', lineHeight: 1.1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {name || 'Welcome back'}
          </span>
        </span>
      </div>

      <div style={HERO_BODY}>
        {topPerformer && (
          <span style={{
            display: 'inline-flex', alignItems: 'center', gap: 6, marginBottom: 8, padding: '3px 10px', borderRadius: 999,
            background: GOLD.deep, color: '#fff', fontSize: 12, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.06em',
          }}>
            <FontAwesomeIcon icon={faTrophy} aria-hidden style={{ fontSize: 11 }} /> High performer
          </span>
        )}
        {onRetry && <ProgressFailed onRetry={onRetry} retrying={retrying} />}
        {!onRetry && role && (
          <span style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 15, fontWeight: 700, color: STAFF.ink, lineHeight: 1.3 }}>
            <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{role}</span>
            {stars > 0 && (
              <span style={{ display: 'inline-flex', gap: 2, flexShrink: 0 }} title={`${stars}-star ${role}`}>
                {Array.from({ length: stars }, (_, i) => <FontAwesomeIcon key={i} icon={faStar} style={{ fontSize: 13, color: topPerformer ? GOLD.ring : C.star }} />)}
              </span>
            )}
          </span>
        )}
        {!onRetry && progress && (
          <>
            <GoalTrack pct={pct} />
            <span style={{ display: 'block', marginTop: 10, fontSize: 14, fontWeight: 700, color: STAFF.violetText, lineHeight: 1.35 }}>
              {progress.label}
            </span>
          </>
        )}
      </div>

      {/* The footer (Home's strengths row) arrives after the card, so it fades in (and still pushes what's below down). */}
      {footer && <div className="kc-fade-in" style={{ position: 'relative', borderTop: `1px solid ${topPerformer ? GOLD.border : C.hairline}` }}>{footer}</div>}
    </section>
  );
}

/** The way to the next rank: a 12 px track filled to `pct`, a flag at the goal. A picture of the line under it, so hidden
 *  from screen readers. Any progress shows at least a round 12 px nub; none, an empty track. */
function GoalTrack({ pct }: { pct: number }) {
  return (
    <span aria-hidden style={{ position: 'relative', display: 'block', marginTop: 16, height: 12, borderRadius: 999, background: C.track }}>
      <span style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: `${pct}%`, minWidth: pct > 0 ? 12 : 0, borderRadius: 999, background: C.accent }} />
      <span style={{
        position: 'absolute', right: -4, top: -10, width: 32, height: 32, boxSizing: 'border-box', borderRadius: '50%',
        background: C.card, border: `2px solid ${C.track}`, display: 'flex', alignItems: 'center', justifyContent: 'center',
        color: C.accent, fontSize: 13,
      }}>
        <FontAwesomeIcon icon={faFlag} />
      </span>
    </span>
  );
}

/** Their career failed to load: one quiet line and Retry, where the role and progress go. While a retry is on its way the
 *  button says so and is off (no second ask on a double tap). */
function ProgressFailed({ onRetry, retrying }: { onRetry: () => void; retrying: boolean }) {
  return (
    <span role="status" style={{
      display: 'flex', alignItems: 'center', flexWrap: 'wrap', columnGap: 8,
      fontSize: 14, fontWeight: 600, color: STAFF.dusk, lineHeight: 1.35,
    }}>
      Couldn’t load your progress.
      {/* 44 high to tap; the negative margin keeps the line its own height. */}
      <button type="button" onClick={onRetry} disabled={retrying} style={{
        minHeight: 44, margin: '-12px 0', padding: '0 4px', border: 'none', background: 'none', font: 'inherit',
        fontSize: 14, fontWeight: 700, color: retrying ? STAFF.dusk : STAFF.violetText, cursor: retrying ? 'default' : 'pointer',
      }}>
        {retrying ? 'Trying again…' : 'Retry'}
      </button>
    </span>
  );
}
