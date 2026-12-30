import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { faTrophy } from '@fortawesome/free-solid-svg-icons';
import { EmptyCard, LoadState } from '../../pages/rewards/rewardsUi.js';

// The staff Rewards pages' state cards in the v4 look (v4-tabs/ranking SPEC, "States"): a "nothing yet" card that shows
// its icon in a lilac circle when given one (the Leaderboard's trophy) and no circle otherwise; and the failed card,
// which offers Retry and says "Trying again…" while the retry runs, when a tap does nothing.

describe('Rewards — the “nothing yet” card', () => {
  it('shows its icon in a lilac circle when given one, and no circle without one', () => {
    const withIcon = render(<EmptyCard icon={faTrophy} line="Points earned this month show here.">No points yet this month.</EmptyCard>);
    const circle = withIcon.container.querySelector<HTMLElement>('span[aria-hidden]')!;
    expect(circle.querySelector('svg[data-icon="trophy"]')).not.toBeNull();
    expect(circle.style.background).toBe('rgb(237, 233, 254)'); // STAFF.lilac
    expect(screen.getByText('No points yet this month.')).toBeTruthy();
    expect(screen.getByText('Points earned this month show here.')).toBeTruthy();
    withIcon.unmount();

    const plain = render(<EmptyCard>Nothing ready to use.</EmptyCard>);
    expect(plain.container.querySelector('span[aria-hidden]')).toBeNull();
    expect(plain.container.querySelector('svg')).toBeNull();
  });
});

describe('Rewards — the card when loading failed', () => {
  it('says “Couldn’t load the leaderboard.” with Retry, then “Trying again…” while it retries — marked unavailable, a tap doing nothing', () => {
    const onRetry = vi.fn();
    const { rerender } = render(<LoadState loading={false} error onRetry={onRetry} what="the leaderboard" />);
    expect(screen.getByRole('alert').textContent).toContain('Couldn’t load the leaderboard.');
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(onRetry).toHaveBeenCalledTimes(1);

    rerender(<LoadState loading={false} error onRetry={onRetry} what="the leaderboard" busy />);
    const button = screen.getByRole('button', { name: 'Trying again…' });
    expect(button.getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(button);
    expect(onRetry).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('alert').textContent).toContain('Couldn’t load the leaderboard.');
  });
});
