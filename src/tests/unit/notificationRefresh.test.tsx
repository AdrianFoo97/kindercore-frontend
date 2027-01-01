import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, act, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider, type QueryKey } from '@tanstack/react-query';
import type { AppNotification } from '../../api/notifications.js';
import { NOTIFICATION_REFRESHES, arrivedKinds } from '../../api/refresh.js';
import { noticeBoardKey } from '../../api/staffNotices.js';
import { waitingRequestsKey } from '../../api/points.js';
import { personIncentivesKey } from '../../api/payIncentives.js';

// How fresh a screen keeps itself (ARCHITECTURE §8): when the bell's poll brings a new notification, the screens it's about
// are refreshed (api/refresh.ts NOTIFICATION_REFRESHES) — never on the first load, never when a notification is only marked
// read, and never the Notices board itself (refetching it while it's open clears the school-news dots meant to last the
// visit) or the Operating costs editor (a refetch wipes what's being typed). The bell runs for real; only the server's
// answers are faked. The keys being real notification kinds is pinned on the backend (notificationRefresh.parity.test.ts).

const server = vi.hoisted(() => ({ notifications: { items: [] as AppNotification[], unread: 0 } }));
vi.mock('../../api/notifications.js', async orig => ({
  ...(await orig<typeof import('../../api/notifications.js')>()),
  fetchNotificationSettings: async () => ({ events: [{ kind: 'SCHOOL_NEWS', category: 'School', label: 'School news', description: '', from: ['Being on the staff'], enabled: true }] }),
  fetchNotifications: async () => server.notifications,
}));
vi.mock('../../hooks/useIsMobile.js', () => ({ useIsMobile: () => ({ isMobile: false, isTablet: false, width: 1400 }) }));
const { default: NotificationBell } = await import('../../components/common/NotificationBell.js');

const note = (id: string, kind: string, readAt: string | null = null): AppNotification => ({
  id, kind, title: `${kind} ${id}`, body: null, link: '/teachers/t-me/notices', createdAt: '2026-12-15T02:00:00Z', readAt,
});
/** The screens a School news notification is about, the board, and one it isn't about — each with data already loaded. */
const WATCHED: Record<string, QueryKey> = {
  schoolNews: ['school-news'],
  noticeBadge: ['staff-notices', 'unread'],
  board: [...noticeBoardKey, 'all'],
  timetable: ['staff-timetable', 't-me'],
};

let client: QueryClient;
const showBell = () => render(
  <QueryClientProvider client={client}><MemoryRouter><NotificationBell /></MemoryRouter></QueryClientProvider>,
);
/** Which of the watched screens are now marked out of date. */
const outOfDate = () => Object.entries(WATCHED).filter(([, key]) => client.getQueryState(key)?.isInvalidated).map(([name]) => name);
/** The bell's next poll brings `items`. */
const poll = async (items: AppNotification[]) => {
  server.notifications = { items, unread: items.filter(n => !n.readAt).length };
  await act(async () => { await client.refetchQueries({ queryKey: ['notifications'] }); });
};

beforeEach(() => {
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  for (const key of Object.values(WATCHED)) client.setQueryData(key, { loaded: true });
  // One unread to start with, so the bell's label shows when its first load has landed.
  server.notifications = { items: [note('n1', 'STAFF_NOTICE')], unread: 1 };
});

describe('Notifications — what just arrived', () => {
  it('gives the kinds of the notifications that are new since last time, each kind once', () => {
    const earlier = [note('a', 'STAFF_NOTICE')];
    expect(arrivedKinds(earlier, [note('c', 'SCHOOL_NEWS'), note('b', 'SCHOOL_NEWS'), note('d', 'TIMETABLE_PUBLISHED'), ...earlier]))
      .toEqual(['SCHOOL_NEWS', 'TIMETABLE_PUBLISHED']);
  });

  it('gives nothing when the same notifications come back only marked read', () => {
    const earlier = [note('a', 'STAFF_NOTICE'), note('b', 'SCHOOL_NEWS')];
    expect(arrivedKinds(earlier, earlier.map(n => ({ ...n, readAt: '2026-12-15T03:00:00Z' })))).toEqual([]);
  });

  it('gives nothing for an empty list, or when nothing new came', () => {
    expect(arrivedKinds([], [])).toEqual([]);
    expect(arrivedKinds([note('a', 'STAFF_NOTICE')], [])).toEqual([]);
  });
});

describe('Notifications — which screens a new one refreshes', () => {
  /** True when refreshing `key` would also refresh `screen` (React Query matches by the start of the key), or the other way round. */
  const overlaps = (key: QueryKey, screenKey: QueryKey) => {
    const n = Math.min(key.length, screenKey.length);
    return JSON.stringify(key.slice(0, n)) === JSON.stringify(screenKey.slice(0, n));
  };
  const everyKey = Object.entries(NOTIFICATION_REFRESHES).flatMap(([kind, keys]) => keys.map(key => ({ kind, key })));

  it('never refreshes the Notices board or the Operating costs editor, not even through a shorter key', () => {
    expect(everyKey.length).toBeGreaterThan(0);
    for (const { kind, key } of everyKey) {
      expect(overlaps(key, noticeBoardKey), `${kind} → ${JSON.stringify(key)} refreshes the Notices board`).toBe(false);
      expect(overlaps(key, ['operating-cost-entries']), `${kind} → ${JSON.stringify(key)} refreshes the Operating costs editor`).toBe(false);
    }
  });
});

describe('Notifications — a training proof decided', () => {
  it('refreshes the person’s own training pages and Grow my pay’s training card when their proof is approved or not', () => {
    const keys = NOTIFICATION_REFRESHES.MY_TRAINING_PROOF ?? [];
    expect(keys).toEqual(expect.arrayContaining([['external-training'], ['pay-incentives']]));
    // Grow my pay (My pay) reads the person's incentives under this key; the refresh must reach it.
    const growMyPay = personIncentivesKey('t-tina');
    expect(keys.some(k => JSON.stringify(growMyPay.slice(0, k.length)) === JSON.stringify(k))).toBe(true);
  });
});

describe('Notifications — a reward delivered or cancelled', () => {
  it('refreshes the person’s rewards, balance and points history — a cancel gives points back (BR-PTS-25)', () => {
    expect(NOTIFICATION_REFRESHES.MY_REWARD_DELIVERED).toEqual([['points-redemptions'], ['points-teacher'], ['points-tx']]);
  });
});

describe('Notifications — the bell refreshes the screens a new one is about', () => {
  it('refreshes nothing when it first loads — only what arrives while the app is open', async () => {
    server.notifications = { items: [note('n2', 'SCHOOL_NEWS'), note('n1', 'STAFF_NOTICE')], unread: 1 };
    showBell();
    // The file's first bell, so it also pays the start-up cost: on a busy machine the load can take over the finder's 1 s.
    expect(await screen.findByRole('button', { name: 'Notifications, 1 unread' }, { timeout: 10_000 })).toBeTruthy();
    // The load has landed; let anything it set off finish too, so a refresh can't slip in after the check.
    await act(async () => { await new Promise(done => setTimeout(done, 50)); });
    expect(outOfDate()).toEqual([]);
  }, 15_000);

  it('on a new School news notification, refreshes School news and the Notices badge — but not the board, or screens it isn’t about', async () => {
    showBell();
    expect(await screen.findByRole('button', { name: 'Notifications, 1 unread' })).toBeTruthy();
    expect(outOfDate()).toEqual([]);
    await poll([note('n2', 'SCHOOL_NEWS'), note('n1', 'STAFF_NOTICE')]);
    await waitFor(() => expect(screen.getByRole('button', { name: 'Notifications, 2 unread' })).toBeTruthy());
    await waitFor(() => expect(outOfDate()).toEqual(['schoolNews', 'noticeBadge']));
  });

  it('refreshes nothing when a notification is only marked read', async () => {
    server.notifications = { items: [note('n2', 'SCHOOL_NEWS'), note('n1', 'STAFF_NOTICE', '2026-12-14T02:00:00Z')], unread: 1 };
    showBell();
    expect(await screen.findByRole('button', { name: 'Notifications, 1 unread' })).toBeTruthy();
    await poll([note('n2', 'SCHOOL_NEWS', '2026-12-15T03:00:00Z'), note('n1', 'STAFF_NOTICE', '2026-12-14T02:00:00Z')]);
    await waitFor(() => expect(screen.getByRole('button', { name: 'Notifications' })).toBeTruthy());
    expect(outOfDate()).toEqual([]);
  });
});

describe('Notifications — a reward redeemed, for HR to deliver (FB-102 F2)', () => {
  it('refreshes every Rewards to deliver view and its “To deliver” card — not HR’s staff points lists', () => {
    // Exactly these two: a shorter ['points-hr'] would also refetch the staff points lists.
    expect(NOTIFICATION_REFRESHES.REWARD_REDEEMED).toEqual([['points-hr', 'redemptions'], ['points-hr', 'redemption-summary']]);
  });
});

describe('Notifications — a colleague’s points request (ADR 0045)', () => {
  it('refreshes To approve and its count when a request to decide arrives, and the asker’s My requests and form when theirs is decided', () => {
    // The To approve list's own key, so the list a decider is looking at reloads — and not HR's staff points lists.
    expect(NOTIFICATION_REFRESHES.POINTS_REQUESTED).toEqual([[...waitingRequestsKey]]);
    expect(NOTIFICATION_REFRESHES.MY_POINTS_REQUEST).toEqual([['points-requests'], ['points-request-options']]);
  });
});
