import { describe, it, expect, vi, beforeEach } from 'vitest';
import { cleanup, render, screen, within, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { Strength } from '../../api/strengths.js';

// My strengths — titled “My values in action” since 2026-12-24 (FB-116; ADR 0052; points-rewards.md BR-PTS-183 to 199; UI-CONVENTIONS §5 "My strengths"): the staff app's
// own page, the Home row that leads to it, and the staff record's view-only Strengths section. Only the strengths requests
// are faked (no server here); the screens render for real.

const api = vi.hoisted(() => ({
  strengths: null as unknown,
  moments: [] as unknown[],
  fails: false,
}));
vi.mock('../../api/strengths.js', async importOriginal => ({
  ...(await importOriginal<typeof import('../../api/strengths.js')>()),
  fetchStrengths: async () => { if (api.fails) throw new Error('offline'); return api.strengths; },
  fetchStrengthMoments: async () => api.moments,
}));
const { default: MyStrengthsPage } = await import('../../pages/strengths/MyStrengthsPage.js');
const { StaffStrengthsSection } = await import('../../pages/strengths/StaffStrengthsSection.js');
const { default: StrengthsRow } = await import('../../pages/teacherHome/StrengthsRow.js');
const { timesLabel } = await import('../../api/strengths.js');

const value = (id: string, name: string, count: number, over: Record<string, unknown> = {}) => ({
  id, name, icon: 'heart', count, level: 'Starter', next: { level: 'Role Model', more: 3 }, removed: false, ...over,
});
const LOVE = value('cv-love', 'Love', 12, { level: 'Role Model', next: { level: 'Champion', more: 8 }, icon: 'hand-heart', place: 0 });
const CARE = value('cv-care', 'Care', 4, { icon: 'child', place: 1 });
const OLD = value('cv-old', 'Grit', 6, { removed: true, place: null });
const LEVELS = [{ name: 'Starter', from: 3 }, { name: 'Role Model', from: 8 }, { name: 'Champion', from: 15 }];
const STRENGTHS = { name: 'Amelia', coreValuesSetUp: true, top: LOVE, values: [LOVE, CARE, OLD], levels: LEVELS };
const MOMENT = {
  id: 'g-1', date: '2026-03-04', at: '2026-03-04T07:45:00.000Z', rule: 'Helped a colleague',
  values: [{ name: 'Love', icon: 'hand-heart' }, { name: 'Care', icon: 'child' }], suggestedByName: 'Siti',
  // From an approved nomination (ADR 0080): only then does the row say who nominated it.
  nominated: true, fileCount: 0, onlyPdf: false, canOpen: false,
};
/** What a screen reader reads in an element: its words without the parts hidden from it, spaces tidied. */
const spoken = (el: Element) => {
  const copy = el.cloneNode(true) as Element;
  copy.querySelectorAll('[aria-hidden="true"]').forEach(h => h.remove());
  return (copy.textContent ?? '').replace(/\s+/g, ' ').trim();
};
/** The values list: the list holding this value's row (it has no name of its own). */
const valuesList = (name: string) => screen.getByText(name).closest('ul')!;
/** The icons drawn inside an element, by Font Awesome name. */
const iconsIn = (el: Element) => [...el.querySelectorAll('svg[data-icon]')].map(s => s.getAttribute('data-icon'));

const signedInAs = (teacherId: string) =>
  localStorage.setItem('user', JSON.stringify({ id: `u-${teacherId}`, email: 'x@kindertech.test', name: 'X', role: 'USER', teacherId }));
const wrap = (ui: React.ReactNode, path = '/') => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter initialEntries={[path]}>{ui}</MemoryRouter>
  </QueryClientProvider>,
);
const page = (id: string) => wrap(<Routes><Route path="/teachers/:id/my-strengths" element={<MyStrengthsPage />} /></Routes>, `/teachers/${id}/my-strengths`);

beforeEach(() => {
  api.strengths = STRENGTHS; api.moments = [MOMENT]; api.fails = false;
  signedInAs('t-1');
});

describe('My strengths — the words', () => {
  // No "N more to ⟨level⟩" anywhere (user, 2026-12-23: "i don't think it's needed"; BR-PTS-192, AC-PTS-203), and no level
  // names at all (user, 2026-12-24: "remove the starter, role model champion").
  it('says how many times — “1 time”, “12 times”, “1,200 times”', () => {
    expect([timesLabel(1), timesLabel(12), timesLabel(1200)]).toEqual(['1 time', '12 times', '1,200 times']);
  });
});

describe('My strengths — the person’s own page', () => {
  it('is titled “My values in action”, shows the value shown most with “Recognised 12 times” — no level, no bar, no “more to” — then the moments — never points', async () => {
    page('t-1');
    expect(await screen.findByRole('heading', { level: 1, name: 'My values in action' })).toBeTruthy();
    const top = await screen.findByRole('region', { name: 'Shown most' });
    expect(within(top).getByText('Love')).toBeTruthy();
    expect(within(top).getByText('Recognised 12 times')).toBeTruthy();
    // No visible heading over the top value (user, 2026-12-26): “Shown most” is its name for screen readers only.
    expect(top.textContent).toBe('LoveRecognised 12 times');
    expect(screen.queryByRole('heading', { name: 'Shown most' })).toBeNull();
    expect(screen.queryByText('Shown most')).toBeNull();
    // Its own icon in place of the heart, hidden from screen readers (AC-PTS-302, 306).
    expect(iconsIn(top)).toEqual(['hand-holding-heart']);
    expect(top.querySelector('svg')!.closest('[aria-hidden="true"]')).not.toBeNull();
    expect(document.body.textContent).not.toMatch(/more to/);
    // No levels, and no key to them.
    expect(document.body.textContent).not.toMatch(/Levels|Starter|Role Model|Champion/);
    const moments = await screen.findByRole('region', { name: 'Moments' });
    expect(within(moments).getByText('Helped a colleague')).toBeTruthy();
    expect(within(moments).getByText('Core values:').parentElement!.textContent).toBe('Core values: Love, Care');
    expect(within(moments).getByText('Nominated by Siti')).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/points?\b|%/i);
    expect(screen.queryByRole('note')).toBeNull(); // no view-only band on their own page
  });

  it('keeps the full gap under the top value, whether or not they have other values', async () => {
    api.strengths = { ...STRENGTHS, values: [LOVE] };
    const alone = page('t-1');
    expect((await screen.findByRole('region', { name: 'Shown most' })).style.marginBottom).toBe('24px');
    alone.unmount();
    // With other values listed under it: the same gap.
    api.strengths = STRENGTHS;
    page('t-1');
    expect((await screen.findByRole('region', { name: 'Shown most' })).style.marginBottom).toBe('24px');
  });

  // Every school value with its count (§6.28a; BR-PTS-372 to 376): the server sends every current value, “Not yet” ones too,
  // in the order to show them, with removed ones it has counted last; the page shows them as sent.
  const INTEGRITY = value('cv-int', 'Integrity', 3, { icon: 'scales', place: 1 });
  const JOY = value('cv-joy', 'Joy', 1, { level: null, next: { level: 'Starter', more: 2 }, icon: 'smile', place: 3 });
  const TEAMWORK = value('cv-team', 'Teamwork', 0, { level: null, next: { level: 'Starter', more: 3 }, icon: 'people', place: 2 });

  it('lists every other value under “Other values” — “3 times”, “1 time”, “Not yet” — as the server orders them, never repeating the Known for value, and reads “Recognised 3 times” or “Not yet recognised” to a screen reader (AC-PTS-426, 428)', async () => {
    api.strengths = { ...STRENGTHS, top: LOVE, values: [LOVE, INTEGRITY, JOY, TEAMWORK, OLD] };
    page('t-1');
    const top = await screen.findByRole('region', { name: 'Shown most' });
    expect(screen.getByRole('heading', { name: 'Other values' })).toBeTruthy();
    const list = valuesList('Integrity');
    const rows = within(list).getAllByRole('listitem');
    // Love is the Known for card's, not listed again.
    expect(within(list).queryByText('Love')).toBeNull();
    expect(rows.map(spoken)).toEqual([
      'IntegrityRecognised 3 times', 'JoyRecognised 1 time', 'TeamworkNot yet recognised', 'GritNo longer a core valueRecognised 6 times',
    ]);
    // What shows on screen at the right: the count, or “Not yet” — never “0 times”.
    expect(within(rows[0]).getByText('3 times')).toBeTruthy();
    expect(within(rows[1]).getByText('1 time')).toBeTruthy();
    expect(within(rows[2]).getByText('Not yet')).toBeTruthy();
    expect(within(rows[3]).getByText('6 times')).toBeTruthy();
    expect(list.textContent).not.toMatch(/0 times|Starter|Role Model|Champion|more to/);
    // The Known for card comes first, then the list, then Moments; the rows don't open anything.
    const moments = screen.getByRole('region', { name: 'Moments' });
    expect(top.compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(list.compareDocumentPosition(moments) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(within(list).queryAllByRole('button')).toEqual([]);
    expect(within(list).queryAllByRole('link')).toEqual([]);
  });

  it('with no Known for value yet shows no top card and no heading — every value first, “Not yet” ones too, then the moments — and a new joiner sees every value “Not yet”, not “Nothing here yet.” (AC-PTS-427)', async () => {
    const LOVE_2 = value('cv-love', 'Love', 2, { level: null, next: { level: 'Starter', more: 1 }, icon: 'hand-heart', place: 0 });
    api.strengths = { ...STRENGTHS, top: null, values: [LOVE_2, JOY, TEAMWORK] };
    const some = page('t-1');
    const list = await waitFor(() => valuesList('Love'));
    expect(screen.queryByRole('region', { name: 'Shown most' })).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Other values' })).toBeNull();
    expect(within(list).getAllByRole('listitem').map(spoken)).toEqual(['LoveRecognised 2 times', 'JoyRecognised 1 time', 'TeamworkNot yet recognised']);
    expect(list.compareDocumentPosition(await screen.findByRole('region', { name: 'Moments' })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.queryByText('Nothing here yet.')).toBeNull();
    some.unmount();
    // A new joiner: nothing recognised yet, every value “Not yet”, in place of the old empty card.
    const zero = (v: typeof LOVE) => ({ ...v, count: 0, level: null, next: { level: 'Starter', more: 3 } });
    api.strengths = { ...STRENGTHS, top: null, values: [zero(LOVE), zero(CARE), TEAMWORK] };
    api.moments = [];
    page('t-1');
    const all = await waitFor(() => valuesList('Love'));
    expect(within(all).getAllByRole('listitem').map(spoken)).toEqual(['LoveNot yet recognised', 'CareNot yet recognised', 'TeamworkNot yet recognised']);
    expect(screen.queryByText('Nothing here yet.')).toBeNull();
    expect(screen.queryByText('When you’re recognised for a core value, it shows here.')).toBeNull();
  });

  it('draws the moments as a timeline: the day (no time), the rule, its values with their icons and who nominated — “Your nomination” for their own', async () => {
    api.moments = [
      { ...MOMENT, id: 'g-2', date: '2026-03-04', at: '2026-03-04T09:05:00.000Z', rule: 'Tidied the playroom', suggestedByName: null, selfRequested: true },
      MOMENT,
    ];
    // Today is pinned in 2026, the moments' own year, so the day shows without a year whatever the real date (a date in
    // another year adds it — momentDay). Only Date is faked: the page's reads and findBy still run on real timers.
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-30T04:00:00.000Z'));
    try {
      page('t-1');
      const moments = await screen.findByRole('region', { name: 'Moments' });
      const items = await within(moments).findAllByRole('listitem');
      // Only the day, no time (user, 2026-12-30): it shows once for two moments of the same day, still read out on the second.
      const times = items.map(li => li.querySelector('time')!);
      expect(times.map(t => t.getAttribute('dateTime'))).toEqual(['2026-03-04', '2026-03-04']);
      expect(times.map(t => t.textContent)).toEqual(['4\u00a0Mar', '4\u00a0Mar']);
      expect(moments.textContent).not.toMatch(/\d:\d\d|AM|PM/);
      expect(within(items[0]).getByText('Your nomination')).toBeTruthy();
      expect(within(items[1]).getByText('Nominated by Siti')).toBeTruthy();
      expect(iconsIn(items[1])).toEqual(['hand-holding-heart', 'hands-holding-child']);
    } finally {
      vi.useRealTimers();
    }
  });

  it('marks a moment with files by a paperclip after the rule’s name — no count, no › chevron — and a row that doesn’t open tells a screen reader it has attachments (user, 2026-12-30)', async () => {
    api.moments = [
      { ...MOMENT, id: 'g-open', rule: 'Opens with files', fileCount: 2, canOpen: true },
      { ...MOMENT, id: 'g-plain', rule: 'Plain with a file', fileCount: 1, canOpen: false },
      { ...MOMENT, id: 'g-none', rule: 'No files', fileCount: 0, canOpen: true },
    ];
    page('t-1');
    const moments = await screen.findByRole('region', { name: 'Moments' });
    const [open, plain, none] = await within(moments).findAllByRole('listitem');
    expect(iconsIn(open)).toContain('paperclip');
    expect(iconsIn(plain)).toContain('paperclip');
    expect(iconsIn(none)).not.toContain('paperclip');
    for (const row of [open, plain, none]) {
      expect(iconsIn(row).some(i => i?.startsWith('chevron') || i?.startsWith('angle'))).toBe(false);
      expect(row.textContent).not.toMatch(/›/);
    }
    // No count beside the paperclip.
    expect(within(open).getByText('Opens with files').textContent).toBe('Opens with files');
    expect(plain.textContent).not.toMatch(/\b1\b/);
    // The open button's name says the files; the plain row says “has attachments” to a screen reader only.
    expect(within(open).getByRole('button').getAttribute('aria-label')).toMatch(/2 files/);
    expect(within(plain).getByText(', has attachments')).toBeTruthy();
    expect(within(open).queryByText(', has attachments')).toBeNull();
    expect(within(plain).queryByRole('button')).toBeNull();
  });

  it('shows the latest 10 moments, and “See all” only once there are more than 10 — “See all 11” with the 11th left for the Moments page', async () => {
    /** n moments, newest first: “Moment 1” is the latest. */
    const latest = (n: number) => Array.from({ length: n }, (_, i) => ({ ...MOMENT, id: `g-${i + 1}`, rule: `Moment ${i + 1}` }));
    api.moments = latest(10);
    const ten = page('t-1');
    let moments = await screen.findByRole('region', { name: 'Moments' });
    expect(await within(moments).findByText('Moment 10')).toBeTruthy();
    expect(screen.queryByRole('link', { name: /^See all/ })).toBeNull();
    ten.unmount();

    api.moments = latest(11);
    page('t-1');
    moments = await screen.findByRole('region', { name: 'Moments' });
    await within(moments).findByText('Moment 1');
    for (let i = 1; i <= 10; i++) expect(within(moments).getByText(`Moment ${i}`)).toBeTruthy();
    expect(within(moments).queryByText('Moment 11')).toBeNull();
    const all = within(moments).getByRole('link', { name: 'See all 11 moments' });
    expect(all.textContent).toBe('See all 11');
  });

  it('says “Self-nominated” on someone’s own nomination to anyone else looking', async () => {
    signedInAs('t-boss');
    api.moments = [{ ...MOMENT, suggestedByName: null, selfRequested: true }];
    page('t-1');
    const moments = await screen.findByRole('region', { name: 'Moments' });
    expect(await within(moments).findByText('Self-nominated')).toBeTruthy();
    expect(moments.textContent).not.toMatch(/Your nomination/);
  });

  it('says “Nothing here yet.” and “Your school hasn’t added its core values.” when the school has no core values (AC-PTS-427)', async () => {
    api.strengths = { ...STRENGTHS, top: null, values: [], coreValuesSetUp: false };
    page('t-1');
    expect(await screen.findByText('Your school hasn’t added its core values.')).toBeTruthy();
  });

  it('to someone else looking says whose strengths these are — from points given, not an appraisal', async () => {
    signedInAs('t-boss');
    page('t-1');
    const band = await screen.findByRole('note');
    // Before the reply names them it says “their”; the strengths reply carries the name.
    await waitFor(() => expect(band.textContent).toContain('Viewing Amelia’s values in action. From happiness points given. Not an appraisal.'));
  });

  it('says it couldn’t load their strengths, with a way to try again', async () => {
    api.fails = true;
    page('t-1');
    expect(await screen.findByRole('button', { name: /retry|try again/i })).toBeTruthy();
    expect(screen.getByRole('alert').textContent).toContain('Couldn’t load your values in action.');
  });
});

describe('My strengths — the Home row', () => {
  it('reads “Known for Love” and opens My strengths — the count is only for screen readers', () => {
    wrap(<StrengthsRow teacherId="t-1" top={LOVE as Strength} />);
    const link = screen.getByRole('link', { name: 'Known for Love: recognised 12 times, my values in action' });
    expect(link.getAttribute('href')).toBe('/teachers/t-1/my-strengths');
    expect(link.textContent).toBe('Known for Love');
  });
});

describe('My strengths — the staff record’s Strengths section (BR-PTS-195)', () => {
  it('lists each value with its count — removed ones say so, no level column — and the moments, view-only, with no bar or “more to”', async () => {
    wrap(<StaffStrengthsSection teacherId="t-1" />);
    expect(screen.getByRole('note').textContent).toContain('From happiness points given. Not an appraisal.');
    const section = await screen.findByRole('region', { name: 'Strengths' });
    await waitFor(() => expect(within(section).getAllByRole('row')).toHaveLength(4));
    const rows = within(section).getAllByRole('row').slice(1).map(r => within(r).getAllByRole('cell').map(c => c.textContent));
    expect(rows).toEqual([
      ['Love', '12 times'], ['Care', '4 times'], ['GritNo longer a core value', '6 times'],
    ]);
    expect(section.textContent).not.toMatch(/more to|Level|Starter|Role Model|Champion/);
    const moments = await screen.findByRole('region', { name: 'Moments' });
    expect(within(moments).getByText('Helped a colleague')).toBeTruthy();
    expect(within(moments).getByText('Love, Care')).toBeTruthy();
    expect(within(moments).getByText('Siti')).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
    // The staff record names values only — no icon at all, not even the heart (AC-PTS-309).
    expect(iconsIn(section)).toEqual([]);
    expect(iconsIn(moments)).toEqual([]);
  });

  it('fills the Nominated by cell with the nominator, “Self-nominated”, “A colleague” when the name has gone, or “—” for points HR gave directly (ADR 0080)', async () => {
    api.moments = [
      { ...MOMENT, id: 'g-named' },
      { ...MOMENT, id: 'g-self', selfRequested: true, suggestedByName: null },
      { ...MOMENT, id: 'g-gone', suggestedByName: null },
      { ...MOMENT, id: 'g-hr', suggestedByName: null, nominated: false },
    ];
    wrap(<StaffStrengthsSection teacherId="t-1" />);
    const moments = await screen.findByRole('region', { name: 'Moments' });
    await waitFor(() => expect(within(moments).getAllByRole('row')).toHaveLength(5));
    const header = within(moments).getAllByRole('columnheader').map(h => h.textContent);
    const col = header.indexOf('Nominated by');
    expect(col).toBeGreaterThanOrEqual(0);
    expect(within(moments).getAllByRole('row').slice(1).map(r => within(r).getAllByRole('cell')[col].textContent))
      .toEqual(['Siti', 'Self-nominated', 'A colleague', '—']);
  });

  it('says “Your school hasn’t added its core values.” when the school has none, as the person’s own page does — and shows no Moments with none', async () => {
    api.strengths = { ...STRENGTHS, top: null, values: [], coreValuesSetUp: false }; api.moments = [];
    wrap(<StaffStrengthsSection teacherId="t-1" />);
    expect(await screen.findByText('Your school hasn’t added its core values.')).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Moments' })).toBeNull());
  });

  it('shows a viewer what the person sees when the school has no core values but removed ones were recognised — “Your school hasn’t added its core values.”, not a table of removed values (BR-PTS-375, 377)', async () => {
    api.strengths = { ...STRENGTHS, top: null, values: [OLD], coreValuesSetUp: false };
    wrap(<StaffStrengthsSection teacherId="t-1" />);
    expect(await screen.findByText('Your school hasn’t added its core values.')).toBeTruthy();
    const section = screen.getByRole('region', { name: 'Strengths' });
    expect(within(section).queryAllByRole('row'), 'no table of values').toHaveLength(0);
    expect(section.textContent).not.toContain('Grit');
  });
});

// Chinese names (ADR 0070; points-rewards.md BR-PTS-282, changed 2026-12-30): the staff app is English only until it has a
// language switch (FB-149) — a value saved with a Chinese name still shows only its English, on staff and HR screens alike.
describe('My strengths — a value’s Chinese name is not shown: English only (BR-PTS-282; AC-PTS-322)', () => {
  const LOVE_ZH = { ...LOVE, nameZh: '爱心' };
  const CARE_ZH = { ...CARE, nameZh: '关怀' };
  const zhIn = (el: Element) => [...el.querySelectorAll('[lang="zh"]')].map(z => z.textContent);

  it('shows only the English name on the Known for card and in the values list, even for a value saved with a Chinese name', async () => {
    api.strengths = { ...STRENGTHS, top: LOVE_ZH, values: [LOVE_ZH, CARE] };
    page('t-1');
    const top = await screen.findByRole('region', { name: 'Shown most' });
    expect([top.textContent, zhIn(top)]).toEqual(['LoveRecognised 12 times', []]);
    cleanup();
    api.strengths = { ...STRENGTHS, top: null, values: [CARE_ZH, { ...OLD, nameZh: ' ' }] };
    page('t-1');
    const list = await waitFor(() => valuesList('Care'));
    expect(within(list).getByText('Grit')).toBeTruthy();
    expect(zhIn(list)).toEqual([]);
    expect(document.body.textContent).not.toMatch(/爱心|关怀/);
  });

  it('shows only the English name in the moments timeline and on the Home “Known for” chip', async () => {
    api.moments = [{ ...MOMENT, values: [{ name: 'Love', icon: 'hand-heart', nameZh: '爱心' }, { name: 'Care', icon: 'child', nameZh: null }] }];
    page('t-1');
    const moments = await screen.findByRole('region', { name: 'Moments' });
    const [item] = await within(moments).findAllByRole('listitem');
    expect(item.textContent).toContain('Love, Care');
    expect(item.textContent).not.toContain('爱心');
    expect(zhIn(item)).toEqual([]);
    cleanup();
    wrap(<StrengthsRow teacherId="t-1" top={LOVE_ZH as Strength} />);
    const link = screen.getByRole('link');
    expect([link.textContent, zhIn(link)]).toEqual(['Known for Love', []]);
  });

  it('keeps the staff record’s Strengths section, an HR screen, in English only', async () => {
    api.strengths = { ...STRENGTHS, values: [LOVE_ZH, CARE_ZH] };
    api.moments = [{ ...MOMENT, values: [{ name: 'Love', icon: 'hand-heart', nameZh: '爱心' }] }];
    wrap(<StaffStrengthsSection teacherId="t-1" />);
    const section = await screen.findByRole('region', { name: 'Strengths' });
    await waitFor(() => expect(within(section).getAllByRole('row')).toHaveLength(3));
    const moments = await screen.findByRole('region', { name: 'Moments' });
    await within(moments).findByText('Love');
    expect([zhIn(section), zhIn(moments)]).toEqual([[], []]);
    expect(document.body.textContent).not.toMatch(/爱心|关怀/);
  });
});
