import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';

// Staff Home → Current focus (user, 2026-12-15): one card per pinned quest, the title only — no line under it (the next
// role is said once, on the heading line, by Home). A required quest carries a quiet “Required” tag, which a screen reader
// hears as part of the button's name instead. With nothing pinned, one card leads to the board, and keeps its line of
// explanation. The cards render for real.

const { default: CurrentFocus } = await import('../../pages/teacherHome/CurrentFocus.js');

const PALETTE = { card: '#fff', cardBorder: '#e2e8f0', pSoft: '#f5f3ff', pAccent: '#7c3aed', pBorder: '#ddd6fe', textStrong: '#0f172a', muted: '#64748b', mutedSoft: '#94a3b8' };
const show = (missions: { id: string; title: string; required?: boolean | null }[], hasOpenMissions = true) => {
  const onOpen = vi.fn();
  render(<CurrentFocus missions={missions} hasOpenMissions={hasOpenMissions} palette={PALETTE} onOpen={onOpen} />);
  return onOpen;
};

describe('Staff Home — the Current focus cards', () => {
  it('shows each pinned quest by its title alone, marks a required one “Required”, and opens the quest tapped', () => {
    const onOpen = show([
      { id: 'q1', title: 'Lead a parent workshop', required: true },
      { id: 'q2', title: 'Observe a colleague', required: false },
      { id: 'q3', title: 'Plan a theme week', required: null },
    ]);
    const cards = screen.getAllByRole('button');
    expect(cards.map(c => c.getAttribute('aria-label'))).toEqual(['Open Lead a parent workshop, required', 'Open Observe a colleague', 'Open Plan a theme week']);
    expect(cards.map(c => c.textContent)).toEqual(['Lead a parent workshopRequired', 'Observe a colleague', 'Plan a theme week']);
    // The tag is for the eye only — the button's name already says it.
    const tag = within(cards[0]).getByText('Required');
    expect(tag.getAttribute('aria-hidden')).toBe('true');
    expect(screen.queryByText(/Required for promotion|A step toward|A required step|A growth step/)).toBeNull();
    fireEvent.click(cards[1]);
    expect(onOpen).toHaveBeenLastCalledWith('q2');
    fireEvent.click(cards[0]);
    expect(onOpen).toHaveBeenLastCalledWith('q1');
  });

  it('keeps the cards inside the page’s width, so a long title is cut short rather than pushing the page sideways', () => {
    show([{ id: 'q1', title: 'A very long quest title that would never fit on one line of a phone screen', required: true }]);
    const card = screen.getByRole('button');
    expect((card.parentElement as HTMLElement).style.gridTemplateColumns).toBe('minmax(0, 1fr)');
    const title = within(card).getByText(/A very long quest title/);
    expect([title.style.whiteSpace, title.style.overflow, title.style.textOverflow]).toEqual(['nowrap', 'hidden', 'ellipsis']);
  });

  it('with nothing pinned, offers one card to the board that keeps its line of explanation — pick one, or all caught up', () => {
    const pick = show([], true);
    const card = screen.getByRole('button', { name: 'Open Pick your next focus' });
    expect(card.textContent).toBe('Pick your next focusPin up to three quests from the board to focus on.');
    fireEvent.click(card);
    expect(pick).toHaveBeenCalledWith(null);
  });

  it('with nothing left to do, says “You’re all caught up” with its line, and still opens the board', () => {
    const done = show([], false);
    const card = screen.getByRole('button', { name: 'Open You\'re all caught up' });
    expect(card.textContent).toBe('You\'re all caught upNice work — explore what\'s next below.');
    expect(screen.queryByText('Required')).toBeNull();
    fireEvent.click(card);
    expect(done).toHaveBeenCalledWith(null);
  });
});
