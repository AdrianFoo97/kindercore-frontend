import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { faThumbtack } from '@fortawesome/free-solid-svg-icons';
import { STAFF } from '../../components/common/staffTheme.js';
import { ADMIN_THEME, HeadingLine, STAFF_THEME, StateCard } from '../../pages/staffNotices/NoticeParts.js';
import CategoryTile from '../../pages/staffNotices/CategoryTile.js';
import EventDateTile from '../../pages/schoolEvents/EventDateTile.js';

// The staff Notices board's v4 look (mock-ups v4-tabs/notices/SPEC.md, built 2026-12-31): the shared state card in the
// staff look (a circle icon, a warning circle when it failed, "Trying again…" while a retry runs), group labels that are
// real headings for screen readers in the staff app (the admin pages keep their small label), round category tiles, and
// the board's date tile reading the day before the month. The admin look is left as built.

/** A colour as the browser reports it (jsdom turns #hex into rgb()). */
const css = (hex: string) => { const el = document.createElement('i'); el.style.color = hex; return el.style.color; };
/** The circle drawn above a state card's title, if any. */
const circleIn = (container: HTMLElement) => container.querySelector<HTMLElement>('span[aria-hidden]');

describe('Staff Notices — the state card in the staff look', () => {
  it('shows a red warning circle when loading failed, and says so to a screen reader', () => {
    const { container } = render(<StateCard t={STAFF_THEME} title="Couldn’t load notices." tone="error" action={{ label: 'Retry', onClick: () => {} }} />);
    expect(screen.getByRole('alert').textContent).toContain('Couldn’t load notices.');
    const circle = circleIn(container)!;
    expect(circle.style.background).toBe(css(STAFF.errorBg));
    expect(circle.style.color).toBe(css(STAFF.errorText));
    expect(circle.style.borderRadius).toBe('999px');
    expect(circle.querySelector('svg[data-icon="triangle-exclamation"]')).not.toBeNull();
  });

  it('shows the given icon in a lilac circle on an empty board — and no circle when none is given', () => {
    const { container, unmount } = render(<StateCard t={STAFF_THEME} title="No notices yet." icon={faThumbtack} />);
    const circle = circleIn(container)!;
    expect(circle.style.background).toBe(css(STAFF.lilac));
    expect(circle.querySelector('svg[data-icon="thumbtack"]')).not.toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
    unmount();
    const plain = render(<StateCard t={STAFF_THEME} title="No notices yet." />);
    expect(circleIn(plain.container)).toBeNull();
  });

  it('says “Trying again…” on its button while a retry runs, marked unavailable, and a tap then does nothing', () => {
    const onClick = vi.fn();
    const { rerender } = render(<StateCard t={STAFF_THEME} title="Couldn’t load notices." tone="error" action={{ label: 'Retry', onClick }} />);
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(onClick).toHaveBeenCalledTimes(1);
    rerender(<StateCard t={STAFF_THEME} title="Couldn’t load notices." tone="error" action={{ label: 'Retry', onClick, busy: true }} />);
    const button = screen.getByRole('button', { name: 'Trying again…' });
    expect(button.getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(button);
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});

describe('Staff Notices — group labels', () => {
  it('makes a group’s label (“Pinned”) a real heading in the staff app, but not on the admin pages', () => {
    const { unmount } = render(<HeadingLine t={STAFF_THEME} label="Pinned" end={null} isMobile />);
    expect(screen.getByRole('heading', { level: 2, name: 'Pinned' })).toBeTruthy();
    unmount();
    render(<HeadingLine t={ADMIN_THEME} label="Pinned" end={null} isMobile={false} />);
    expect(screen.getByText('Pinned')).toBeTruthy();
    expect(screen.queryByRole('heading')).toBeNull();
  });
});

describe('Staff Notices — category and date tiles', () => {
  it('draws a category tile as a circle when it is round, and as a rounded square otherwise', () => {
    const tile = (round: boolean) => render(<CategoryTile color="#7c3aed" icon="bullhorn" size={40} round={round} />).container.firstElementChild as HTMLElement;
    expect(tile(true).style.borderRadius).toBe('999px');
    expect(tile(false).style.borderRadius).toBe('11px');
  });

  it('reads the day before the month on the board’s date tile — “12 Dec” — in a 40 × 44 tile', () => {
    const { container } = render(<EventDateTile day="2026-12-12" size="board" tone="upcoming" />);
    const tile = container.firstElementChild as HTMLElement;
    expect([...tile.children].map(c => c.textContent)).toEqual(['12', 'Dec']);
    expect([tile.style.width, tile.style.height]).toEqual(['40px', '44px']);
  });
});
