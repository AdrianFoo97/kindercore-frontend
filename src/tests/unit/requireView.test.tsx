import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

// A page guarded by a function (components/common/RequireView.tsx): open to whoever holds it, or — with `anyOf` — any one
// of several (HR's Staff points: "Grant points" or Whole-school HR; FB-102 F1, AC-PTS-130). Anyone else lands on
// "no access". The real enforcement is on the server; this stops a typed address from drawing the page. Only the
// person's access is faked.

const perms = vi.hoisted(() => ({ views: new Set<string>(), loading: false }));
vi.mock('../../hooks/usePermissions.js', () => ({
  usePermissions: () => ({ hasView: (v: string) => perms.views.has(v), loading: perms.loading }),
}));
const { RequireView } = await import('../../components/common/RequireView.js');

const open = (guard: React.ReactElement) => render(
  <MemoryRouter initialEntries={['/hr/points']}>
    <Routes>
      <Route path="/hr/points" element={guard} />
      <Route path="/no-access" element={<p>No access</p>} />
    </Routes>
  </MemoryRouter>,
);
const STAFF_POINTS = <RequireView anyOf={['HR_POINTS_GRANT', 'HR_SEE_ALL_STAFF']}><p>Staff points</p></RequireView>;

beforeEach(() => { perms.views = new Set(); perms.loading = false; });

describe('A page guarded by a function', () => {
  it('opens Staff points with “Grant points” alone, or Whole-school HR alone', () => {
    for (const held of ['HR_POINTS_GRANT', 'HR_SEE_ALL_STAFF']) {
      perms.views = new Set([held]);
      const { unmount } = open(STAFF_POINTS);
      expect(screen.getByText('Staff points'), held).toBeInTheDocument();
      unmount();
    }
  });

  it('sends someone with neither function — only other HR ones — to “no access”', () => {
    perms.views = new Set(['HR_NOTICES_POST']);
    open(STAFF_POINTS);
    expect(screen.getByText('No access')).toBeInTheDocument();
    expect(screen.queryByText('Staff points')).toBeNull();
  });

  it('still guards a page by one function as before', () => {
    perms.views = new Set(['HR_POINTS_GRANT']);
    const { unmount } = open(<RequireView view="HR_SEE_ALL_STAFF"><p>Rewards to deliver</p></RequireView>);
    expect(screen.getByText('No access')).toBeInTheDocument();
    unmount();
    perms.views = new Set(['HR_SEE_ALL_STAFF']);
    open(<RequireView view="HR_SEE_ALL_STAFF"><p>Rewards to deliver</p></RequireView>);
    expect(screen.getByText('Rewards to deliver')).toBeInTheDocument();
  });

  it('draws nothing while the access is still loading — neither the page nor “no access”', () => {
    perms.loading = true;
    const { container } = open(STAFF_POINTS);
    expect(container.textContent).toBe('');
  });
});
