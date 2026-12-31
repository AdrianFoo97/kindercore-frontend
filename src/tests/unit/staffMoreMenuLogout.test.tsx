import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

// The staff "⋯" menu ends with Sign out (user, 2026-12-24: "add a logout here"): last, under a hairline, in red, and it
// signs out on this device — the same sign-out as My Profile's. Only the sign-out itself is faked (it reloads the page).

const out = vi.hoisted(() => ({ signOut: vi.fn(async () => {}) }));
vi.mock('../../utils/signOut.js', async orig => ({ ...(await orig<typeof import('../../utils/signOut.js')>()), signOut: out.signOut }));
vi.mock('../../hooks/useInstallApp.js', () => ({ useInstallApp: () => ({ canInstall: false, install: async () => {} }) }));
const { default: StaffMoreMenu } = await import('../../components/common/StaffMoreMenu.js');

beforeEach(() => { out.signOut.mockClear(); });

describe('Staff ⋯ menu — Sign out', () => {
  it('ends with a red “Sign out” under a line, after My profile, Report a bug and Request a feature', () => {
    render(<MemoryRouter><StaffMoreMenu teacherId="t-1" /></MemoryRouter>);
    fireEvent.click(screen.getByRole('button', { name: 'Open menu' }));
    const items = within(screen.getByRole('menu')).getAllByRole('menuitem');
    expect(items.map(i => i.textContent)).toEqual(['My profile', 'Report a bug', 'Request a feature', 'Sign out']);
    const logout = items[items.length - 1];
    expect(logout.style.color).toBe('rgb(220, 38, 38)');
    const line = logout.previousElementSibling as HTMLElement;
    expect(line.getAttribute('role')).toBeNull();
    expect(line.style.height).toBe('1px');
    expect(logout.querySelector('svg[data-icon="arrow-right-from-bracket"]')).not.toBeNull();
  });

  it('closes the menu and signs out once when Sign out is pressed — also for someone with no staff record', () => {
    for (const teacherId of ['t-1', null]) {
      out.signOut.mockClear();
      const view = render(<MemoryRouter><StaffMoreMenu teacherId={teacherId} /></MemoryRouter>);
      fireEvent.click(screen.getByRole('button', { name: 'Open menu' }));
      fireEvent.click(screen.getByRole('menuitem', { name: 'Sign out' }));
      expect(out.signOut).toHaveBeenCalledTimes(1);
      expect(screen.queryByRole('menu')).toBeNull();
      view.unmount();
    }
  });
});
