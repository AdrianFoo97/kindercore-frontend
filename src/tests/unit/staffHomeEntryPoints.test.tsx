import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

// Staff app → Home: the ways out of Home that changed with the Timetable tab (UI-CONVENTIONS §5 "Staff tab bar").
// The quick-action tiles hold nothing that is also a tab — no Timetable tile — and Pay, no longer a tab, is a
// "My pay" tile. They sit in two groups, Around school and Pay & growth, each under a heading; "My guide ideas" shows only with the
// Operation module. Rewards is a Pay & growth tile for every staff member — no gate, no count; the Leaderboard is a tab
// ("Ranking"), so it has no tile (points-rewards.md BR-PTS-28, 47, 51; AC-PTS-15). Home places each group on its own (user, 2026-12-15: Next up and the rest can sit between them), so
// each `QuickActions` draws one group; most tests draw the two one after the other, as Home does. The identity card at
// the top opens My Career when Home gives it somewhere to go. The tiles and the card render for real; only the training
// and "what may I open" requests are faked (no server here).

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
beforeEach(() => { training.asTrainer = []; training.asked = 0; may(['OPERATION']); });

const tileNames = () => screen.getAllByRole('button').map(b => b.getAttribute('aria-label') ?? b.textContent);

describe('Staff Home — quick actions', () => {
  it('has no Timetable tile, as Timetable is now a tab', () => {
    showAt(<HomeTiles />);
    expect(tileNames()).not.toContain('Timetable');
    expect(screen.queryByRole('button', { name: /timetable/i })).toBeNull();
  });

  it('has a “My pay” tile, just before My appraisal, that opens the Pay page', () => {
    showAt(<HomeTiles />);
    const names = tileNames();
    expect(names.indexOf('My pay')).toBeGreaterThanOrEqual(0);
    expect(names.indexOf('My appraisal')).toBe(names.indexOf('My pay') + 1);
    fireEvent.click(screen.getByRole('button', { name: 'My pay' }));
    expect(screen.getByText('Now at /teachers/t-1/my-compensation')).toBeTruthy();
  });

  it('puts the shortcuts in two groups, each under its own heading: Around school (the school’s daily work), then Pay & growth (your own matters)', async () => {
    showAt(<HomeTiles />);
    await screen.findByRole('button', { name: 'My guide ideas' });
    expect(screen.getAllByRole('heading', { level: 2 }).map(h => h.textContent)).toEqual(['Around school', 'Pay & growth']);
    const groups = screen.getAllByRole('region');
    expect(groups.map(g => [g.tagName, within(g).getByRole('heading').textContent, within(g).getAllByRole('button').map(b => b.textContent)])).toEqual([
      ['SECTION', 'Around school', ['Incident Log', 'Facilities', 'Request an item', 'My guide ideas']],
      ['SECTION', 'Pay & growth', ['My pay', 'My appraisal', 'My training', 'Rewards']],
    ]);
    // A screen reader names each group by its heading.
    expect(screen.getByRole('region', { name: 'Around school' })).toBe(groups[0]);
    expect(screen.getByRole('region', { name: 'Pay & growth' })).toBe(groups[1]);
    // Four to a row: each group is one row on a phone.
    for (const g of groups) expect((g.querySelector('button')!.parentElement as HTMLElement).style.gridTemplateColumns).toBe('repeat(4, minmax(0, 1fr))');
  });

  it('draws only the group it is asked for — Around school or Pay & growth — so Home can place each on its own', async () => {
    const around = showAt(<QuickActions teacherId="t-1" group="operations" />);
    await screen.findByRole('button', { name: 'My guide ideas' });
    expect(screen.getAllByRole('region').map(g => within(g).getByRole('heading').textContent)).toEqual(['Around school']);
    expect(screen.getByRole('region', { name: 'Around school' })).toBeTruthy();
    expect(tileNames()).toEqual(['Incident Log', 'Facilities', 'Request an item', 'My guide ideas']);
    around.unmount();
    showAt(<QuickActions teacherId="t-1" group="hr" />);
    await answered('success');
    expect(screen.getAllByRole('heading', { level: 2 }).map(h => h.textContent)).toEqual(['Pay & growth']);
    expect(tileNames()).toEqual(['My pay', 'My appraisal', 'My training', 'Rewards']);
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
      'Incident Log': '/teachers/t-1/incidents', Facilities: '/teachers/t-1/facilities', 'Request an item': '/teachers/t-1/purchases',
      'My guide ideas': '/operations/sops/my-suggestions?app=teacher', 'My pay': '/teachers/t-1/my-compensation',
      'My appraisal': '/teachers/t-1/my-compensation/appraisal', 'My training': '/teachers/t-1/my-training',
      Rewards: '/teachers/t-1/rewards',
    };
    for (const [name, page] of Object.entries(PAGES)) {
      const home = showAt(<HomeTiles />);
      fireEvent.click(await screen.findByRole('button', { name }));
      expect(screen.getByText(`Now at ${page}`)).toBeTruthy();
      home.unmount();
    }
    expect(Object.keys(PAGES)).toHaveLength(8);
  });

  it('counts the training waiting for you to give on My training, and opens it on the trainer’s tab', async () => {
    training.asTrainer = [{ status: 'PENDING_TRAINER' }, { status: 'PENDING_TRAINER' }, { status: 'CERTIFIED' }];
    showAt(<HomeTiles />);
    const tile = await screen.findByRole('button', { name: 'My training, 2 waiting for you' });
    expect(tile.textContent).toBe('2My training');
    expect(within(screen.getByRole('region', { name: 'Pay & growth' })).getAllByRole('button')).toContain(tile);
    fireEvent.click(tile);
    expect(screen.getByText('Now at /teachers/t-1/my-training?tab=trainer')).toBeTruthy();
  });

  const SEVEN = ['Incident Log', 'Facilities', 'Request an item', 'My pay', 'My appraisal', 'My training', 'Rewards'];
  /** The answer about what they may open is in (or has failed). */
  const answered = (status: 'success' | 'error') => waitFor(() => expect(client.getQueryCache().findAll({ queryKey: ['my-permissions'] }).map(q => q.state.status)).toEqual([status]));

  it('shows My guide ideas to someone with the Operation module, and to an admin', async () => {
    for (const [modules, isAdmin] of [[['OPERATION'], false], [['HR', 'OPERATION'], false], [[], true]] as [string[], boolean][]) {
      may(modules, isAdmin);
      const home = showAt(<HomeTiles />);
      await screen.findByRole('button', { name: 'My guide ideas' });
      expect(tileNames()).toEqual([...SEVEN.slice(0, 3), 'My guide ideas', ...SEVEN.slice(3)]);
      home.unmount();
    }
  });

  it('hides My guide ideas from someone without the Operation module — whatever else they hold — and keeps the other seven', async () => {
    for (const modules of [[], ['HR', 'STUDENTS', 'MARKETING', 'FINANCE', 'ANALYSIS', 'TOOLS']]) {
      may(modules);
      const home = showAt(<HomeTiles />);
      await answered('success');
      expect(tileNames()).toEqual(SEVEN);
      expect(screen.getAllByRole('heading', { level: 2 }).map(h => h.textContent)).toEqual(['Around school', 'Pay & growth']);
      home.unmount();
    }
  });

  it('keeps My guide ideas hidden, and the other seven there, while it isn’t yet known what they may open — or that couldn’t be found out', async () => {
    let answer: (p: Permissions) => void = () => {};
    me.permissions = () => new Promise(r => { answer = r; });
    const waiting = showAt(<HomeTiles />);
    expect(tileNames()).toEqual(SEVEN);
    answer({ isAdmin: false, modules: ['OPERATION'], views: [] }); // …then it arrives
    expect(await screen.findByRole('button', { name: 'My guide ideas' })).toBeTruthy();
    waiting.unmount();

    me.permissions = async () => { throw new Error('The server is down'); };
    showAt(<HomeTiles />);
    await answered('error');
    expect(tileNames()).toEqual(SEVEN);
  });
});

describe('Staff Home — Rewards, and no Leaderboard tile', () => {
  it('shows Rewards in Pay & growth to every staff member, whatever they may open, with no count, and opens their page — and no Leaderboard tile, as it is a tab (AC-PTS-15)', async () => {
    for (const [modules, isAdmin] of [[[], false], [['HR'], false], [[], true]] as [string[], boolean][]) {
      may(modules, isAdmin);
      const home = showAt(<HomeTiles />);
      // Shown at once — not waiting on what they may open.
      expect(screen.getByRole('button', { name: 'Rewards' }).textContent).toBe('Rewards');
      // … and still there, last in Pay & growth, once it is known.
      await waitFor(() => expect(client.getQueryCache().findAll({ queryKey: ['my-permissions'] }).map(q => q.state.status)).toEqual(['success']));
      expect(within(screen.getByRole('region', { name: 'Pay & growth' })).getAllByRole('button').map(b => b.textContent).slice(-1)).toEqual(['Rewards']);
      // The Leaderboard is the Ranking tab — one way in, no tile in either group (BR-PTS-51).
      expect(screen.queryByRole('button', { name: /leaderboard|ranking/i })).toBeNull();
      expect(screen.queryByText(/leaderboard|ranking/i)).toBeNull();
      home.unmount();
    }
    showAt(<QuickActions teacherId="t-1" group="hr" />);
    fireEvent.click(screen.getByRole('button', { name: 'Rewards' }));
    expect(screen.getByText('Now at /teachers/t-1/rewards')).toBeTruthy();
  });
});

const mei = { name: 'Mei Ling', ownPhoto: false, avatarColor: '#7c3aed', role: 'Lead Teacher', stars: 2, badgeUrl: null, progress: { pct: 40, label: '40% to Senior Teacher' } };

describe('Staff Home — the identity card', () => {
  it('on Home, the whole card is one link to My Career, with a chevron, named for screen readers', () => {
    showAt(<IdentityHero {...mei} topPerformer to="/teachers/t-1/my-career" />);
    const card = screen.getByRole('link', { name: 'My career: Mei Ling, High Performer, Lead Teacher, 40% to Senior Teacher' });
    expect(card.getAttribute('href')).toBe('/teachers/t-1/my-career');
    expect(card.querySelector('svg[data-icon="chevron-right"]')).not.toBeNull();
    expect(card.querySelectorAll('a, button')).toHaveLength(0); // nothing inside is tappable on its own
    expect(screen.queryByRole('region')).toBeNull();
    fireEvent.click(card);
    expect(screen.getByText('Now at /teachers/t-1/my-career')).toBeTruthy();
  });

  it('leaves out what it doesn’t know from the link’s name — no role, no progress, not a High Performer', () => {
    showAt(<IdentityHero {...mei} name="" role={null} progress={null} to="/teachers/t-1/my-career" />);
    expect(screen.getByRole('link').getAttribute('aria-label')).toBe('My career: You');
  });

  it('without anywhere to go, it is just them — no link and no chevron', () => {
    showAt(<IdentityHero {...mei} />);
    const card = screen.getByRole('region', { name: 'Mei Ling, Lead Teacher, 40% to Senior Teacher' });
    expect(card.tagName.toLowerCase()).toBe('section');
    expect(screen.queryByRole('link')).toBeNull();
    expect(card.querySelector('svg[data-icon="chevron-right"]')).toBeNull();
  });
});
