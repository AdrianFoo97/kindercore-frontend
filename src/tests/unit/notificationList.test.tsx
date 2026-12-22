import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import NotificationList from '../../components/common/NotificationList.js';
import type { AppNotification } from '../../api/notifications.js';

// The bell's rows (components/common/NotificationList.tsx): each kind has its own icon and colours, so a glance tells a
// reward to deliver from a points update; a kind without its own look falls back to a grey bell. Drawn for real.

const note = (id: string, kind: string, title: string): AppNotification => ({
  id, kind, title, body: null, link: '/hr/rewards?r=rd-1', createdAt: '2026-12-15T02:00:00Z', readAt: null,
});
/** The icon a row shows, and the colours of its circle. */
function lookOf(title: string) {
  const circle = screen.getByRole('button', { name: title }).querySelector('svg')!.parentElement as HTMLElement;
  return { icon: circle.querySelector('svg')!.getAttribute('data-icon'), color: circle.style.color, bg: circle.style.background };
}

describe('Notification bell — how each kind looks', () => {
  it('shows a reward redeemed for HR to deliver with an open box in indigo (FB-102 F2)', () => {
    render(<NotificationList items={[note('n1', 'REWARD_REDEEMED', 'Reward redeemed: Coffee treat — Mia Member')]} large={false} onOpen={vi.fn()} onOpenGroup={vi.fn()} />);
    expect(lookOf('Reward redeemed: Coffee treat — Mia Member')).toEqual({ icon: 'box-open', color: 'rgb(79, 91, 213)', bg: 'rgb(238, 242, 255)' });
  });

  it('keeps a person’s own reward news as a gift, apart from HR’s box', () => {
    render(<NotificationList items={[note('n1', 'MY_REWARD_DELIVERED', 'Reward delivered: Coffee treat')]} large={false} onOpen={vi.fn()} onOpenGroup={vi.fn()} />);
    expect(lookOf('Reward delivered: Coffee treat').icon).toBe('gift');
  });

  it('shows a colleague’s points request, to decide and its outcome, as a hand holding a heart in amber (ADR 0045)', () => {
    render(<NotificationList items={[note('n1', 'POINTS_REQUESTED', 'Points request: Nurul Aisyah'), note('n2', 'MY_POINTS_REQUEST', 'Request approved: Nurul Aisyah')]} large={false} onOpen={vi.fn()} onOpenGroup={vi.fn()} />);
    const look = { icon: 'hand-holding-heart', color: 'rgb(161, 98, 7)', bg: 'rgb(254, 252, 232)' };
    expect(lookOf('Points request: Nurul Aisyah')).toEqual(look);
    expect(lookOf('Request approved: Nurul Aisyah')).toEqual(look);
  });

  it('falls back to a grey bell for a kind without its own look', () => {
    render(<NotificationList items={[note('n1', 'SOMETHING_NEW', 'Something new')]} large={false} onOpen={vi.fn()} onOpenGroup={vi.fn()} />);
    expect(lookOf('Something new')).toEqual({ icon: 'bell', color: 'rgb(71, 85, 105)', bg: 'rgb(241, 245, 249)' });
  });
});
