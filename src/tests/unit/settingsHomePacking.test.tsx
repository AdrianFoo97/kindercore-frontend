import { describe, it, expect, vi, beforeAll, afterAll } from 'vitest';
import { Profiler } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { visibleGroups } from '../../pages/settings/settingsNav.js';

// The Settings home measures each group card and packs the cards into columns. Its first version crashed with "Maximum
// update depth exceeded": measuring made a render, the render re-measured, and so on. jsdom has no layout, so a fake
// ResizeObserver plays the browser: it reports each element after it's observed, a card's height comes from its rows, and
// the test can nudge a card. The page must render every group card, settle (no endless reports or renders), observe each
// card once (stable ref callbacks), ignore a 1 px wobble, and re-pack once for a real change in height.

// Packing runs only when a height or the column count changes — counted through the real function.
const packs = vi.hoisted(() => ({ calls: 0 }));
vi.mock('../../pages/settings/settingsColumns.js', async orig => {
  const real = await orig<typeof import('../../pages/settings/settingsColumns.js')>();
  return { ...real, packColumns: (...a: Parameters<typeof real.packColumns>) => { packs.calls += 1; return real.packColumns(...a); } };
});
vi.mock('../../pages/settings/useSettingsAccess.js', () => ({ useSettingsGroups: () => ({ groups: visibleGroups(true), loading: false }) }));
// The access read: answered, unless a test says it failed (the card then shows in place of the settings).
const perm = vi.hoisted(() => ({ failed: false, retrying: false, retry: vi.fn() }));
vi.mock('../../hooks/usePermissions.js', () => ({ usePermissions: () => perm }));
const { default: SettingsHomePage } = await import('../../pages/settings/SettingsHomePage.js');

const pending = new Map<FakeResizeObserver, Set<Element>>();
let observeCalls = 0;
/** Extra height per element (a card that grew), and a 1 px wobble applied to every card. */
const extra = new WeakMap<Element, number>();
let wobble = 0;

class FakeResizeObserver {
  private watched = new Set<Element>();
  constructor(private cb: ResizeObserverCallback) {}
  observe(el: Element) { observeCalls += 1; this.watched.add(el); this.queue(el); }
  unobserve(el: Element) { this.watched.delete(el); }
  disconnect() { this.watched.clear(); pending.delete(this); }
  queue(el: Element) { if (!pending.has(this)) pending.set(this, new Set()); pending.get(this)!.add(el); }
  /** Reports the cards again (a card is the measured box holding its heading) — as a browser does when their size changes. */
  reportCards() { for (const el of this.watched) if (/^H[23]$/.test(el.firstElementChild?.tagName ?? '')) this.queue(el); }
  deliver(els: Set<Element>) {
    const entries = [...els].filter(el => this.watched.has(el)).map(target => ({ target, contentRect: { width: 1000, height: 0 } }) as unknown as ResizeObserverEntry);
    if (entries.length) this.cb(entries, this as unknown as ResizeObserver);
  }
}
const live = new Set<FakeResizeObserver>();
const RealRO = globalThis.ResizeObserver;
const realRect = HTMLElement.prototype.getBoundingClientRect;
beforeAll(() => {
  globalThis.ResizeObserver = class extends FakeResizeObserver { constructor(cb: ResizeObserverCallback) { super(cb); live.add(this); } } as unknown as typeof ResizeObserver;
  // A card is as tall as its rows: a heading and 60 px per setting, plus any extra and the wobble.
  HTMLElement.prototype.getBoundingClientRect = function (this: HTMLElement) {
    const height = 40 + 60 * this.querySelectorAll('a').length + (extra.get(this) ?? 0) + wobble;
    return { x: 0, y: 0, top: 0, left: 0, right: 300, bottom: height, width: 300, height, toJSON: () => ({}) } as DOMRect;
  };
});
afterAll(() => { globalThis.ResizeObserver = RealRO; HTMLElement.prototype.getBoundingClientRect = realRect; });

/** Delivers every queued report, as the browser would after layout, until none are left. Fails if it never settles. */
async function settle() {
  for (let round = 0; round < 25; round++) {
    if (pending.size === 0) return round;
    const batch = [...pending.entries()];
    pending.clear();
    await act(async () => { for (const [ro, els] of batch) ro.deliver(els); });
  }
  throw new Error('The page never settled: measuring kept making more reports');
}

describe('Settings home — measuring and packing the cards', () => {
  it('renders every group card, settles, observes each card once, ignores a 1 px wobble and re-packs once for a real change', async () => {
    const errors = vi.spyOn(console, 'error');
    let commits = 0;
    render(
      <MemoryRouter>
        <Profiler id="settings" onRender={() => { commits += 1; }}><SettingsHomePage /></Profiler>
      </MemoryRouter>,
    );
    await settle();

    // Every group the person may see is a card with its heading.
    const headings = screen.getAllByRole('heading').map(h => h.textContent?.trim());
    const groups = visibleGroups(true);
    expect(groups.length).toBeGreaterThan(5);
    for (const g of groups) expect(headings, g.label).toContain(g.label);
    const cardCount = groups.length;
    const observedOnce = observeCalls;
    // Each card once, plus one width watcher per block of cards — never more observations than cards + blocks.
    expect(observedOnce).toBeGreaterThanOrEqual(cardCount);
    expect(observedOnce).toBeLessThan(cardCount * 2);

    // The browser reports again with a 1 px wobble: nothing is re-packed, and the page settles.
    const packed = packs.calls;
    for (const w of [1, 0, 1]) {
      wobble = w;
      for (const ro of live) ro.reportCards();
      await settle();
    }
    expect(packs.calls).toBe(packed);
    const settled = commits;

    // One card grows by 80 px: the page re-packs once and settles, without detaching and re-observing any card.
    const card = screen.getByRole('heading', { name: groups[0].label }).parentElement!;
    extra.set(card, 80);
    for (const ro of live) ro.reportCards();
    await settle();
    expect(packs.calls).toBe(packed + 1); // only the grown card's block
    expect(commits).toBeGreaterThan(settled);
    expect(commits - settled).toBeLessThanOrEqual(3);
    expect(observeCalls).toBe(observedOnce);

    expect(errors.mock.calls.map(c => String(c[0])).filter(m => /Maximum update depth/.test(m))).toEqual([]);
    errors.mockRestore();
  }, 15_000); // Renders every Settings card (~3 s alone): room for a busy machine — it timed out at 5 s beside other files (2026-12-24).
});

describe('Settings home — when the access check fails', () => {
  function Where() { const l = useLocation(); return <output data-testid="where">{l.pathname}</output>; }

  it('shows “Couldn’t check your access” with Retry in place of the settings — no move to /no-access — and Retry reads the access again', () => {
    perm.failed = true;
    perm.retry.mockReset();
    try {
      render(<MemoryRouter initialEntries={['/settings']}><SettingsHomePage /><Where /></MemoryRouter>);
      expect(screen.getByRole('heading', { name: 'Couldn’t check your access' })).toBeTruthy();
      expect(screen.getByTestId('where').textContent).toBe('/settings');
      expect(screen.queryByRole('link')).toBeNull();
      fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
      expect(perm.retry).toHaveBeenCalledTimes(1);
    } finally { perm.failed = false; }
  });
});
