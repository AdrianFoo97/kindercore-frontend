import { describe, it, expect } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { renderToStaticMarkup } from 'react-dom/server';
import IdentityHero from '../../pages/teacherHome/IdentityHero.js';

// Staff Home → the identity card (user, 2026-12-31): a coloured cover across the top that fades into the card — a clear
// violet (#D4C5FC) every day, gold (#FDE08A) on a High Performer's card — with the toys (block house, rainbow arch, ball)
// standing on it, drawn with CSS shapes, no picture file. No icon anywhere on the card, no circle at the top right. Their
// role and stars sit right under their name, beside the photo, with the "Couldn’t load your progress." line with Retry in
// the role's place. On a gold card the "High performer" pill (sentence case) sits on its own in the card's top-right
// corner, over the cover (2027-01-01; beside the name it ran into the toys, in the body it crowded the progress). The test
// browser can't measure where things land, so the corner is read from the page's order and the pill's own style. The cover's colour is a CSS
// background, so the page's own markup is read for it (the test browser drops some backgrounds a real browser draws).

const mei = { name: 'Mei Ling', ownPhoto: false, avatarColor: '#7c3aed', role: 'Lead Teacher', stars: 2, badgeUrl: null, progress: { pct: 40, label: '40% to Senior Teacher' } };

/** The card as the page sends it, in lower case (so a colour matches however its hex is written). */
const markupOf = (ui: React.ReactElement) => renderToStaticMarkup(ui).toLowerCase();
const VIOLET = '#d4c5fc';
const GOLD = '#fde08a';
/** Their role's line: the level stars, named “2-star Lead Teacher” when hovered (the role's words may be split for wrapping). */
const rankLine = (card: HTMLElement) => card.querySelector<HTMLElement>('[title="2-star Lead Teacher"]')!;

/** The smallest part of the card holding all of these — what is grouped together on screen. */
function smallestHolding(...parts: HTMLElement[]): HTMLElement {
  let block: HTMLElement | null = parts[0];
  while (block && !parts.every(p => block!.contains(p))) block = block.parentElement;
  if (!block) throw new Error('not all in one card');
  return block;
}

describe('Staff Home — the identity card’s cover', () => {
  it('has no icon in a circle at the top right — the only pictures are the rank stars and the flag at the goal', () => {
    render(<IdentityHero {...mei} />);
    const card = screen.getByRole('region', { name: 'Mei Ling, Lead Teacher, 40% to Senior Teacher' });
    expect(card.querySelector('svg[data-icon="seedling"]')).toBeNull();
    const pictures = new Set([...card.querySelectorAll('svg[data-icon]')].map(s => s.getAttribute('data-icon')));
    expect([...pictures].sort()).toEqual(['flag', 'star']);
  });

  it('colours the cover violet every day and gold on a High Performer’s card, with no picture in it', () => {
    const everyday = markupOf(<IdentityHero {...mei} />);
    const high = markupOf(<IdentityHero {...mei} topPerformer />);
    expect(everyday).toContain(VIOLET);
    expect(everyday).not.toContain(GOLD);
    expect(high).toContain(GOLD);
    expect(high).not.toContain(VIOLET);
    expect(everyday).not.toContain('url(');
    expect(high).not.toContain('url(');
  });

  it('puts their role and its stars right under their name, beside their photo — above the progress line', () => {
    render(<IdentityHero {...mei} />);
    const card = screen.getByRole('region');
    const block = smallestHolding(within(card).getByText('Mei Ling'), rankLine(card), within(card).getByText('M'));
    expect(block.textContent).toContain('Lead Teacher');
    expect(block.textContent).not.toContain('40% to Senior Teacher');
  });

  it('on a High Performer’s card, puts the “High performer” pill on its own in the card’s top-right corner, over the cover — before their photo and name, apart from the progress', () => {
    const { rerender } = render(<IdentityHero {...mei} topPerformer />);
    const card = screen.getByRole('region');
    const pill = within(card).getByText('High performer');
    const who = smallestHolding(within(card).getByText('Mei Ling'), rankLine(card), within(card).getByText('M'));
    const progress = within(card).getByText('40% to Senior Teacher');
    // First in the card after the cover: before the photo, name and role, and not among them …
    expect(who.contains(pill)).toBe(false);
    expect(pill.compareDocumentPosition(who) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // … nor with the progress line: only the whole card holds the pill and either of them.
    expect(smallestHolding(pill, progress)).toBe(card);
    expect(smallestHolding(pill, who)).toBe(card);
    // Lifted out of the card's flow and pinned to a corner (top and right), so it floats over the cover.
    let pinned: HTMLElement | null = pill;
    while (pinned && pinned !== card && pinned.style.position !== 'absolute') pinned = pinned.parentElement;
    expect(pinned).not.toBe(card);
    expect(pinned!.style.position).toBe('absolute');
    expect(pinned!.style.top).not.toBe('');
    expect(pinned!.style.right).not.toBe('');
    // Screen readers hear it in the card's name and the photo's hover words, in sentence case like the pill.
    expect(card.getAttribute('aria-label')).toBe('Mei Ling, High performer, Lead Teacher, 40% to Senior Teacher');
    expect(card.querySelector('[title="High performer on the latest appraisal"]')).not.toBeNull();
    // Everyone else's card has no pill at all.
    rerender(<IdentityHero {...mei} />);
    expect(screen.queryByText('High performer')).toBeNull();
  });

  it('when their career couldn’t load, says so with Retry under their name, where the role would be', () => {
    render(<IdentityHero {...mei} onRetry={() => {}} footer={<a href="/teachers/t-1/my-strengths">Known for Love · 3 times</a>} />);
    const card = screen.getByRole('region');
    const failed = within(card).getByRole('status');
    expect(failed.textContent).toContain('Couldn’t load your progress.');
    const block = smallestHolding(within(card).getByText('Mei Ling'), failed, within(card).getByText('M'));
    expect(within(block).getByRole('button', { name: 'Retry' })).toBeTruthy();
    expect(block.textContent).not.toContain('Known for Love');
    expect(within(card).queryByText('Lead Teacher')).toBeNull();
  });

  it('writes the gold “High performer” pill in sentence case, not capitals', () => {
    render(<IdentityHero {...mei} topPerformer />);
    const pill = within(screen.getByRole('region')).getByText('High performer');
    expect(getComputedStyle(pill).textTransform).not.toBe('uppercase');
  });
});
