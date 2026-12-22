import type { ReactNode } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { Link } from 'react-router-dom';
import { faChevronRight, faStar } from '@fortawesome/free-solid-svg-icons';
import { uploadUrl } from '../../api/upload.js';
import MyAvatar from '../../components/common/MyAvatar.js';
import { GOLD } from '../teacherPay/benefits/benefitsTheme.js';

// Teacher Home → the identity card. Their photo inside a progress ring (how
// close they are to the next rank, like an activity ring), their rank badge
// worn on its bottom-right corner like a medal, then three short lines: name,
// rank (+ level stars), and where they're heading. With `to` the whole card is one link (to My Career) with a
// chevron — nothing inside it is tappable on its own (UI-CONVENTIONS §5 "A Home card that opens a page"). With `footer`
// (Home's My strengths row) the card holds two sibling links instead: the top part, then the footer under a hairline.

const RING = 64;
const STROKE = 4;
const AVATAR = RING - STROKE * 2 - 4;
/** The rank badge, worn on the photo — its own shape (a shield), no plate behind it. */
const BADGE = 26;
const R = (RING - STROKE) / 2;
const CIRCUMFERENCE = 2 * Math.PI * R;

/** A High Performer's ring: one full, solid ring of the Pay page's High Performer gold (progress is in the line below). */
const GOLD_RING = GOLD.ring;
const GOLD_GLOW = '0 0 0 2px rgba(234,179,8,0.22), 0 2px 10px rgba(234,179,8,0.30)';

const C = { text: '#1e293b', muted: '#64748b', soft: '#94a3b8', accent: '#7c3aed', deep: '#5b21b6', track: '#ede9fe', card: '#fff', border: '#ede9fe' };

export interface HeroProgress {
  /** 0–100 toward the next rank. */
  pct: number;
  /** "0% to Junior EI", "Ready for what's next", "Top role reached". */
  label: string;
}

interface Props {
  name: string;
  /** Their own Home — show their profile photo (others see the initial). */
  ownPhoto: boolean;
  avatarColor: string;
  role: string | null;
  stars: number;
  badgeUrl: string | null;
  progress: HeroProgress | null;
  /** Their latest appraisal makes them a High Performer (as on the Pay page): the ring turns gold. */
  topPerformer?: boolean;
  /** Where tapping the card goes (Home: My Career). Without it, the card is just them. */
  to?: string;
  /** A second link under a hairline (Home: My strengths). Never inside the first link. */
  footer?: ReactNode;
}

/** Pressed: a slight darkening (no lift or scale); keyboard focus: the violet ring. */
const LINK_CSS = `
  .identity-hero-link { transition: filter 100ms; -webkit-tap-highlight-color: transparent; }
  .identity-hero-link:active { filter: brightness(0.97); }
  .identity-hero-link:focus-visible { outline: 2px solid #7c3aed !important; outline-offset: 2px !important; }
`;

export default function IdentityHero({ name, ownPhoto, avatarColor, role, stars, badgeUrl, progress, topPerformer = false, to, footer }: Props) {
  const look: React.CSSProperties = { background: avatarColor, color: '#fff', fontWeight: 800, fontSize: 22, letterSpacing: '-0.01em' };
  const pct = Math.max(0, Math.min(100, progress?.pct ?? 0));
  const who = [name || 'You', topPerformer ? 'High Performer' : null, role, progress?.label].filter(Boolean).join(', ');
  const style: React.CSSProperties = {
    display: 'flex', alignItems: 'center', gap: 16, width: '100%', boxSizing: 'border-box', textAlign: 'left', color: 'inherit',
    // A High Performer's card is dressed in gold, like the high-performer benefits.
    background: topPerformer ? GOLD.wash : C.card, border: `1px solid ${topPerformer ? GOLD.border : C.border}`, borderRadius: 18, padding: '14px 16px', marginBottom: 24,
    boxShadow: topPerformer ? GOLD.glow : '0 1px 3px rgba(15,23,42,0.05)',
  };
  const body = (
    <>
      {/* Photo in its progress ring, the rank badge worn on its corner like a medal. */}
      <span title={topPerformer ? 'High Performer on the latest appraisal' : undefined}
        style={{ position: 'relative', width: RING, height: RING, flexShrink: 0, borderRadius: '50%', boxShadow: topPerformer ? GOLD_GLOW : undefined }}>
        <svg width={RING} height={RING} aria-hidden style={{ position: 'absolute', inset: 0, transform: 'rotate(-90deg)' }}>
          <defs>
            <linearGradient id="hero-ring" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#a78bfa" />
              <stop offset="100%" stopColor={C.accent} />
            </linearGradient>
          </defs>
          <circle cx={RING / 2} cy={RING / 2} r={R} fill="none" stroke={topPerformer ? GOLD_RING : C.track} strokeWidth={STROKE} />
          {!topPerformer && progress && pct > 0 && (
            <circle cx={RING / 2} cy={RING / 2} r={R} fill="none" stroke="url(#hero-ring)" strokeWidth={STROKE} strokeLinecap="round"
              strokeDasharray={CIRCUMFERENCE} strokeDashoffset={CIRCUMFERENCE * (1 - pct / 100)} />
          )}
        </svg>
        <span style={{ position: 'absolute', top: (RING - AVATAR) / 2, left: (RING - AVATAR) / 2 }}>
          {ownPhoto
            ? <MyAvatar name={name || '?'} size={AVATAR} style={look} />
            : <span style={{ width: AVATAR, height: AVATAR, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', ...look }}>{(name || '?').charAt(0).toUpperCase()}</span>}
        </span>
        {badgeUrl && (
          // Just the shield — transparent, no plate, edge or shadow.
          <img src={uploadUrl(badgeUrl)} alt={role ? `${role} badge` : 'Position badge'} title={role ? `${role} badge` : undefined} style={{
            position: 'absolute', right: -6, bottom: -4, width: BADGE, height: BADGE, objectFit: 'contain', display: 'block',
          }} />
        )}
      </span>

      <span style={{ flex: 1, minWidth: 0 }}>
        {topPerformer && (
          <span style={{ display: 'flex', alignItems: 'center', gap: 5, marginBottom: 2, fontSize: 11, fontWeight: 800, color: GOLD.deep, textTransform: 'uppercase', letterSpacing: '0.08em' }}>
            <FontAwesomeIcon icon={faStar} style={{ fontSize: 10, color: GOLD.ring }} /> High Performer
          </span>
        )}
        <span style={{ display: 'block', fontSize: 20, fontWeight: 800, color: C.text, letterSpacing: '-0.02em', lineHeight: 1.15, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {name || 'Welcome back'}
        </span>
        {role && (
          <span style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 3, fontSize: 13, fontWeight: 700, color: C.muted }}>
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{role}</span>
            {stars > 0 && (
              <span style={{ display: 'inline-flex', gap: 2, flexShrink: 0 }} title={`${stars}-star ${role}`}>
                {Array.from({ length: stars }, (_, i) => <FontAwesomeIcon key={i} icon={faStar} style={{ fontSize: 10, color: topPerformer ? GOLD.ring : C.accent }} />)}
              </span>
            )}
          </span>
        )}
        {progress && (
          <span style={{ display: 'block', marginTop: 6, fontSize: 12.5, fontWeight: 700, color: C.deep, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {progress.label}
          </span>
        )}
      </span>
      {to && <FontAwesomeIcon icon={faChevronRight} aria-hidden style={{ alignSelf: 'center', flexShrink: 0, fontSize: 13, color: C.soft }} />}
    </>
  );
  if (!to) return <section aria-label={who} style={style}>{body}</section>;
  if (footer) {
    // The card's look on the outside; the two links share it, the top one keeps the padding and layout.
    const { display: _d, alignItems: _a, gap: _g, padding, ...look } = style;
    const top: React.CSSProperties = { display: 'flex', alignItems: 'center', gap: 16, padding, color: 'inherit', textDecoration: 'none', borderRadius: '17px 17px 0 0' };
    return (
      <div style={{ ...look, padding: 0 }}>
        <style>{LINK_CSS}</style>
        <Link to={to} className="identity-hero-link" aria-label={`My career: ${who}`} style={top}>{body}</Link>
        <div style={{ borderTop: `1px solid ${topPerformer ? GOLD.border : '#eef0f3'}` }}>{footer}</div>
      </div>
    );
  }
  return (
    <>
      <style>{LINK_CSS}</style>
      <Link to={to} className="identity-hero-link" aria-label={`My career: ${who}`} style={{ ...style, textDecoration: 'none' }}>{body}</Link>
    </>
  );
}
