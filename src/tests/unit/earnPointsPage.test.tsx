import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

// Rewards → How to earn points, as staff read it (points-rewards.md BR-PTS-281; AC-PTS-320, 239): the core values as cards
// ("Love · 1 activity"), in the school's order, with rules that carry no value under "Other activities" last. A card opens
// that value's activities as rows; a row opens what it takes (its description, no heading), then one line on who puts you
// forward and, only with a limit, one on how often a month (UI-CONVENTIONS §5, 2027-01-02). A search finds any activity.
// Only the server's answers are faked; the page renders for real. Nominating lives on the Nominate page
// (earnPointsRequests.test.tsx checks it is gone from here).

const api = vi.hoisted(() => ({ rules: [] as unknown[], settings: {} as Record<string, unknown> }));
vi.mock('../../api/points.js', async importOriginal => ({
  ...(await importOriginal<typeof import('../../api/points.js')>()),
  fetchEarningRules: async () => api.rules,
  fetchMyPointsRequests: async () => [],
  fetchTeacherPoints: async () => ({ balance: { current: 0, earnedThisMonth: 0, lifetimeEarned: 0 }, pointsLastSeenAt: null, name: 'Amelia' }),
}));
vi.mock('../../api/settings.js', async importOriginal => ({
  ...(await importOriginal<typeof import('../../api/settings.js')>()),
  fetchSettings: async () => api.settings,
}));
const { default: TeacherEarnPointsPage } = await import('../../pages/TeacherEarnPointsPage.js');

const LOVE = { id: 'cv-love', name: 'Love', icon: 'heart' };
const TEAM = { id: 'cv-team', name: 'Teamwork', icon: 'users' };
const rule = (id: string, label: string, amount: number, over: object = {}) =>
  ({ id, icon: 'star', label, description: null, amount, coreValues: [], active: true, staffCanRequest: false, staffCanRequestSelf: false, createdAt: '', updatedAt: '', ...over });
/** The rules in AC-PTS-320, plus one switched off. */
const AC_RULES = () => [
  rule('r-comfort', 'Comforted a child', 20, { coreValues: [LOVE], staffCanRequest: true, description: 'Stayed with an upset child until they settled.' }),
  rule('r-store', 'Tidied the store room', 10),
  rule('r-old', 'Old store task', 30, { active: false, coreValues: [LOVE] }),
];

let at = '';
function Where() { const l = useLocation(); at = l.pathname + l.search; return null; }
function open(path = '/teachers/t-1/rewards/earn') {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={[path]}>
        <Routes><Route path="/teachers/:id/rewards/earn" element={<><TeacherEarnPointsPage /><Where /></>} /></Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}
/** The value cards on the first screen, as read: name and count. */
const valueCards = async () => {
  await screen.findByRole('heading', { name: 'Core values' });
  return within(screen.getByRole('heading', { name: 'Core values' }).nextElementSibling as HTMLElement)
    .getAllByRole('button').map(b => b.textContent!.trim());
};
/** The activity rows showing, as read. */
const rows = () => screen.getAllByRole('button', { expanded: false }).concat(screen.queryAllByRole('button', { expanded: true }))
  .map(b => b.textContent!.replace(/\s+/g, ' ').trim());
/** The part an activity row opens (the row's aria-controls). */
const openedPart = (row: HTMLElement) => {
  const part = document.getElementById(row.getAttribute('aria-controls')!);
  expect(part, 'the opened part of the row').not.toBeNull();
  return part!;
};
/** What a part reads, piece by piece in order: each bit of text on its own (icons carry none). */
const reads = (part: HTMLElement) => {
  const walker = document.createTreeWalker(part, NodeFilter.SHOW_TEXT);
  const out: string[] = [];
  for (let n = walker.nextNode(); n; n = walker.nextNode()) { const t = n.textContent!.trim(); if (t) out.push(t); }
  return out;
};

beforeEach(() => {
  localStorage.setItem('user', JSON.stringify({ id: 'u-1', email: 'x@kindertech.test', name: 'X', role: 'USER', teacherId: 't-1' }));
  api.settings = {};
  api.rules = AC_RULES();
});

describe('Rewards → How to earn points (AC-PTS-320)', () => {
  it('shows a card per core value with its count — “Love · 1 activity” — and “Other activities” after the values; a switched-off rule never counts', async () => {
    open();
    expect(await valueCards()).toEqual(['Love1 activity', 'Other activities1 activity']);
    expect(screen.queryByText('Old store task')).toBeNull();
  });

  it('opens a value as its own page — its name, its count and its activities — and keeps it in the address', async () => {
    open();
    await valueCards();
    fireEvent.click(screen.getByRole('button', { name: /^Love/ }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Love' })).toBeInTheDocument();
    expect(screen.getByText('1 activity')).toBeInTheDocument();
    expect(rows()).toEqual(['Comforted a child+20 pts']);
    expect(at).toBe('/teachers/t-1/rewards/earn?value=Love');
  });

  it('opens a row to show its description first, with no heading over it, then “Nominated by a colleague”, and closes it again', async () => {
    open('/teachers/t-1/rewards/earn?value=Love');
    const row = await screen.findByRole('button', { name: /Comforted a child/ });
    expect(row).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(row);
    expect(row).toHaveAttribute('aria-expanded', 'true');
    expect(reads(openedPart(row))).toEqual(['Stayed with an upset child until they settled.', 'Nominated by a colleague']);
    expect(screen.queryByText('What it takes')).toBeNull();
    fireEvent.click(row);
    expect(row).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText('Stayed with an upset child until they settled.')).toBeNull();
  });

  it('says “Given by your manager” for a rule nobody may nominate, straight under the title when it has no description', async () => {
    open('/teachers/t-1/rewards/earn?value=Other%20activities');
    const row = await screen.findByRole('button', { name: /Tidied the store room/ });
    fireEvent.click(row);
    expect(reads(openedPart(row))).toEqual(['Given by your manager']);
    expect(screen.queryByText(/nominate/i)).toBeNull();
  });

  it('says “Nominated by you” for a rule only the person may put forward', async () => {
    api.rules = [rule('r-self', 'Ran a workshop', 40, { coreValues: [TEAM], staffCanRequestSelf: true, description: 'Led a workshop for parents.' })];
    open('/teachers/t-1/rewards/earn?value=Teamwork');
    const row = await screen.findByRole('button', { name: /Ran a workshop/ });
    fireEvent.click(row);
    expect(reads(openedPart(row))).toEqual(['Led a workshop for parents.', 'Nominated by you']);
  });

  it('says “Nominated by you or a colleague” in one line, never two, for a rule both the person and colleagues may put forward', async () => {
    api.rules = [rule('r-both', 'Shared a lesson idea', 15, { coreValues: [TEAM], staffCanRequest: true, staffCanRequestSelf: true })];
    open('/teachers/t-1/rewards/earn?value=Teamwork');
    const row = await screen.findByRole('button', { name: /Shared a lesson idea/ });
    fireEvent.click(row);
    expect(reads(openedPart(row))).toEqual(['Nominated by you or a colleague']);
  });

  it('leaves an opened row white, with no tint, so it doesn’t read as a card inside the card', async () => {
    open('/teachers/t-1/rewards/earn?value=Love');
    const row = await screen.findByRole('button', { name: /Comforted a child/ });
    fireEvent.click(row);
    for (const part of [row.closest('li') as HTMLElement, openedPart(row)]) {
      expect(['', 'transparent', 'rgb(255, 255, 255)', 'white']).toContain(part.style.background);
    }
  });

  it('finds activities by name or description — “store” finds only the active store-room rule — and says when nothing matches', async () => {
    open();
    await valueCards();
    const box = screen.getByRole('searchbox', { name: 'Search activities' });
    fireEvent.change(box, { target: { value: 'store' } });
    expect(rows()).toEqual(['Tidied the store room+10 pts']);
    expect(screen.queryByRole('heading', { name: 'Core values' })).toBeNull();
    fireEvent.change(box, { target: { value: 'upset child' } });
    expect(rows()).toEqual(['Comforted a childCore values: Love+20 pts']);
    fireEvent.change(box, { target: { value: 'unicorn' } });
    expect(screen.getByText('No activities match “unicorn”.')).toBeInTheDocument();
    fireEvent.keyDown(box, { key: 'Escape' });
    expect(await valueCards()).toEqual(['Love1 activity', 'Other activities1 activity']);
  });

  it('orders the values as Settings lists them, then any others in the order they first appear, and leaves out a value with no active rule', async () => {
    api.settings = { company_core_values: [{ id: 'cv-team', name: 'Teamwork', icon: 'users' }, { id: 'cv-x', name: 'Unused', icon: 'gem' }, { id: 'cv-love', name: 'Love', icon: 'heart' }] };
    api.rules = [
      rule('a', 'Helped at assembly', 10, { coreValues: [{ id: 'cv-joy', name: 'Joy', icon: 'star' }] }),
      rule('b', 'Comforted a child', 20, { coreValues: [LOVE] }),
      rule('c', 'Covered a class', 30, { coreValues: [TEAM, LOVE] }),
    ];
    open();
    expect(await valueCards()).toEqual(['Teamwork1 activity', 'Love2 activities', 'Joy1 activity']);
  });

  it('lists a value’s activities with the most points first, then A to Z (AC-PTS-239)', async () => {
    api.rules = [rule('a', 'Teamwork', 50, { coreValues: [LOVE] }), rule('b', 'Mission', 1500, { coreValues: [LOVE] }), rule('c', 'Attendance', 50, { coreValues: [LOVE] })];
    open('/teachers/t-1/rewards/earn?value=Love');
    await screen.findByRole('heading', { level: 1, name: 'Love' });
    expect(rows()).toEqual(['Mission+1,500 pts', 'Attendance+50 pts', 'Teamwork+50 pts']);
  });

  it('shows a value in English only on its card and its page, even one saved with a Chinese name — the staff app has no language switch yet (AC-PTS-322)', async () => {
    api.rules = [
      rule('r-comfort', 'Comforted a child', 20, { coreValues: [{ ...LOVE, nameZh: '爱心' }] }),
      rule('r-team', 'Helped a colleague', 10, { coreValues: [{ ...TEAM, nameZh: '  ' }] }),
    ];
    open();
    expect(await valueCards()).toEqual(['Love1 activity', 'Teamwork1 activity']);
    const zh = () => [...document.querySelectorAll('[lang="zh"]')].map(z => z.textContent);
    expect(zh()).toEqual([]);
    fireEvent.click(screen.getByRole('button', { name: /^Love/ }));
    const title = await screen.findByRole('heading', { level: 1, name: 'Love' });
    expect(title.nextElementSibling?.getAttribute('lang')).toBeNull();
    expect(zh()).toEqual([]);
    expect(document.body.textContent).not.toContain('爱心');
  });

  it('draws the value page’s title tile white with the cards’ hairline, the icon in the value’s colour — and the value cards’ tiles keep their soft tint', async () => {
    api.rules = [rule('r-comfort', 'Comforted a child', 20, { coreValues: [LOVE] })];
    open();
    await valueCards();
    const card = screen.getByRole('button', { name: /^Love/ });
    const cardTile = card.querySelector('span[aria-hidden]') as HTMLElement;
    expect(cardTile.style.background).not.toBe('rgb(255, 255, 255)');
    expect(cardTile.style.border).toBe('');
    const tint = cardTile.style.color;
    fireEvent.click(card);
    const title = await screen.findByRole('heading', { level: 1, name: 'Love' });
    const tile = title.parentElement!.previousElementSibling as HTMLElement;
    expect(tile.getAttribute('aria-hidden')).toBe('true');
    expect([tile.style.background, tile.style.border, tile.style.color]).toEqual(['rgb(255, 255, 255)', '1px solid rgb(240, 235, 253)', tint]); // the cards' hairline, STAFF.hairline since the v4 look
  });

  it('says “No ways to earn points yet.” when there is no active rule', async () => {
    api.rules = [rule('r-old', 'Old store task', 30, { active: false })];
    open();
    expect(await screen.findByText('No ways to earn happiness points yet.')).toBeInTheDocument();
    expect(screen.queryByRole('searchbox')).toBeNull();
  });
});

describe('Rewards → How to earn points — an activity’s monthly limit (§6.29; BR-PTS-368 to 370; AC-PTS-419 to 421)', () => {
  /** Opens the row for `label` and gives what its opened part reads, piece by piece in order, and the part itself. */
  const openRow = async (label: string) => {
    const row = await screen.findByRole('button', { name: new RegExp(label) });
    fireEvent.click(row);
    const detail = openedPart(row);
    return { items: reads(detail), detail };
  };

  it('shows the description first, then “Nominated by a colleague”, then, last, “Earn it up to 4 times a month” (AC-PTS-419)', async () => {
    api.rules = [rule('r-help', 'Help a colleague', 15, { coreValues: [TEAM], staffCanRequest: true, receiveLimit: 4, description: 'Covered a class at short notice.' })];
    open('/teachers/t-1/rewards/earn?value=Teamwork');
    const { items } = await openRow('Help a colleague');
    expect(items).toEqual(['Covered a class at short notice.', 'Nominated by a colleague', 'Earn it up to 4 times a month']);
  });

  it('says “Earn it once a month” at 1, and the number in digits from 2 to 31 (AC-PTS-419)', async () => {
    api.rules = [1, 2, 31].map(n => rule(`r-${n}`, `Activity ${n}`, 10, { coreValues: [TEAM], staffCanRequestSelf: true, receiveLimit: n }));
    open('/teachers/t-1/rewards/earn?value=Teamwork');
    const said: string[] = [];
    for (const n of [1, 2, 31]) {
      const { items } = await openRow(`^Activity ${n}\\b`);
      said.push(items[items.length - 1]);
    }
    expect(said).toEqual(['Earn it once a month', 'Earn it up to 2 times a month', 'Earn it up to 31 times a month']);
  });

  it('shows it on an activity “Given by your manager” too, and on the same activity found by searching (AC-PTS-419)', async () => {
    api.rules = [rule('r-store', 'Tidied the store room', 10, { receiveLimit: 2, description: 'Sorted the art supplies.' })];
    const expected = ['Sorted the art supplies.', 'Given by your manager', 'Earn it up to 2 times a month'];
    const first = open('/teachers/t-1/rewards/earn?value=Other%20activities');
    expect((await openRow('Tidied the store room')).items).toEqual(expected);
    first.unmount();
    open();
    await valueCards();
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search activities' }), { target: { value: 'store' } });
    expect((await openRow('Tidied the store room')).items).toEqual(expected);
  });

  it('shows no limit line at all for an activity with No limit — nothing like “No limit” or “Unlimited” (AC-PTS-420)', async () => {
    api.rules = [
      rule('r-null', 'No limit set', 10, { coreValues: [TEAM], staffCanRequest: true, receiveLimit: null, description: 'Anything.' }),
      rule('r-absent', 'Older server', 10, { coreValues: [TEAM], staffCanRequest: true }),
    ];
    open('/teachers/t-1/rewards/earn?value=Teamwork');
    const expected: Record<string, string[]> = { 'No limit set': ['Anything.', 'Nominated by a colleague'], 'Older server': ['Nominated by a colleague'] };
    for (const label of ['No limit set', 'Older server']) {
      const { items, detail } = await openRow(label);
      expect(items, label).toEqual(expected[label]);
      expect(detail.textContent, label).not.toMatch(/a month|limit|unlimited/i);
    }
  });

  it('says nothing else about limits — no count, “reached”, request or self-nomination limit or evidence — even if the server sent them (AC-PTS-421)', async () => {
    api.rules = [rule('r-help', 'Help a colleague', 15, {
      coreValues: [TEAM], staffCanRequest: true, staffCanRequestSelf: true, receiveLimit: 4, requestLimit: 10, selfRequestLimit: 2, evidenceRequired: true,
    })];
    open('/teachers/t-1/rewards/earn?value=Teamwork');
    const { items, detail } = await openRow('Help a colleague');
    expect(items).toEqual(['Nominated by you or a colleague', 'Earn it up to 4 times a month']);
    expect(detail.textContent).not.toMatch(/10|evidence|reached|used|of 4|left/i);
  });
});
