// Someone else's round avatar (MyAvatar is your own): their initial on their colour (staffAvatarColor), in a fixed circle. Decorative —
// their name is always beside it, so it's hidden from screen readers. Their photo (ADR 0038) arrives as a separate
// piece and replaces the initial in the same circle, with no layout shift.

import { staffAvatarColor } from '../../utils/avatarColor.js';

interface Props {
  teacherId: string;
  name: string;
  color: string;
  size: number;
  /** A box-shadow ring around the circle (the podium's medal ring). */
  ring?: string;
  /** Lifts the initial (padding under it) clear of a badge over the circle's bottom — the podium's medal disc. */
  initialLift?: number;
}

export default function StaffAvatar({ teacherId, name, color, size, ring, initialLift }: Props) {
  return (
    <span aria-hidden style={{
      width: size, height: size, borderRadius: 999, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center',
      overflow: 'hidden', background: staffAvatarColor(teacherId, color), color: '#fff', fontSize: Math.round(size * 0.42), fontWeight: 800,
      ...(ring ? { boxShadow: ring } : {}),
      ...(initialLift ? { paddingBottom: initialLift, boxSizing: 'border-box' as const } : {}),
    }}>
      {name.trim().charAt(0).toUpperCase()}
    </span>
  );
}
