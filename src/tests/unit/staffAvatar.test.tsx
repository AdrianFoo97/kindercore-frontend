import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import { staffAvatarColor } from '../../utils/avatarColor.js';
import StaffAvatar from '../../components/common/StaffAvatar.js';

// Someone's round avatar on the Leaderboard (FB-102; UI-CONVENTIONS §5) and the colour it — and Home's own avatar — is
// drawn in: the colour picked for the person, or, when theirs is the unpicked grey default (#94a3b8), a stable colour from
// their id, so the same person looks the same on Home and on the Leaderboard.

// The hashed colours these ids have always had on Home (the palette and hash moved here unchanged).
const HASHED = { 't-me': '#6366f1', 't-1': '#7c3aed', 't-2': '#f59e0b', 't-9': '#0ea5e9' };

describe('Avatar colour', () => {
  it('uses the colour picked for the person', () => {
    expect(staffAvatarColor('t-me', '#ef4444')).toBe('#ef4444');
    expect(staffAvatarColor('t-me', '#7c3aed')).toBe('#7c3aed');
  });

  it('replaces the unpicked grey default — in any letter case — and a missing colour with the person’s own stable colour', () => {
    for (const color of ['#94a3b8', '#94A3B8', '', null, undefined]) expect(staffAvatarColor('t-me', color), String(color)).toBe(HASHED['t-me']);
  });

  it('gives each id the same colour every time, the one Home has always shown for it', () => {
    for (const [id, color] of Object.entries(HASHED)) {
      expect(staffAvatarColor(id, '#94a3b8')).toBe(color);
      expect(staffAvatarColor(id, null)).toBe(color);
    }
  });
});

describe('StaffAvatar', () => {
  const draw = (props: Partial<Parameters<typeof StaffAvatar>[0]> = {}) => {
    const { container } = render(<StaffAvatar teacherId="t-2" name="  amelia" color="#ef4444" size={48} {...props} />);
    return container.firstElementChild as HTMLElement;
  };

  it('shows the first letter of the name, in capitals, in a circle of the size asked for — hidden from screen readers', () => {
    const a = draw();
    expect(a.textContent).toBe('A');
    expect(a.getAttribute('aria-hidden')).toBe('true');
    expect([a.style.width, a.style.height, a.style.borderRadius, a.style.fontSize]).toEqual(['48px', '48px', '999px', '20px']);
    expect(a.style.background).toBe('rgb(239, 68, 68)');
  });

  it('draws someone with the unpicked grey in their stable colour instead', () => {
    expect(draw({ color: '#94a3b8' }).style.background).toBe('rgb(245, 158, 11)'); // t-2's #f59e0b
  });

  it('adds a ring and lifts the letter clear of a badge only when asked', () => {
    const plain = draw();
    expect([plain.style.boxShadow, plain.style.paddingBottom]).toEqual(['', '']);
    const podium = draw({ ring: '0 0 0 2px #fff, 0 0 0 4px #fcd34d', initialLift: 8 });
    expect(podium.style.boxShadow).toBe('0 0 0 2px #fff, 0 0 0 4px #fcd34d');
    expect([podium.style.paddingBottom, podium.style.boxSizing]).toEqual(['8px', 'border-box']);
  });
});
