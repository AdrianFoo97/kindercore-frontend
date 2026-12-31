import { STAFF, STAFF_RADIUS } from './staffTheme.js';

/**
 * The staff app's switch, drawn: a 44 × 28 track, violet when on, #8B84A0 when off (3:1 on white), the white thumb moved
 * over when on — the thumb and the control's checked state carry it, not colour alone. Decoration only: the row it sits
 * in is the control. `focused`: the keyboard ring, when the real control is hidden. (Reduce Motion stills the thumb: main.tsx.)
 */
export default function StaffSwitchTrack({ on, disabled = false, focused = false }: { on: boolean; disabled?: boolean; focused?: boolean }) {
  return (
    <span aria-hidden style={{
      width: 44, height: 28, borderRadius: STAFF_RADIUS.pill, flexShrink: 0, position: 'relative',
      background: on ? STAFF.violet : STAFF.chevron, opacity: disabled ? 0.45 : 1, transition: 'background 150ms ease-out',
      boxShadow: focused ? `0 0 0 2px #fff, 0 0 0 4px ${STAFF.violet}` : 'none',
    }}>
      <span style={{
        position: 'absolute', top: 2, left: 2, width: 24, height: 24, borderRadius: STAFF_RADIUS.pill, background: '#fff',
        boxShadow: '0 1px 3px rgba(46,16,101,0.2)', transform: on ? 'translateX(16px)' : 'none', transition: 'transform 150ms ease-out',
      }} />
    </span>
  );
}
