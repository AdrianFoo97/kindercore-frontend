import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

// Staff app → Home: the ways out of Home that changed with the Timetable tab (UI-CONVENTIONS §5 "Staff tab bar").
// The quick-action tiles hold nothing that is also a tab — no Timetable tile — and Pay, no longer a tab, is a
// "My pay" tile; the identity card at the top opens My Career when Home gives it somewhere to go. The tiles and the
// card render for real; only the training request behind the "My training" count is faked (no server here).

vi.mock('../../api/sop-observations.js', async importOriginal => ({
  ...(await importOriginal<typeof import('../../api/sop-observations.js')>()),
  fetchMyTraining: async () => ({ asTrainer: [], asTrainee: [] }),
}));
const { QuickActions } = await import('../../pages/teacherHome/QuickActions.js');
const { default: IdentityHero } = await import('../../pages/teacherHome/IdentityHero.js');

/** Where the app is now — shown on a stand-in page so a test can see where a tap went. */
function Here() {
  const { pathname } = useLocation();
  return <p>Now at {pathname}</p>;
}
const showAt = (ui: React.ReactNode) => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter initialEntries={['/teachers/t-1/home']}>
      <Routes>
        <Route path="/teachers/t-1/home" element={ui} />
        <Route path="*" element={<Here />} />
      </Routes>
    </MemoryRouter>
  </QueryClientProvider>,
);

const tileNames = () => screen.getAllByRole('button').map(b => b.getAttribute('aria-label') ?? b.textContent);

describe('Staff Home — quick actions', () => {
  it('has no Timetable tile, as Timetable is now a tab', () => {
    showAt(<QuickActions teacherId="t-1" />);
    expect(tileNames()).not.toContain('Timetable');
    expect(screen.queryByRole('button', { name: /timetable/i })).toBeNull();
  });

  it('has a “My pay” tile, just before My appraisal, that opens the Pay page', () => {
    showAt(<QuickActions teacherId="t-1" />);
    const names = tileNames();
    expect(names.indexOf('My pay')).toBeGreaterThanOrEqual(0);
    expect(names.indexOf('My appraisal')).toBe(names.indexOf('My pay') + 1);
    fireEvent.click(screen.getByRole('button', { name: 'My pay' }));
    expect(screen.getByText('Now at /teachers/t-1/my-compensation')).toBeTruthy();
  });
});

const mei = { name: 'Mei Ling', ownPhoto: false, avatarColor: '#7c3aed', role: 'Lead Teacher', stars: 2, badgeUrl: null, progress: { pct: 40, label: '40% to Senior Teacher' } };

describe('Staff Home — the identity card', () => {
  it('on Home, the whole card is one link to My Career, with a chevron, named for screen readers', () => {
    showAt(<IdentityHero {...mei} topPerformer to="/teachers/t-1/my-career" />);
    const card = screen.getByRole('link', { name: 'My career: Mei Ling, High Performer, Lead Teacher, 40% to Senior Teacher' });
    expect(card.getAttribute('href')).toBe('/teachers/t-1/my-career');
    expect(card.querySelector('svg[data-icon="chevron-right"]')).not.toBeNull();
    expect(card.querySelectorAll('a, button')).toHaveLength(0); // nothing inside is tappable on its own
    expect(screen.queryByRole('region')).toBeNull();
    fireEvent.click(card);
    expect(screen.getByText('Now at /teachers/t-1/my-career')).toBeTruthy();
  });

  it('leaves out what it doesn’t know from the link’s name — no role, no progress, not a High Performer', () => {
    showAt(<IdentityHero {...mei} name="" role={null} progress={null} to="/teachers/t-1/my-career" />);
    expect(screen.getByRole('link').getAttribute('aria-label')).toBe('My career: You');
  });

  it('without anywhere to go, it is just them — no link and no chevron', () => {
    showAt(<IdentityHero {...mei} />);
    const card = screen.getByRole('region', { name: 'Mei Ling, Lead Teacher, 40% to Senior Teacher' });
    expect(card.tagName.toLowerCase()).toBe('section');
    expect(screen.queryByRole('link')).toBeNull();
    expect(card.querySelector('svg[data-icon="chevron-right"]')).toBeNull();
  });
});
