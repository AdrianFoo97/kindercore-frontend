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
const { strengthLine, timesLabel } = await import('../../api/strengths.js');

const value = (id: string, name: string, count: number, over: Record<string, unknown> = {}) => ({
  id, name, icon: 'heart', count, level: 'Starter', next: { level: 'Role Model', more: 3 }, removed: false, ...over,
});
const LOVE = value('cv-love', 'Love', 12, { level: 'Role Model', next: { level: 'Champion', more: 8 }, icon: 'hand-heart' });
const CARE = value('cv-care', 'Care', 4, { icon: 'child' });
const OLD = value('cv-old', 'Grit', 6, { removed: true });
const LEVELS = [{ name: 'Starter', from: 3 }, { name: 'Role Model', from: 8 }, { name: 'Champion', from: 15 }];
const STRENGTHS = { name: 'Amelia', coreValuesSetUp: true, top: LOVE, values: [LOVE, CARE, OLD], levels: LEVELS };
const MOMENT = {
  id: 'g-1', date: '2026-03-04', at: '2026-03-04T07:45:00.000Z', rule: 'Helped a colleague',
  values: [{ name: 'Love', icon: 'hand-heart' }, { name: 'Care', icon: 'child' }], suggestedByName: 'Siti',
  // From an approved nomination (ADR 0080): only then does the row say who nominated it.
  nominated: true, fileCount: 0, onlyPdf: false, canOpen: false,
};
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
  it('says how many times, and only “No longer a core value” for a removed one — never a level such as Starter, Role Model or Champion', () => {
    expect([timesLabel(1), timesLabel(12), timesLabel(1200)]).toEqual(['1 time', '12 times', '1,200 times']);
    expect(strengthLine(CARE as never)).toBe('');
    expect(strengthLine(LOVE as never)).toBe('');
    expect(strengthLine(value('x', 'X', 30, { level: 'Champion', next: null }) as never)).toBe('');
    expect(strengthLine(OLD as never)).toBe('No longer a core value');
    expect(strengthLine(value('x', 'X', 1, { level: null, next: { level: 'Starter', more: 2 } }) as never)).toBe('');
    expect(strengthLine(value('x', 'X', 1, { level: null, next: { level: 'Starter', more: 2 }, removed: true }) as never)).toBe('No longer a core value');
  });
});

describe('My strengths — the person’s own page', () => {
  it('is titled “My values in action”, shows only the value shown most with “Recognised 12 times” — no level, no bar, no “more to”, no other values — then the moments — never points', async () => {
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
    // Only the top value — the others (Care 4, Grit 6) aren't listed under it (user, 2026-12-27: "i don't think the second
    // card is needed"), and there is no “Also shown” or “Shown” list.
    for (const other of ['Care', 'Grit', 'Recognised 4 times', 'Recognised 6 times', 'No longer a core value']) expect(screen.queryByText(other), other).toBeNull();
    expect(screen.queryByRole('region', { name: 'Also shown' })).toBeNull();
    expect(screen.queryByRole('region', { name: 'Shown' })).toBeNull();
    expect(screen.queryAllByRole('listitem').filter(li => !within(screen.getByRole('region', { name: 'Moments' })).queryAllByRole('listitem').includes(li))).toEqual([]);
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
    // With other values too: the same gap, as nothing is listed under it now.
    api.strengths = STRENGTHS;
    page('t-1');
    expect((await screen.findByRole('region', { name: 'Shown most' })).style.marginBottom).toBe('24px');
    expect(screen.queryByText('Care')).toBeNull();
  });

  it('with no top value yet lists every value they’ve been recognised for under “Shown”, each with its count and icon', async () => {
    api.strengths = { ...STRENGTHS, top: null, values: [CARE, OLD] };
    page('t-1');
    const list = await screen.findByRole('region', { name: 'Shown' });
    // The page isn't empty before a value is shown often enough to be known for: every value, its count and its icon
    // (the removed one the heart, AC-PTS-308).
    expect(within(list).getAllByRole('listitem').map(li => li.textContent)).toEqual([
      'CareRecognised 4 times', 'GritRecognised 6 times · No longer a core value',
    ]);
    expect(within(list).getAllByRole('listitem').map(iconsIn)).toEqual([['hands-holding-child'], ['heart']]);
    // “Shown” names the list for screen readers only — no visible heading (user, 2026-12-27).
    expect(within(list).queryByRole('heading')).toBeNull();
    expect(screen.queryByText('Shown')).toBeNull();
    expect(screen.queryByRole('region', { name: 'Shown most' })).toBeNull();
    expect(screen.queryByRole('region', { name: 'Also shown' })).toBeNull();
  });

  it('draws the moments as a timeline: the day (no time), the rule, its values with their icons and who nominated — “Your nomination” for their own', async () => {
    api.moments = [
      { ...MOMENT, id: 'g-2', date: '2026-03-04', at: '2026-03-04T09:05:00.000Z', rule: 'Tidied the playroom', suggestedByName: null, selfRequested: true },
      MOMENT,
    ];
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

  it('shows a value not yet at Starter with its name and “Recognised 2 times” — nothing more, no “more to Starter”', async () => {
    const JOY = value('cv-joy', 'Joy', 2, { level: null, next: { level: 'Starter', more: 1 } });
    api.strengths = { ...STRENGTHS, top: null, values: [JOY] };
    page('t-1');
    const list = await screen.findByRole('region', { name: 'Shown' });
    const [row] = within(list).getAllByRole('listitem');
    expect(row.textContent).toBe('JoyRecognised 2 times');
    // The count line carries no trailing “ · ” when the value has no line of its own.
    expect(within(row).getByText('Recognised 2 times').textContent).toBe('Recognised 2 times');
    expect(row.textContent).not.toMatch(/more to|Starter/);
  });

  it('says nothing is here yet — and why — before any recognition, or when the school has no core values', async () => {
    api.strengths = { ...STRENGTHS, top: null, values: [] };
    const first = page('t-1');
    expect(await screen.findByText('Nothing here yet.')).toBeTruthy();
    expect(screen.getByText('When you’re recognised for a core value, it shows here.')).toBeTruthy();
    first.unmount();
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

  it('says they’re not recognised yet, or that no core values are set up, and shows no Moments with none', async () => {
    api.strengths = { ...STRENGTHS, top: null, values: [] }; api.moments = [];
    const first = wrap(<StaffStrengthsSection teacherId="t-1" />);
    expect(await screen.findByText('Not recognised for a core value yet.')).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Moments' })).toBeNull());
    first.unmount();
    api.strengths = { ...STRENGTHS, top: null, values: [], coreValuesSetUp: false };
    wrap(<StaffStrengthsSection teacherId="t-1" />);
    expect(await screen.findByText('No core values set up yet.')).toBeTruthy();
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
    const list = await screen.findByRole('region', { name: 'Shown' });
    expect(within(list).getAllByRole('listitem').map(li => li.textContent)).toEqual([
      'CareRecognised 4 times', 'GritRecognised 6 times · No longer a core value',
    ]);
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
