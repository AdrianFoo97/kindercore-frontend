import { describe, it, expect, vi, beforeEach } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { RequestColleague } from '../../api/points.js';
import FindColleagueSheet from '../../pages/rewards/FindColleagueSheet.js';

// Nominate → Who → Find a colleague (UI-CONVENTIONS §5 "The form in two steps"; BR-PTS-166, 184): the search box, then
// the colleagues — the recent ones as "Recent", then "Everyone", those no one can approve for last and off. Rendered for
// real; nothing is faked but the pick and close callbacks.

const COLLEAGUES = (): RequestColleague[] => [
  { teacherId: 't-ai', name: 'Nurul Aisyah', branch: 'Bangsar', blocked: null },
  { teacherId: 't-ai2', name: 'Nurul Aisyah', branch: 'Cheras', blocked: null },
  { teacherId: 't-ravi', name: 'Ravi', blocked: null },
  { teacherId: 't-siti', name: 'Siti', blocked: 'canGrant' },
  { teacherId: 't-nora', name: 'Nora', blocked: 'noDecider' },
];
const onPick = vi.fn();
const onClose = vi.fn();

function open(recentIds: string[] = ['t-ravi'], colleagues = COLLEAGUES()) {
  const client = new QueryClient();
  const ui = (ids: string[], list: RequestColleague[]) => (
    <QueryClientProvider client={client}><FindColleagueSheet colleagues={list} recentIds={ids} onPick={onPick} onClose={onClose} /></QueryClientProvider>
  );
  const view = render(ui(recentIds, colleagues));
  return { ...view, change: (ids: string[], list = colleagues) => view.rerender(ui(ids, list)) };
}
/** What a row says: its name and the line under it (the avatar beside it is hidden from screen readers). */
const said = (o: Element) => Array.from(o.children).filter(c => !c.hasAttribute('aria-hidden')).map(c => c.textContent).join('');
const box = () => screen.getByRole('combobox', { name: 'Search by name' });
const rows = (inside: HTMLElement = screen.getByRole('listbox', { name: 'Colleagues' })) =>
  within(inside).getAllByRole('option').map(o => [said(o), o.getAttribute('aria-disabled')]);
const highlighted = () => screen.getAllByRole('option').filter(o => o.getAttribute('aria-selected') === 'true').map(said);

// jsdom has no scrollIntoView: faked, and watched (the highlighted row is kept in view).
const scrolled = vi.fn();
beforeEach(() => { onPick.mockReset(); onClose.mockReset(); scrolled.mockClear(); Element.prototype.scrollIntoView = scrolled; });

describe('Nominate — Find a colleague', () => {
  it('with nothing typed, shows “Recent” then “Everyone” as named groups — those nobody can approve for last, off, saying why', () => {
    open(['t-ravi']);
    expect(screen.getByRole('dialog', { name: 'Find a colleague' })).toBeInTheDocument();
    expect(box()).toHaveFocus();
    const groups = screen.getAllByRole('group');
    expect(groups.map(g => g.getAttribute('aria-label'))).toEqual(['Recent', 'Everyone']);
    expect(rows(groups[0])).toEqual([['Ravi', null]]);
    expect(rows(groups[1])).toEqual([
      ['Nurul AisyahBangsar', null], ['Nurul AisyahCheras', null], ['SitiYou can grant them happiness points yourself', null],
      ['NoraNo one can approve happiness points for them yet', 'true'],
    ]);
  });

  it('with no recent colleague, or once a name is typed, shows one plain list with no groups', () => {
    open([]);
    expect(screen.queryAllByRole('group')).toEqual([]);
    expect(rows().map(r => r[0])).toEqual(['Nurul AisyahBangsar', 'Nurul AisyahCheras', 'Ravi', 'SitiYou can grant them happiness points yourself', 'NoraNo one can approve happiness points for them yet']);
    cleanup();
    open(['t-ravi']);
    fireEvent.change(box(), { target: { value: 'nurul' } });
    expect(screen.queryAllByRole('group')).toEqual([]);
    expect(rows()).toEqual([['Nurul AisyahBangsar', null], ['Nurul AisyahCheras', null]]);
  });

  it('says “No colleagues match.” when nothing matches what is typed', () => {
    open();
    fireEvent.change(box(), { target: { value: 'zzz' } });
    expect(screen.getByText('No colleagues match.')).toBeInTheDocument();
    expect(screen.queryByRole('listbox')).toBeNull();
  });

  it('picks a colleague on a tap; a tap on one nobody can approve for does nothing', () => {
    open();
    fireEvent.click(screen.getByRole('option', { name: /^Nora/ }));
    expect(onPick).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('option', { name: /^Siti/ }));
    expect(onPick).toHaveBeenCalledWith('t-siti');
  });

  it('picks the highlighted colleague on Return — the first one that can be picked — and the arrow keys, keeping the row in view, skip those that are off', () => {
    open([]);
    expect(highlighted()).toEqual(['Nurul AisyahBangsar']);
    for (let i = 0; i < 10; i++) fireEvent.keyDown(box(), { key: 'ArrowDown' });
    expect(highlighted()).toEqual(['SitiYou can grant them happiness points yourself']); // never Nora, off and last
    expect(scrolled).toHaveBeenLastCalledWith({ block: 'nearest' }); // the highlighted row is kept in view
    fireEvent.keyDown(box(), { key: 'ArrowUp' });
    fireEvent.keyDown(box(), { key: 'Enter' });
    expect(onPick).toHaveBeenCalledTimes(1);
    expect(onPick).toHaveBeenCalledWith('t-ravi');
  });

  it('picks nothing on Return when only people nobody can approve for match', () => {
    open();
    fireEvent.change(box(), { target: { value: 'nora' } });
    expect(highlighted()).toEqual([]);
    fireEvent.keyDown(box(), { key: 'Enter' });
    expect(onPick).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('closes on Escape or Cancel without picking anyone', () => {
    open();
    fireEvent.keyDown(box(), { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onClose).toHaveBeenCalledTimes(2);
    expect(onPick).not.toHaveBeenCalled();
  });

  it('clears a typed name on the first Escape and stays open — the second Escape closes it', () => {
    open();
    fireEvent.change(box(), { target: { value: 'Ravi' } });
    fireEvent.keyDown(box(), { key: 'Escape' });
    expect((box() as HTMLInputElement).value).toBe('');
    expect(onClose).not.toHaveBeenCalled();
    expect(rows().length).toBeGreaterThan(1);
    fireEvent.keyDown(box(), { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onPick).not.toHaveBeenCalled();
  });

  it('keeps the order it opened with while the colleagues reload underneath, so nothing moves under the finger', () => {
    const view = open(['t-ravi']);
    const before = rows();
    view.change(['t-siti', 't-ai2']);
    expect(rows()).toEqual(before);
    expect(screen.getAllByRole('group').map(g => g.getAttribute('aria-label'))).toEqual(['Recent', 'Everyone']);
  });
});
