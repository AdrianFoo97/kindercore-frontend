import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { faMinus, faPen, faPlus, faTrash } from '@fortawesome/free-solid-svg-icons';
import type { RowMenuEntry } from '../../components/common/RowMenu.js';

// A row's ⋯ menu (components/common/RowMenu.tsx; UI-CONVENTIONS §4), used on HR's staff points list and Rewards to deliver
// (FB-102 F1, F2; AC-PTS-113, 121, 126): a control that can't be used stays in the menu, greyed, with its reason at the
// menu's foot (a phone has no tooltip) — never hidden. Focus goes into the menu, the arrow keys move, Escape and a pick
// hand focus back to the ⋯. Drawn for real; only the screen size is faked.

const screenSize = vi.hoisted(() => ({ isMobile: false }));
vi.mock('../../hooks/useIsMobile.js', () => ({ useIsMobile: () => ({ isMobile: screenSize.isMobile, isTablet: false, width: screenSize.isMobile ? 390 : 1280 }) }));
const { default: RowMenu } = await import('../../components/common/RowMenu.js');

const LEFT = 'Amelia left on 27 Nov, so Amelia’s points can’t change.';
const SPENT = 'Points spent on a reward can’t be changed.';
const act$ = { grant: vi.fn(), deduct: vi.fn(), open: vi.fn(), remove: vi.fn() };

function menu(items: RowMenuEntry[], title?: string) {
  render(<><button type="button">Before</button><RowMenu label="Actions for Amelia Tan" items={items} title={title} /></>);
  const dots = screen.getByRole('button', { name: 'Actions for Amelia Tan' });
  fireEvent.click(dots);
  return dots;
}
const items = (): RowMenuEntry[] => [
  { icon: faPlus, label: 'Grant points…', onClick: act$.grant, disabledReason: LEFT },
  { icon: faMinus, label: 'Deduct points…', onClick: act$.deduct, disabledReason: LEFT },
  { icon: faPen, label: 'Open', onClick: act$.open },
  'separator',
  { icon: faTrash, label: 'Remove…', onClick: act$.remove, danger: true, disabledReason: SPENT, disabledNote: <a href="/hr/rewards">Go to Rewards to deliver</a> },
];
const entries = () => within(screen.getByRole('menu')).getAllByRole('menuitem');

beforeEach(() => {
  screenSize.isMobile = false;
  for (const f of Object.values(act$)) f.mockClear();
});

describe('A row’s ⋯ menu — a control that can’t be used', () => {
  it('keeps a disabled item in the menu, greyed with its reason as its tooltip, and gives each reason once at the foot — the linked version where there is one', () => {
    menu(items());
    expect(entries().map(e => [e.textContent, e.getAttribute('aria-disabled'), e.getAttribute('title')])).toEqual([
      ['Grant points…', 'true', LEFT],
      ['Deduct points…', 'true', LEFT],
      ['Open', null, null],
      ['Remove…', 'true', SPENT],
    ]);
    const foot = screen.getByRole('menu').querySelector('p')!;
    expect(foot.textContent).toBe(`${LEFT} Go to Rewards to deliver`);
    expect(within(foot).getByRole('link', { name: 'Go to Rewards to deliver' })).toHaveAttribute('href', '/hr/rewards');
    expect(screen.getAllByRole('separator')).toHaveLength(1);
  });

  it('does nothing when a disabled item is clicked — the menu stays open', () => {
    menu(items());
    fireEvent.click(screen.getByRole('menuitem', { name: 'Grant points…' }));
    expect(act$.grant).not.toHaveBeenCalled();
    expect(screen.getByRole('menu')).toBeInTheDocument();
  });

  it('has no foot line when everything can be used', () => {
    menu([{ icon: faPen, label: 'Open', onClick: act$.open }]);
    expect(screen.getByRole('menu').querySelector('p')).toBeNull();
  });
});

describe('A row’s ⋯ menu — the keyboard', () => {
  it('opens with focus on the first item, even when that one can’t be used', () => {
    const dots = menu(items());
    expect(dots).toHaveAttribute('aria-expanded', 'true');
    expect(document.activeElement).toBe(screen.getByRole('menuitem', { name: 'Grant points…' }));
  });

  it('moves down and up the items with ↓ and ↑, going round at either end', () => {
    menu(items());
    const focused = () => (document.activeElement as HTMLElement).textContent;
    const press = (key: string) => fireEvent.keyDown(document.activeElement!, { key });
    press('ArrowDown');
    expect(focused()).toBe('Deduct points…');
    press('ArrowDown');
    press('ArrowDown');
    expect(focused()).toBe('Remove…');
    press('ArrowDown');
    expect(focused()).toBe('Grant points…');
    press('ArrowUp');
    expect(focused()).toBe('Remove…');
  });

  it('closes on Escape and puts focus back on the ⋯', () => {
    const dots = menu(items());
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
    expect(screen.queryByRole('menu')).toBeNull();
    expect(dots).toHaveAttribute('aria-expanded', 'false');
    expect(document.activeElement).toBe(dots);
  });

  it('runs the picked item once, closes, and puts focus back on the ⋯', () => {
    const dots = menu(items());
    fireEvent.click(screen.getByRole('menuitem', { name: 'Open' }));
    expect(act$.open).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('menu')).toBeNull();
    expect(document.activeElement).toBe(dots);
  });

  it('closes on a click outside without taking focus back', () => {
    menu(items());
    const before = screen.getByRole('button', { name: 'Before' });
    act(() => { fireEvent.mouseDown(before); });
    expect(screen.queryByRole('menu')).toBeNull();
    expect(act$.grant).not.toHaveBeenCalled();
  });
});

describe('A row’s ⋯ menu — on a phone', () => {
  it('opens as a centred pop-up (never a bottom sheet) naming the row, with the reasons at its foot and a Cancel that closes it', () => {
    screenSize.isMobile = true;
    const dots = menu(items(), 'Amelia Tan · 120 points');
    expect(screen.getByText('Amelia Tan · 120 points')).toBeInTheDocument();
    // Centred on the screen, at most 320 wide like ConfirmDialog's phone card.
    const card = screen.getByRole('menu').parentElement as HTMLElement;
    const backdrop = card.parentElement as HTMLElement;
    expect([backdrop.style.position, backdrop.style.alignItems, backdrop.style.justifyContent]).toEqual(['fixed', 'center', 'center']);
    expect(card.style.width).toBe('min(320px, 100%)');
    expect(screen.getByRole('menu').querySelector('p:last-of-type')!.textContent).toBe(`${LEFT} Go to Rewards to deliver`);
    expect(screen.getByRole('menuitem', { name: 'Open' }).style.minHeight).toBe('48px');
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('menu')).toBeNull();
    expect(document.activeElement).toBe(dots);
  });
});
