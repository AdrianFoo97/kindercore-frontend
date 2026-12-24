import type { ReactNode } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faSeedling, faStar, faTrophy } from '@fortawesome/free-solid-svg-icons';
import { uploadUrl } from '../../api/upload.js';
import MyAvatar from '../../components/common/MyAvatar.js';
import { GOLD } from '../teacherPay/benefits/benefitsTheme.js';
import { HOME_VIOLET } from './SectionHeader.js';

// Teacher Home → the identity card (user, 2026-12-24). The header: their photo inside a progress ring (how close they
// are to the next rank, like an activity ring) with their rank badge worn on its corner like a medal; then a gold "High
// performer" pill when it applies, their name, their rank with its level stars, and one violet line for the progress
// ("11% to Shadow Principal") — the ring is its picture, so there's no separate bar. Under one hairline, their strengths
// row (Home's link to My strengths); none, no hairline. My career is the "My career ›" link beside Pay & growth, so the
// card itself is not a link. A High Performer's card is dressed in gold, like the high-performer benefits; a faint sprig
// top-right is decoration only.

const RING = 76;
const STROKE = 5;
const AVATAR = RING - STROKE * 2 - 4;
/** The rank badge, worn on the photo — its own shape (a shield), no plate behind it. */
const BADGE = 30;
const R = (RING - STROKE) / 2;
const CIRCUMFERENCE = 2 * Math.PI * R;
/** Room kept clear on the right of the text for the sprig, so the two never overlap. */
const SPRIG = 40;

/** A High Performer's ring: one full, solid ring of the Pay page's High Performer gold (progress is in the line beside). */
const GOLD_RING = GOLD.ring;
const GOLD_GLOW = '0 0 0 2px rgba(234,179,8,0.22), 0 2px 10px rgba(234,179,8,0.30)';

const C = { text: '#1e293b', role: '#475569', accent: '#7c3aed', track: '#ede9fe', card: '#fff', border: '#ede9fe', hairline: '#eef0f3' };

export interface HeroProgress {
  /** 0–100 toward the next rank (the ring). */
  pct: number;
  /** "11% to Shadow Principal", "Ready for what's next", "Top role reached". */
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
  /** Their latest appraisal makes them a High Performer (as on the Pay page): the card turns gold. */
  topPerformer?: boolean;
  /** A link under a hairline (Home: My strengths). */
  footer?: ReactNode;
}

export default function IdentityHero({ name, ownPhoto, avatarColor, role, stars, badgeUrl, progress, topPerformer = false, footer }: Props) {
  const look: React.CSSProperties = { background: avatarColor, color: '#fff', fontWeight: 800, fontSize: 24, letterSpacing: '-0.01em' };
  const pct = Math.max(0, Math.min(100, progress?.pct ?? 0));
  const who = [name || 'You', topPerformer ? 'High Performer' : null, role, progress?.label].filter(Boolean).join(', ');

  return (
    <section aria-label={who} style={{
      position: 'relative', overflow: 'hidden', width: '100%', boxSizing: 'border-box', color: 'inherit', marginBottom: 20,
      background: topPerformer ? GOLD.wash : C.card, border: `1px solid ${topPerformer ? GOLD.border : C.border}`, borderRadius: 20,
      boxShadow: topPerformer ? GOLD.glow : '0 1px 3px rgba(15,23,42,0.05)',
    }}>
      {/* A faint sprig, top-right — decoration only, clear of the text. */}
      <FontAwesomeIcon icon={faSeedling} aria-hidden style={{
        position: 'absolute', top: 12, right: 14, fontSize: 34, transform: 'rotate(-20deg)', pointerEvents: 'none',
        color: topPerformer ? 'rgba(234,179,8,0.15)' : 'rgba(124,58,237,0.15)',
      }} />

      <div style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: 14, padding: `16px ${16 + SPRIG}px 16px 16px` }}>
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
            <span style={{
              display: 'inline-flex', alignItems: 'center', gap: 6, marginBottom: 6, padding: '3px 10px', borderRadius: 999,
              background: GOLD.deep, color: '#fff', fontSize: 12, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.06em',
            }}>
              <FontAwesomeIcon icon={faTrophy} aria-hidden style={{ fontSize: 11 }} /> High performer
            </span>
          )}
          <span style={{ display: 'block', fontSize: 26, fontWeight: 800, color: C.text, letterSpacing: '-0.02em', lineHeight: 1.1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {name || 'Welcome back'}
          </span>
          {role && (
            <span style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 3, fontSize: 15, fontWeight: 700, color: C.role }}>
              <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{role}</span>
              {stars > 0 && (
                <span style={{ display: 'inline-flex', gap: 2, flexShrink: 0 }} title={`${stars}-star ${role}`}>
                  {Array.from({ length: stars }, (_, i) => <FontAwesomeIcon key={i} icon={faStar} style={{ fontSize: 13, color: topPerformer ? GOLD.ring : '#f59e0b' }} />)}
                </span>
              )}
            </span>
          )}
          {progress && (
            <span style={{ display: 'block', marginTop: 4, fontSize: 13, fontWeight: 700, color: HOME_VIOLET, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {progress.label}
            </span>
          )}
        </span>
      </div>

      {footer && <div style={{ position: 'relative', borderTop: `1px solid ${topPerformer ? GOLD.border : C.hairline}` }}>{footer}</div>}
    </section>
  );
}
