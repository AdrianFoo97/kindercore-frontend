import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { GLASS_CIRCLE } from '../../components/common/glassCircle.js';

// iPhone Safari (the user, 2027-01-02: "the back button also get cut off"): at the top of a staff page, before the bar
// collapses, the round top-bar buttons — back, bell, ⋯ and the "!" — showed only their lower part. Each carried its own
// blur (backdrop-filter) inside the fixed bar, and Safari clipped that layer under the status bar. The designer took the
// blur out of the circles' one shared look (GLASS_CIRCLE); a brighter white fill keeps them reading as glass. The real top
// bar, bell and ⋯ menu are drawn here; only the server's answers and the screen width are faked.

vi.mock('../../hooks/useIsMobile.js', () => ({ useIsMobile: () => ({ isMobile: true, isTablet: false, width: 390 }) }));
vi.mock('../../pages/manage/useManagerAreas.js', () => ({ useManagerAreas: () => ({ groups: [], loading: false }), MANAGER_HOME: '/manage' }));
vi.mock('../../api/notifications.js', async orig => ({
  ...(await orig<object>()),
  fetchNotifications: async () => ({ items: [], unread: 0 }),
  // Someone whose roles give them notifications, so the bell shows.
  fetchNotificationSettings: async () => ({ events: [{ event: 'points.granted' }] }),
}));
vi.mock('../../api/staffNotices.js', async orig => ({ ...(await orig<object>()), fetchUnread: async () => ({ unread: 0, waiting: 0 }) }));
const { default: TeacherTopBar } = await import('../../components/common/TeacherTopBar.js');

beforeEach(() => {
  localStorage.setItem('user', JSON.stringify({ id: 'u-1', email: 'x@kindertech.test', name: 'X', role: 'USER', teacherId: 't-me' }));
});
afterEach(() => { cleanup(); localStorage.clear(); });

const openAt = (path: string) => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter initialEntries={[path]}><TeacherTopBar /></MemoryRouter>
  </QueryClientProvider>,
);
/** Each round button of the top bar (the bell and ⋯ sit beside its <header>), by what it is, with the blur it carries inline. */
const circles = () => [...document.querySelectorAll<HTMLElement>('.kc-glass-circle')].map(c => ({
  name: c.getAttribute('aria-label') ?? c.closest('button')?.getAttribute('aria-label') ?? c.getAttribute('title') ?? '?',
  // jsdom doesn't know backdrop-filter, so one that isn't set reads back as undefined; either way, no blur.
  blur: c.style.backdropFilter ?? '',
  webkitBlur: (c.style as unknown as Record<string, string>).WebkitBackdropFilter ?? (c.style as unknown as Record<string, string>).webkitBackdropFilter ?? '',
}));

describe('iPhone Safari — the staff top bar’s round buttons aren’t cut off (the user, 2027-01-02)', () => {
  it('gives the round top-bar buttons’ shared look no blur — the layer Safari cut off under the status bar', () => {
    expect(GLASS_CIRCLE).not.toHaveProperty('backdropFilter');
    expect(GLASS_CIRCLE).not.toHaveProperty('WebkitBackdropFilter');
  });

  it('draws the back, bell and ⋯ buttons with no blur at the top of the page, before the bar collapses', async () => {
    const seen: string[] = [];
    for (const path of ['/teachers/t-me/home', '/teachers/t-me/rewards/earn']) {
      const page = openAt(path);
      if (path.endsWith('/home')) await screen.findByRole('button', { name: 'Notifications' });
      expect(document.querySelector('.kc-topbar')!.hasAttribute('data-collapsed'), `${path}: at rest`).toBe(false);
      for (const c of circles()) {
        seen.push(c.name);
        expect([c.blur, c.webkitBlur], `${path}: ${c.name}`).toEqual(['', '']);
      }
      page.unmount();
    }
    expect(seen.length, `the round buttons drawn (${seen.join(', ')})`).toBeGreaterThanOrEqual(3);
  });
});
