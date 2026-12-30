import type { CSSProperties, ReactNode, Ref } from 'react';
import { Link } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCheck, faCircleInfo, faStar, faUser } from '@fortawesome/free-solid-svg-icons';
import type { IconDefinition } from '@fortawesome/fontawesome-svg-core';
import type { RequestColleague } from '../../api/points.js';
import StaffAvatar from '../../components/common/StaffAvatar.js';
import { iconFor } from '../../constants/coreValueIcons.js';
import { valueTile } from '../../utils/companyProfile.js';
import type { ValueFilter } from './requestForm.js';
import { RC } from './rewardsUi.js';

// What both Nominate steps draw (UI-CONVENTIONS §5 "The form in two steps"): the nominee's avatar, a core value's
// colours and icon, and the lines under a field.

/** Myself, or a colleague. */
export type Nominee = { kind: 'self' } | { kind: 'colleague'; colleague: RequestColleague };

/** The ring of a picked avatar: a 2 px accent ring with a 2 px white gap. */
export const PICKED_RING = `0 0 0 2px #fff, 0 0 0 4px ${RC.accent}`;

/**
 * The round avatar: Myself's person icon on the soft violet, or the colleague's photo (StaffAvatar, as the Leaderboard) with
 * their initial on their colour until it loads or when there is none. Off: a grey initial, no photo. Decorative.
 */
export function NomineeAvatar({ nominee, size, off = false, lazy = false }: { nominee: Nominee; size: number; off?: boolean; lazy?: boolean }) {
  if (nominee.kind === 'self') {
    return (
      <span aria-hidden style={{
        width: size, height: size, borderRadius: 999, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center',
        background: off ? '#f1f5f9' : RC.accentSoft, color: off ? RC.muted : RC.accent, fontSize: Math.round(size * 0.38),
      }}>
        <FontAwesomeIcon icon={faUser} />
      </span>
    );
  }
  const c = nominee.colleague;
  if (off) {
    return (
      <span aria-hidden style={{
        width: size, height: size, borderRadius: 999, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center',
        background: '#f1f5f9', color: RC.muted, fontSize: Math.round(size * 0.42), fontWeight: 800,
      }}>
        {c.name.trim().charAt(0).toUpperCase()}
      </span>
    );
  }
  return <StaffAvatar teacherId={c.teacherId} name={c.name} color={c.color ?? ''} size={size} photo={c.photo ?? null} lazy={lazy} />;
}

/** The ✓ badge on a picked avatar (18) or tile (20): white check, 2 px white border. */
export function PickedBadge({ color, style, size = 20 }: { color: string; style: CSSProperties; size?: number }) {
  return (
    <span aria-hidden style={{
      position: 'absolute', width: size, height: size, borderRadius: 999, background: color, color: '#fff', border: '2px solid #fff',
      display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: size / 2, boxSizing: 'border-box', ...style,
    }}>
      <FontAwesomeIcon icon={faCheck} />
    </span>
  );
}

/** A value's tile colours: by its place in the company's list; Other activities grey, as How to earn. */
export const valueColours = (v: Pick<ValueFilter, 'place'> | null): { background: string; color: string } =>
  v?.place == null ? { background: '#f1f5f9', color: '#475569' } : valueTile(v.place);

export const valueIcon = (v: Pick<ValueFilter, 'place' | 'icon'>): IconDefinition => (v.place == null ? faStar : iconFor(v.icon));

/** A line under a field: red for a problem (announced), info for a fact about the choice. */
export function Line({ id, tone, children }: { id?: string; tone: 'red' | 'info'; children: ReactNode }) {
  return (
    <span id={id} role={tone === 'red' ? 'alert' : undefined} style={{
      display: 'flex', alignItems: 'baseline', gap: 8, marginTop: 8, fontSize: 13, lineHeight: 1.45,
      color: tone === 'red' ? RC.red : RC.sub, fontWeight: tone === 'red' ? 600 : 400,
    }}>
      {tone === 'info' && <FontAwesomeIcon icon={faCircleInfo} style={{ fontSize: 12, flexShrink: 0 }} />}
      <span>{children}</span>
    </span>
  );
}

export const inlineLink: CSSProperties = { color: RC.accent, fontWeight: 700, textDecoration: 'underline' };

/** "You can grant Aisyah happiness points yourself. Grant happiness points" — the link only for those who can open Staff happiness points. */
export function CanGrantLine({ id, name, teacherId, canOpenStaffPoints, linkRef }: {
  id?: string; name: string; teacherId: string; canOpenStaffPoints: boolean; linkRef?: Ref<HTMLAnchorElement>;
}) {
  return (
    <Line id={id} tone="info">
      {canOpenStaffPoints ? (
        <>You can grant {name} happiness points yourself.{' '}<Link ref={linkRef} to={`/hr/points/${teacherId}`} style={inlineLink}>Grant happiness points</Link></>
      ) : <>You can grant {name} happiness points yourself, in Staff happiness points.</>}
    </Line>
  );
}

/** A field heading on step 2: 17 / 800. */
export const headingStyle: CSSProperties = { margin: 0, fontSize: 17, fontWeight: 800, color: RC.heading };

/** A section label on step 1 ("Who", "Core values", "Activities"): 15 / 700, 8 above its content. */
export const sectionLabelStyle: CSSProperties = { margin: '0 0 8px', fontSize: 15, fontWeight: 700, color: RC.body };
