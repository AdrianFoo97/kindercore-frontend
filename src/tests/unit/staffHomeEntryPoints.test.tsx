import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within, cleanup } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

// Staff app → Home: the quick actions and the identity card (user's mock-up, 2026-12-24; UI-CONVENTIONS §5 "Staff tab bar").
// The tiles hold nothing that is also a tab — no Timetable tile, no Leaderboard (it is "Ranking") — and sit in white cards
// of four columns, with no lines between tiles, under two headings, one card each with its tiles in rows: Around school
// (Incident log, Facilities, Request item, Nominate; then Guide ideas) and Pay & growth (My career, My pay, My benefits,
// My rewards; then My appraisal, My training — user, 2026-12-30). "My guide ideas" is the last Around school tile ("Guide ideas", user,
// 2026-12-30 — a heading link before), shown only with the Operation module. Rewards is a tile for every staff member — no gate, no count
// (points-rewards.md BR-PTS-28, 47, 51; AC-PTS-15). "Nominate" (BR-PTS-227) shows unless the rules have loaded with none
// that can be requested. Home places each group on its own, so each `QuickActions` draws one group; most tests draw the
// two one after the other, as Home does. The identity card is not a link. The tiles and the card render for real; only
// the training, "what may I open" and earning-rules requests are faked (no server here).

// A first Home render can pass vitest's 5 s default when the machine is busy (TESTING.md).
vi.setConfig({ testTimeout: 20_000 });

/** The training they've been asked to give (what the count on “My training” comes from), and how often it was asked for. */
const training = vi.hoisted(() => ({ asTrainer: [] as { status: string }[], asTrainee: [], asked: 0 }));
vi.mock('../../api/sop-observations.js', async importOriginal => ({
  ...(await importOriginal<typeof import('../../api/sop-observations.js')>()),
  fetchMyTraining: async () => { training.asked += 1; return { asTrainer: training.asTrainer, asTrainee: training.asTrainee }; },
}));
/** What the server says they may open. */
type Permissions = { isAdmin: boolean; modules: string[]; views: string[] };
const me = vi.hoisted(() => ({ permissions: (async () => ({ isAdmin: false, modules: [], views: [] })) as () => Promise<Permissions> }));
vi.mock('../../api/me.js', () => ({ fetchMyPermissions: () => me.permissions() }));
/** The earning rules (whether any can be requested decides the Nominate tile): a test sets the answer, or one that
 *  never comes, or a failure. */
type Rule = { id: string; active: boolean; staffCanRequest: boolean; staffCanRequestSelf?: boolean };
const rules = vi.hoisted(() => ({ answer: (async () => []) as () => Promise<Rule[]> }));
vi.mock('../../api/points.js', async importOriginal => ({
  ...(await importOriginal<typeof import('../../api/points.js')>()),
  fetchEarningRules: () => rules.answer(),
}));
/** The school's settings: none of vision, missions or values here, so no "Our culture" tile (ourCulturePage.test covers it). */
vi.mock('../../api/settings.js', async importOriginal => ({
  ...(await importOriginal<typeof import('../../api/settings.js')>()),
  fetchSettings: async () => ({}),
}));
const { QuickActions } = await import('../../pages/teacherHome/QuickActions.js');
const { default: IdentityHero } = await import('../../pages/teacherHome/IdentityHero.js');

/** Both groups of tiles, as Home places them: Around school, then Pay & growth. */
const HomeTiles = () => <><QuickActions teacherId="t-1" group="operations" /><QuickActions teacherId="t-1" group="hr" /></>;

/** Where the app is now — shown on a stand-in page so a test can see where a tap went. */
function Here() {
  const { pathname, search } = useLocation();
  return <p>Now at {pathname}{search}</p>;
}
let client: QueryClient;
const showAt = (ui: React.ReactNode) => render(
  <QueryClientProvider client={client = new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter initialEntries={['/teachers/t-1/home']}>
      <Routes>
        <Route path="/teachers/t-1/home" element={ui} />
        <Route path="*" element={<Here />} />
      </Routes>
    </MemoryRouter>
  </QueryClientProvider>,
);

/** They hold these modules (an admin holds them all). */
const may = (modules: string[], isAdmin = false) => { me.permissions = async () => ({ isAdmin, modules, views: [] }); };
const LOVE_CHILDREN: Rule = { id: 'rule-love', active: true, staffCanRequest: true };
/** These are the school's earning rules. */
const rulesAre = (list: Rule[]) => { rules.answer = async () => list; };
beforeEach(() => { training.asTrainer = []; training.asked = 0; may(['OPERATION']); rulesAre([LOVE_CHILDREN]); });

/** The tiles' names, as a screen reader hears them (the short label when it needs no more words). */
const tileNames = () => screen.getAllByRole('button').map(b => b.getAttribute('aria-label') ?? b.textContent);
const AROUND = ['Incident log', 'Facilities', 'Request an item', 'Nominate someone for happiness points'];
const PAY = ['My career', 'My pay', 'My benefits and perks', 'My rewards', 'My appraisal', 'My training'];
const HEADINGS = ['Around school', 'Pay & growth'];
/** Every tile on Home but Guide ideas (Nominate shows while a rule allows it — the default here). */
const EIGHT = [...AROUND, ...PAY];
/** Every tile for someone with the Operation module (the default here): Guide ideas last in Around school. */
const ALL = [...AROUND, 'My guide ideas', ...PAY];
/** Each card in a group: the visible words of its tiles. */
const cardsOf = (name: string) => {
  const cards = [...new Set(within(screen.getByRole('region', { name })).getAllByRole('button').map(b => b.parentElement as HTMLElement))];
  return cards.map(c => [...c.children].map(t => t.textContent));
};
/** The “Guide ideas” tile (Operation module only). */
const guideIdeas = () => screen.queryByRole('button', { name: 'My guide ideas' });
/** The answer about what they may open is in (or has failed). */
const answered = (status: 'success' | 'error') => waitFor(() => expect(client.getQueryCache().findAll({ queryKey: ['my-permissions'] }).map(q => q.state.status)).toEqual([status]));

describe('Staff Home — quick actions', () => {
  it('has no Timetable tile, as Timetable is now a tab', () => {
    showAt(<HomeTiles />);
    expect(tileNames()).not.toContain('Timetable');
    expect(screen.queryByRole('button', { name: /timetable/i })).toBeNull();
  });

  it('puts the shortcuts under two headings, one card each with its tiles in rows: Around school (the school’s daily work, then Guide ideas), then Pay & growth — career, pay, benefits and rewards; then appraisal and training', async () => {
    showAt(<HomeTiles />);
    await screen.findByRole('button', { name: 'My guide ideas' });
    expect(screen.getAllByRole('heading', { level: 2 }).map(h => h.textContent)).toEqual(HEADINGS);
    const groups = screen.getAllByRole('region');
    expect(groups.map(g => [g.tagName, within(g).getByRole('heading').textContent])).toEqual([['SECTION', 'Around school'], ['SECTION', 'Pay & growth']]);
    expect(HEADINGS.map(cardsOf)).toEqual([
      [['Incident log', 'Facilities', 'Request item', 'Nominate'], ['Guide ideas']],
      [['My career', 'My pay', 'My benefits', 'My rewards'], ['My appraisal', 'My training']],
    ]);
    // A screen reader names each group by its heading, and hears the fuller name where the short label needs it.
    expect(HEADINGS.map(name => screen.getByRole('region', { name }))).toEqual(groups);
    expect(tileNames()).toEqual(ALL);
  });

  it('lays out every row of tiles in four columns — so My appraisal and My training sit under My career and My pay — with no lines between tiles', async () => {
    showAt(<HomeTiles />);
    await screen.findByRole('button', { name: 'My guide ideas' });
    const tiles = screen.getAllByRole('button');
    const rows = [...new Set(tiles.map(t => t.parentElement as HTMLElement))];
    expect(rows).toHaveLength(4); // Around school's four, then Guide ideas; Pay & growth's two
    for (const row of rows) expect(row.style.gridTemplateColumns).toBe('repeat(4, minmax(0, 1fr))');
    for (const tile of tiles) expect([tile.style.borderLeft, tile.style.border].join(' '), tile.textContent!).not.toMatch(/solid/);
  });

  it('opens Benefits & Perks from the “My benefits” tile, read aloud as “My benefits and perks”, beside My pay', async () => {
    showAt(<HomeTiles />);
    const tile = await screen.findByRole('button', { name: 'My benefits and perks' });
    expect(tile.textContent).toBe('My benefits');
    expect(tile.previousElementSibling?.textContent).toBe('My pay');
    fireEvent.click(tile);
    expect(screen.getByText('Now at /teachers/t-1/my-compensation/benefits')).toBeTruthy();
  });

  it('puts “Guide ideas” as the last tile in Around school, read aloud as “My guide ideas” — no heading link — and it opens their guide suggestions', async () => {
    showAt(<HomeTiles />);
    const tile = await screen.findByRole('button', { name: 'My guide ideas' });
    expect(tile.textContent).toBe('Guide ideas');
    const around = within(screen.getByRole('region', { name: 'Around school' })).getAllByRole('button');
    expect(around[around.length - 1]).toBe(tile);
    expect(screen.queryByRole('link')).toBeNull(); // no heading links on either group
    fireEvent.click(tile);
    expect(screen.getByText('Now at /operations/sops/my-suggestions?app=teacher')).toBeTruthy();
  });

  it('leaves “My guide ideas” off someone else’s Home — they’re the signed-in person’s own ideas, not the person shown', async () => {
    localStorage.setItem('user', JSON.stringify({ id: 'u-me', email: 'me@kindertech.test', name: 'Mei', role: 'USER', teacherId: 't-me' }));
    try {
      showAt(<HomeTiles />);
      await waitFor(() => expect(client.getQueryCache().findAll({ queryKey: ['my-permissions'] }).map(q => q.state.status)).toEqual(['success']));
      await screen.findByRole('button', { name: 'Incident log' });
      expect(guideIdeas()).toBeNull();
      cleanup();
      localStorage.setItem('user', JSON.stringify({ id: 'u-1', email: 'one@kindertech.test', name: 'One', role: 'USER', teacherId: 't-1' }));
      showAt(<HomeTiles />);
      expect(await screen.findByRole('button', { name: 'My guide ideas' })).toBeTruthy();
    } finally { localStorage.removeItem('user'); }
  });

  it('draws only the group it is asked for — Around school or Pay & growth — so Home can place each on its own', async () => {
    const around = showAt(<QuickActions teacherId="t-1" group="operations" />);
    await screen.findByRole('button', { name: 'My guide ideas' });
    expect(screen.getAllByRole('region').map(g => within(g).getByRole('heading').textContent)).toEqual(['Around school']);
    expect(tileNames()).toEqual([...AROUND, 'My guide ideas']);
    around.unmount();
    showAt(<QuickActions teacherId="t-1" group="hr" />);
    await answered('success');
    expect(screen.getAllByRole('heading', { level: 2 }).map(h => h.textContent)).toEqual(['Pay & growth']);
    expect(tileNames()).toEqual(PAY);
    expect(guideIdeas()).toBeNull();
  });

  it('asks for the training count once, though both groups are on Home', async () => {
    training.asTrainer = [{ status: 'PENDING_TRAINER' }];
    showAt(<HomeTiles />);
    await screen.findByRole('button', { name: 'My training, 1 waiting for you' });
    await answered('success');
    expect(training.asked).toBe(1);
  });

  it('opens the same pages as before from every shortcut', async () => {
    const PAGES = {
      'Incident log': '/teachers/t-1/incidents', Facilities: '/teachers/t-1/facilities', 'Request an item': '/teachers/t-1/purchases',
      'Nominate someone for happiness points': '/teachers/t-1/rewards/requests/new',
      'My pay': '/teachers/t-1/my-compensation', 'My appraisal': '/teachers/t-1/my-compensation/appraisal',
      'My rewards': '/teachers/t-1/rewards', 'My career': '/teachers/t-1/my-career', 'My training': '/teachers/t-1/my-training',
      'My benefits and perks': '/teachers/t-1/my-compensation/benefits',
    };
    for (const [name, page] of Object.entries(PAGES)) {
      const home = showAt(<HomeTiles />);
      fireEvent.click(await screen.findByRole('button', { name }));
      expect(screen.getByText(`Now at ${page}`)).toBeTruthy();
      home.unmount();
    }
    expect(Object.keys(PAGES)).toHaveLength(10);
  }, 25_000); // ten Home renders in a row

  it('counts the training waiting for you to give on My training, and opens it on the trainer’s tab', async () => {
    training.asTrainer = [{ status: 'PENDING_TRAINER' }, { status: 'PENDING_TRAINER' }, { status: 'CERTIFIED' }];
    showAt(<HomeTiles />);
    const tile = await screen.findByRole('button', { name: 'My training, 2 waiting for you' });
    expect(tile.textContent).toBe('2My training');
    expect(within(screen.getByRole('region', { name: 'Pay & growth' })).getAllByRole('button')).toContain(tile);
    fireEvent.click(tile);
    expect(screen.getByText('Now at /teachers/t-1/my-training?tab=trainer')).toBeTruthy();
  });

  it('shows My guide ideas to someone with the Operation module, and to an admin', async () => {
    for (const [modules, isAdmin] of [[['OPERATION'], false], [['HR', 'OPERATION'], false], [[], true]] as [string[], boolean][]) {
      may(modules, isAdmin);
      const home = showAt(<HomeTiles />);
      await screen.findByRole('button', { name: 'My guide ideas' });
      expect(tileNames()).toEqual(ALL);
      home.unmount();
    }
  });

  it('hides My guide ideas from someone without the Operation module — whatever else they hold — and keeps all eight tiles', async () => {
    for (const modules of [[], ['HR', 'STUDENTS', 'MARKETING', 'FINANCE', 'ANALYSIS', 'TOOLS']]) {
      may(modules);
      const home = showAt(<HomeTiles />);
      await answered('success');
      expect(guideIdeas()).toBeNull();
      expect(tileNames()).toEqual(EIGHT);
      expect(screen.getAllByRole('heading', { level: 2 }).map(h => h.textContent)).toEqual(HEADINGS);
      home.unmount();
    }
  });

  it('keeps My guide ideas hidden, and the eight tiles there, while it isn’t yet known what they may open — or that couldn’t be found out', async () => {
    let answer: (p: Permissions) => void = () => {};
    me.permissions = () => new Promise(r => { answer = r; });
    const waiting = showAt(<HomeTiles />);
    // (Our culture shows until the settings say the school has none — then it goes.)
    await waitFor(() => expect(tileNames()).toEqual(EIGHT));
    expect(guideIdeas()).toBeNull();
    answer({ isAdmin: false, modules: ['OPERATION'], views: [] }); // …then it arrives
    expect(await screen.findByRole('button', { name: 'My guide ideas' })).toBeTruthy();
    waiting.unmount();

    me.permissions = async () => { throw new Error('The server is down'); };
    showAt(<HomeTiles />);
    await answered('error');
    expect(guideIdeas()).toBeNull();
    expect(tileNames()).toEqual(EIGHT);
  });
});

describe('Staff Home — the Nominate tile (BR-PTS-227; AC-PTS-261, 263)', () => {
  /** The earning rules' answer is in (or has failed, or is still out). */
  const rulesAnswered = (status: 'success' | 'error' | 'pending') =>
    waitFor(() => expect(client.getQueryCache().findAll({ queryKey: ['points-rules'] }).map(q => q.state.status)).toEqual([status]));
  const tile = () => screen.queryByRole('button', { name: 'Nominate someone for happiness points' });
  const aroundSchool = () => within(screen.getByRole('region', { name: 'Around school' })).getAllByRole('button').map(b => b.textContent);

  it('shows “Nominate” in Around school, just after Request item, when a switched-on rule allows nominations — read aloud as “Nominate someone for points”', async () => {
    rulesAre([{ id: 'rule-off', active: false, staffCanRequest: true }, LOVE_CHILDREN]);
    showAt(<HomeTiles />);
    await rulesAnswered('success');
    await screen.findByRole('button', { name: 'My guide ideas' });
    expect(tile()!.textContent).toBe('Nominate');
    const names = aroundSchool();
    expect(names.indexOf('Nominate')).toBe(names.indexOf('Request item') + 1);
    expect(within(screen.getByRole('region', { name: 'Pay & growth' })).queryByRole('button', { name: /Nominate/ })).toBeNull();
  });

  it('opens the Nominate form — the same page How to earn opens', async () => {
    showAt(<HomeTiles />);
    await rulesAnswered('success');
    fireEvent.click(tile()!);
    expect(screen.getByText('Now at /teachers/t-1/rewards/requests/new')).toBeTruthy();
  });

  it('hides it once the rules have loaded and none that is switched on allows nominations — the other tiles stay', async () => {
    for (const list of [
      [{ id: 'rule-off', active: false, staffCanRequest: true }, { id: 'rule-hr-only', active: true, staffCanRequest: false }],
      [],
    ]) {
      rulesAre(list);
      const home = showAt(<HomeTiles />);
      await rulesAnswered('success');
      await screen.findByRole('button', { name: 'My guide ideas' });
      expect(tile()).toBeNull();
      expect(screen.queryByText('Nominate')).toBeNull();
      expect(aroundSchool()).toEqual(['Incident log', 'Facilities', 'Request item', 'Guide ideas']);
      expect((screen.getByRole('button', { name: 'Facilities' }).parentElement as HTMLElement).style.gridTemplateColumns).toBe('repeat(4, minmax(0, 1fr))'); // the card keeps its four columns
      home.unmount();
    }
  });

  it('shows it when the only switched-on rule allows staff to nominate themselves (ADR 0055)', async () => {
    rulesAre([{ id: 'rule-self', active: true, staffCanRequest: false, staffCanRequestSelf: true }]);
    showAt(<HomeTiles />);
    await rulesAnswered('success');
    await screen.findByRole('button', { name: 'My guide ideas' });
    expect(tile()).not.toBeNull();
  });

  it('shows it while the rules are still loading, and when they can’t be loaded — with no error on Home, and it still opens the form', async () => {
    rules.answer = () => new Promise(() => {});
    const loading = showAt(<HomeTiles />);
    await rulesAnswered('pending');
    expect(tile()).not.toBeNull();
    loading.unmount();

    rules.answer = async () => { throw new Error('The server is down'); };
    showAt(<HomeTiles />);
    await rulesAnswered('error');
    expect(screen.queryByRole('alert')).toBeNull();
    fireEvent.click(tile()!);
    expect(screen.getByText('Now at /teachers/t-1/rewards/requests/new')).toBeTruthy();
  });
});

describe('Staff Home — My rewards, and no Leaderboard tile', () => {
  it('shows My rewards in Pay & growth to every staff member, whatever they may open, with no count, and opens their page — and no Leaderboard tile, as it is a tab (AC-PTS-15)', async () => {
    for (const [modules, isAdmin] of [[[], false], [['HR'], false], [[], true]] as [string[], boolean][]) {
      may(modules, isAdmin);
      const home = showAt(<HomeTiles />);
      // Shown at once — not waiting on what they may open.
      expect(screen.getByRole('button', { name: 'My rewards' }).textContent).toBe('My rewards');
      // … and still there, last in Pay & growth’s first card, once it is known.
      await waitFor(() => expect(client.getQueryCache().findAll({ queryKey: ['my-permissions'] }).map(q => q.state.status)).toEqual(['success']));
      expect(within(screen.getByRole('region', { name: 'Pay & growth' })).getAllByRole('button').map(b => b.textContent)[3]).toBe('My rewards');
      // The Leaderboard is the Ranking tab — one way in, no tile in either group (BR-PTS-51).
      expect(screen.queryByRole('button', { name: /leaderboard|ranking/i })).toBeNull();
      expect(screen.queryByText(/leaderboard|ranking/i)).toBeNull();
      home.unmount();
    }
    showAt(<QuickActions teacherId="t-1" group="hr" />);
    fireEvent.click(screen.getByRole('button', { name: 'My rewards' }));
    expect(screen.getByText('Now at /teachers/t-1/rewards')).toBeTruthy();
  });
});

const mei = { name: 'Mei Ling', ownPhoto: false, avatarColor: '#7c3aed', role: 'Lead Teacher', stars: 2, badgeUrl: null, progress: { pct: 40, label: '40% to Senior Teacher' } };

describe('Staff Home — the identity card', () => {
  // Not a link: My career is a Pay & growth tile (user, 2026-12-24) — no chevron, no “My career” pill. A High Performer
  // wears a gold “High performer” pill with a trophy (the words are in the card’s name too).
  it('is just them — a card named for screen readers, with no link, no chevron and no “My career” pill, and a gold “High performer” pill when they are one', () => {
    showAt(<IdentityHero {...mei} topPerformer />);
    const card = screen.getByRole('region', { name: 'Mei Ling, High performer, Lead Teacher, 40% to Senior Teacher' });
    expect(card.tagName.toLowerCase()).toBe('section');
    expect(screen.queryByRole('link')).toBeNull();
    expect(card.querySelectorAll('a, button')).toHaveLength(0);
    expect(card.querySelector('svg[data-icon="chevron-right"]')).toBeNull();
    expect(card.textContent).not.toMatch(/My career/);
    const pill = within(card).getByText('High performer');
    expect(pill.querySelector('svg[data-icon="trophy"]')?.getAttribute('aria-hidden')).toBe('true');
  });

  it('leaves out what it doesn’t know from the card’s name — no role, no progress, not a High Performer', () => {
    showAt(<IdentityHero {...mei} name="" role={null} progress={null} />);
    expect(screen.getByRole('region').getAttribute('aria-label')).toBe('You');
  });

  it('with a footer (Home’s My strengths row), keeps it inside the same card — the footer’s link the only thing to tap', () => {
    showAt(<IdentityHero {...mei} footer={<a href="/teachers/t-1/my-strengths">Known for Love · 3 times</a>} />);
    const card = screen.getByRole('region', { name: 'Mei Ling, Lead Teacher, 40% to Senior Teacher' });
    expect(within(card).getAllByRole('link').map(l => l.textContent)).toEqual(['Known for Love · 3 times']);
    expect(card.querySelector('svg[data-icon="chevron-right"]')).toBeNull();
  });
});
