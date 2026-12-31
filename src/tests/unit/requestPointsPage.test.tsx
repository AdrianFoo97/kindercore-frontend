import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { RequestOptions } from '../../api/points.js';
import { HELP, LOVE, NOTE, OPTIONS, REFLECT, STEP_ONE, STEP_TWO, WORKSHOP, openNominate, signInAs } from '../fixtures/nominate.js';

// Staff app → How to earn → Nominate, step 1 of 2: who and what (ADR 0045 piece 5, ADR 0055, ADR 0074; points-rewards.md
// BR-PTS-165 to 167, 184, 190, 220 to 226, 243 to 247, 282, 286, 346; AC-PTS-183, 184, 190, 191, 250, 256, 278, 282, 327;
// UI-CONVENTIONS §5 "The form in two steps"). Who — Myself, up to 3 recent colleagues, Find — the core value tiles, then
// that value's activities; a tap opens Nomination details (step 2, nominationDetailsPage.test.tsx). Both pages render for
// real on their routes; only the points, settings and permission requests are faked.

const api = vi.hoisted(() => ({
  options: null as unknown as RequestOptions,
  optionCalls: 0,
  optionsFail: false,
  perms: { isAdmin: false, modules: [] as string[], views: [] as string[] },
  /** Her own nominations: the waiting count beside the title, and the colleagues she nominated most recently. */
  mine: [] as { id: string; status: string; teacherId: string; self?: boolean; createdAt: string }[],
  mineCalls: 0,
  coreValues: [] as { id: string; name: string }[],
}));
vi.mock('../../api/points.js', async importOriginal => ({
  ...(await importOriginal<typeof import('../../api/points.js')>()),
  fetchRequestOptions: async () => { api.optionCalls += 1; if (api.optionsFail) throw new Error('offline'); return structuredClone(api.options); },
  fetchTeacherPoints: async () => ({ balance: { current: 0, earnedThisMonth: 0, lifetimeEarned: 0 }, pointsLastSeenAt: null, name: 'Amelia' }),
  sendPointsRequest: vi.fn(async () => ({ id: 'req-1' })),
  fetchMyPointsRequests: async () => { api.mineCalls += 1; return api.mine; },
}));
vi.mock('../../api/settings.js', async importOriginal => ({
  ...(await importOriginal<typeof import('../../api/settings.js')>()),
  fetchSettings: async () => ({ company_core_values: api.coreValues }),
}));
vi.mock('../../api/me.js', () => ({ fetchMyPermissions: async () => api.perms }));
vi.mock('../../components/common/Toast.js', () => ({ useToast: () => ({ showToast: () => {} }) }));
const { clearDraft, isJustSent, markJustSent, saveDraft } = await import('../../pages/rewards/requestForm.js');

/** Her nominations of these colleagues, the first one newest. */
const nominated = (...ids: string[]) => {
  api.mine = ids.map((teacherId, i) => ({ id: `q-${i}`, status: 'APPROVED', teacherId, createdAt: `2026-12-${String(20 - i).padStart(2, '0')}T02:00:00Z` }));
};
const who = () => screen.getByRole('radiogroup', { name: 'Who' });
const radio = (name: string) => within(who()).getByRole('radio', { name });
const radioNames = () => within(who()).getAllByRole('radio').map(r => r.getAttribute('aria-label'));
const findButton = () => screen.getByRole('button', { name: 'Find a colleague' }) as HTMLButtonElement;
const tileNames = () => within(screen.getByRole('region', { name: 'Core values' })).getAllByRole('button').map(b => b.textContent);
const tile = (name: string) => within(screen.getByRole('region', { name: 'Core values' })).getByRole('button', { name });
const activities = () => screen.queryByRole('region', { name: 'Activities' });
/** An activity row by its name (its name, any reason under it, its points). */
const row = (label: string) => within(activities()!).getByRole('button', { name: new RegExp(`^${label}`) });
const rowLabels = () => within(activities()!).getAllByRole('listitem').map(li => li.querySelector('button > span > span')!.textContent);
const here = () => screen.getByTestId('here').textContent;
/** Settles the reads that don't hold the page up (her nominations, the company's values). */
const settle = () => act(async () => { await new Promise(done => setTimeout(done, 20)); });
async function ready() {
  await screen.findByRole('radiogroup', { name: 'Who' });
  await settle();
}

beforeEach(() => {
  api.options = OPTIONS();
  api.optionCalls = 0;
  api.optionsFail = false;
  api.perms = { isAdmin: false, modules: [], views: [] };
  api.mine = [];
  api.mineCalls = 0;
  api.coreValues = [{ id: 'cv-g', name: 'Growth' }, { id: 'cv-1', name: 'Kindness' }];
  Element.prototype.scrollIntoView = () => {}; // jsdom has none
  clearDraft('t-mei');
  signInAs();
});

describe('Nominate, step 1 — Who', () => {
  it('shows Myself, then the three colleagues she nominated most recently, newest first — never one nobody can approve for — then Find, outside the choices', async () => {
    nominated('t-nora', 't-ravi', 't-ai2', 't-ravi', 't-ai', 't-siti');
    openNominate();
    await ready();
    expect(screen.getByRole('heading', { level: 1, name: 'Nominate' })).toBeInTheDocument();
    // Two who share a name are announced with their branch; each shows its full name for the same reason.
    expect(radioNames()).toEqual(['Myself', 'Ravi', 'Nurul Aisyah, Cheras', 'Nurul Aisyah, Bangsar']);
    expect(within(who()).getAllByRole('radio').map(r => r.lastElementChild!.textContent)).toEqual(['Myself', 'Ravi', 'Nurul Aisyah', 'Nurul Aisyah']);
    expect(within(who()).queryByRole('button')).toBeNull();
    expect(findButton().disabled).toBe(false);
    expect(within(who()).getAllByRole('radio').filter(r => r.getAttribute('aria-checked') === 'true')).toEqual([]);
  });

  it('with nobody nominated yet, fills the colleague places A–Z with those who can be nominated; a colleague picked from Find takes the first place, picked, with the focus on it (user, 2026-12-30)', async () => {
    openNominate();
    await ready();
    // Not Siti (she may grant points herself) nor Nora (nobody can approve for her).
    expect(radioNames()).toEqual(['Myself', 'Nurul Aisyah, Bangsar', 'Nurul Aisyah, Cheras', 'Ravi']);
    fireEvent.click(findButton());
    const sheet = screen.getByRole('dialog', { name: 'Find a colleague' });
    fireEvent.click(within(sheet).getByRole('option', { name: /^Siti/ }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(radioNames()).toEqual(['Myself', 'Siti', 'Nurul Aisyah, Bangsar', 'Nurul Aisyah, Cheras']);
    expect(radio('Siti')).toHaveAttribute('aria-checked', 'true');
    await waitFor(() => expect(radio('Siti')).toHaveFocus());
  });

  it('fills the places left after the ones she nominated recently with other colleagues A–Z', async () => {
    nominated('t-ravi');
    openNominate();
    await ready();
    expect(radioNames()).toEqual(['Myself', 'Ravi', 'Nurul Aisyah, Bangsar', 'Nurul Aisyah, Cheras']);
  });

  it('puts a colleague picked from Find before the recent ones, still three at most', async () => {
    nominated('t-ravi', 't-ai2', 't-ai');
    openNominate();
    await ready();
    fireEvent.click(findButton());
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('option', { name: /^Siti/ }));
    expect(radioNames()).toEqual(['Myself', 'Siti', 'Ravi', 'Nurul Aisyah, Cheras']);
    // One already shown is just picked, in its place.
    fireEvent.click(findButton());
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('option', { name: /^Ravi/ }));
    expect(radioNames()).toEqual(['Myself', 'Siti', 'Ravi', 'Nurul Aisyah, Cheras']);
    expect(radio('Ravi')).toHaveAttribute('aria-checked', 'true');
  });

  it('moves and picks with the arrow keys, round the ends, skipping Myself while it is off', async () => {
    nominated('t-ravi', 't-ai2', 't-ai');
    openNominate();
    await ready();
    fireEvent.click(radio('Ravi'));
    fireEvent.keyDown(radio('Ravi'), { key: 'ArrowRight' });
    expect(radio('Nurul Aisyah, Cheras')).toHaveAttribute('aria-checked', 'true');
    expect(radio('Nurul Aisyah, Cheras')).toHaveFocus();
    fireEvent.keyDown(radio('Nurul Aisyah, Cheras'), { key: 'ArrowLeft' });
    fireEvent.keyDown(radio('Ravi'), { key: 'ArrowLeft' });
    expect(radio('Nurul Aisyah, Bangsar')).toHaveAttribute('aria-checked', 'true');
    expect(radio('Myself')).toHaveAttribute('aria-checked', 'false');
  });

  it('turns Myself off, saying why under Who, when no activity allows nominating yourself (AC-PTS-278)', async () => {
    openNominate();
    await ready();
    expect(radio('Myself')).toHaveAttribute('aria-disabled', 'true');
    expect(who()).toHaveAccessibleDescription('No earning rule allows nominating yourself yet.');
    fireEvent.click(radio('Myself'));
    expect(radio('Myself')).toHaveAttribute('aria-checked', 'false');
  });

  it('opens on Myself when only nominating yourself is allowed — Find and the colleagues off, saying why — with its activity there at once (AC-PTS-278)', async () => {
    api.options.rules = [REFLECT];
    nominated('t-ravi');
    openNominate();
    await ready();
    expect(radio('Myself')).toHaveAttribute('aria-checked', 'true');
    expect(radio('Ravi')).toHaveAttribute('aria-disabled', 'true');
    expect(findButton().disabled).toBe(true);
    expect(who()).toHaveAccessibleDescription('No earning rule allows nominating a colleague yet.');
    // Its one value shows as a tile; its activity, ready to tap, once the tile is picked.
    expect(tileNames()).toEqual(['Growth']);
    expect(activities()).toBeNull();
    fireEvent.click(tile('Growth'));
    expect(row('Writing reflection')).not.toHaveAttribute('aria-disabled');
  });

  it('turns Myself off with the reason when nobody can decide happiness points for them (AC-PTS-282)', async () => {
    api.options.rules = [WORKSHOP];
    api.options.self = { blocked: 'noDecider' };
    openNominate();
    await ready();
    expect(radio('Myself')).toHaveAttribute('aria-disabled', 'true');
    expect(who()).toHaveAccessibleDescription('Nobody can decide happiness points for you at the moment.');
  });

  it('says a manager may grant that colleague happiness points herself — with a link to Grant happiness points only when she can open Staff happiness points — and keeps the activities off (AC-PTS-190)', async () => {
    api.perms = { isAdmin: false, modules: ['HR'], views: ['HR_POINTS_GRANT'] };
    api.options.rules = [LOVE];
    nominated('t-siti');
    const page = openNominate();
    await ready();
    fireEvent.click(radio('Siti'));
    fireEvent.click(tile('Kindness'));
    // Myself's reason stays too: no activity here is for yourself.
    expect(who()).toHaveAccessibleDescription(/You can grant Siti happiness points yourself\. Grant happiness points$/);
    expect(screen.getByRole('link', { name: 'Grant happiness points' })).toHaveAttribute('href', '/hr/points/t-siti');
    expect(row('Love children')).toHaveAttribute('aria-disabled', 'true');
    page.unmount();
    api.perms = { isAdmin: false, modules: [], views: [] };
    openNominate();
    await ready();
    fireEvent.click(radio('Siti'));
    fireEvent.click(tile('Kindness'));
    expect(who()).toHaveAccessibleDescription(/You can grant Siti happiness points yourself, in Staff happiness points\.$/);
    expect(screen.queryByRole('link', { name: 'Grant happiness points' })).toBeNull();
    expect(row('Love children')).toHaveAttribute('aria-disabled', 'true');
  });
});

describe('Nominate, step 1 — core values, then their activities', () => {
  const GROW = { ...HELP, id: 'rule-grow', label: 'Ran a training', amount: 30, coreValues: [{ id: 'cv-g', name: 'Growth', icon: 'seedling' }] };
  const TEAM = { ...HELP, id: 'rule-team', label: 'Covered a class', amount: 5, coreValues: [{ id: 'cv-t', name: 'Teamwork', icon: 'people' }] };

  it('shows one tile per core value with an activity, in the company’s order — a value no longer in it after — then “Other activities”, and no activities until one is picked', async () => {
    api.options.rules = [HELP, LOVE, TEAM, GROW];
    openNominate();
    await ready();
    expect(tileNames()).toEqual(['Growth', 'Kindness', 'Teamwork', 'Other activities']);
    expect(activities()).toBeNull();
    fireEvent.click(tile('Kindness'));
    expect(tile('Kindness')).toHaveAttribute('aria-pressed', 'true');
    expect(rowLabels()).toEqual(['Love children']);
    fireEvent.click(tile('Other activities'));
    expect(tile('Kindness')).toHaveAttribute('aria-pressed', 'false');
    expect(rowLabels()).toEqual(['Helped a colleague']);
    // A tap on the picked tile puts it down: the tiles alone again.
    fireEvent.click(tile('Other activities'));
    expect(activities()).toBeNull();
  });

  it('shows the tiles even with only one value — or only “Other activities” — and its activities only once it is picked, most points first (user, 2026-12-30)', async () => {
    api.options.rules = [LOVE, { ...WORKSHOP, forSelf: false }];
    const page = openNominate();
    await ready();
    expect(tileNames()).toEqual(['Kindness']);
    expect(activities()).toBeNull();
    fireEvent.click(tile('Kindness'));
    expect(rowLabels()).toEqual(['Led a parent workshop', 'Love children']);
    page.unmount();
    api.options.rules = [HELP];
    openNominate();
    await ready();
    expect(tileNames()).toEqual(['Other activities']);
    expect(activities()).toBeNull();
    fireEvent.click(tile('Other activities'));
    expect(rowLabels()).toEqual(['Helped a colleague']);
  });

  it('with no activities at all, shows no tiles but the Activities section saying “No activities yet.”', async () => {
    api.options.rules = [];
    openNominate();
    await ready();
    expect(screen.queryByRole('region', { name: 'Core values' })).toBeNull();
    expect(within(activities()!).getByText('No activities yet.')).toBeInTheDocument();
  });

  it('keeps the activities off, saying “Choose who first.”, until someone is picked', async () => {
    nominated('t-ai');
    openNominate();
    await ready();
    fireEvent.click(tile('Kindness'));
    expect(row('Love children')).toHaveAttribute('aria-disabled', 'true');
    expect(row('Love children')).toHaveAccessibleDescription('Choose who first.');
    fireEvent.click(row('Love children'));
    expect(screen.queryByTestId('here')).toBeNull();
    expect(screen.getByRole('heading', { level: 1, name: 'Nominate' })).toBeInTheDocument();
    fireEvent.click(radio('Nurul Aisyah, Bangsar'));
    expect(row('Love children')).not.toHaveAttribute('aria-disabled');
    expect(screen.queryByText('Choose who first.')).toBeNull();
  });

  it('lists an activity off for the person picked, saying why — at a limit of 1, at a higher limit, over a lowered one, or when they can’t receive it again this month (AC-PTS-191, 250, 256, 327)', async () => {
    const cases: [Partial<typeof LOVE>, number, string][] = [
      [{ requestLimit: 1 }, 1, 'Nominated this month'],
      [{ requestLimit: 10 }, 10, 'Nominated 10 of 10 this month'],
      [{ requestLimit: 3 }, 5, 'Nominated 5, limit 3'],
    ];
    nominated('t-ravi', 't-ai');
    for (const [change, count, why] of cases) {
      api.options.rules = [{ ...LOVE, ...change }];
      api.options.askedThisMonth = [{ teacherId: 't-ravi', ruleId: 'rule-love', count }];
      const page = openNominate();
      await ready();
      fireEvent.click(radio('Ravi'));
      fireEvent.click(tile('Kindness'));
      expect(row('Love children')).toHaveAttribute('aria-disabled', 'true');
      expect(row('Love children')).toHaveAccessibleDescription(why);
      // Another colleague hasn't been nominated under it.
      fireEvent.click(radio('Nurul Aisyah, Bangsar'));
      expect(row('Love children')).not.toHaveAttribute('aria-disabled');
      page.unmount();
      clearDraft('t-mei');
    }
    api.options.rules = [LOVE];
    api.options.askedThisMonth = [];
    api.options.receiveFull = { 'rule-love': ['t-ai'] };
    openNominate();
    await ready();
    fireEvent.click(radio('Nurul Aisyah, Bangsar'));
    fireEvent.click(tile('Kindness'));
    expect(row('Love children')).toHaveAccessibleDescription('Nurul Aisyah can’t receive it this month');
    expect(document.body.textContent).not.toMatch(/\d+ times? in December/);
  });

  it('lists no reason and no count for an activity with no limit, however often she nominated', async () => {
    api.options.rules = [{ ...LOVE, requestLimit: null }];
    api.options.askedThisMonth = [{ teacherId: 't-ravi', ruleId: 'rule-love', count: 40 }];
    nominated('t-ravi');
    openNominate();
    await ready();
    fireEvent.click(radio('Ravi'));
    fireEvent.click(tile('Kindness'));
    expect(row('Love children')).not.toHaveAttribute('aria-disabled');
    expect(row('Love children')).not.toHaveAccessibleDescription(/./);
  });

  it('searches the activities by name, says when none match, and Clear search brings them all back', async () => {
    api.options.rules = [LOVE, { ...WORKSHOP, forSelf: false }];
    openNominate();
    await ready();
    fireEvent.click(tile('Kindness'));
    fireEvent.click(screen.getByRole('button', { name: 'Search activities' }));
    const box = screen.getByRole('searchbox', { name: 'Search activities' });
    expect(box).toHaveFocus();
    fireEvent.change(box, { target: { value: 'WORK' } });
    expect(rowLabels()).toEqual(['Led a parent workshop']);
    fireEvent.change(box, { target: { value: 'zzz' } });
    expect(screen.getByText('No activities match “zzz”.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Clear search' }));
    expect(screen.queryByRole('searchbox', { name: 'Search activities' })).toBeNull();
    expect(rowLabels()).toEqual(['Led a parent workshop', 'Love children']);
  });

  it('clears and closes the activity search with its × “Clear and close the search” or with Escape, bringing every activity back', async () => {
    api.options.rules = [LOVE, { ...WORKSHOP, forSelf: false }];
    openNominate();
    await ready();
    fireEvent.click(tile('Kindness'));
    for (const close of ['x', 'Escape']) {
      fireEvent.click(screen.getByRole('button', { name: 'Search activities' }));
      const box = screen.getByRole('searchbox', { name: 'Search activities' });
      fireEvent.change(box, { target: { value: 'WORK' } });
      expect(rowLabels()).toEqual(['Led a parent workshop']);
      if (close === 'x') fireEvent.click(screen.getByRole('button', { name: 'Clear and close the search' }));
      else fireEvent.keyDown(box, { key: 'Escape' });
      expect(screen.queryByRole('searchbox', { name: 'Search activities' })).toBeNull();
      expect(rowLabels()).toEqual(['Led a parent workshop', 'Love children']);
    }
  });

  it('offers only the values and activities for the Who chosen, and drops a picked value that Who doesn’t have (AC-PTS-287)', async () => {
    api.options.rules = [HELP, REFLECT, WORKSHOP];
    openNominate();
    await ready();
    expect(tileNames()).toEqual(['Kindness', 'Other activities']);
    fireEvent.click(tile('Other activities'));
    expect(rowLabels()).toEqual(['Helped a colleague']);
    fireEvent.click(radio('Myself'));
    expect(tileNames()).toEqual(['Growth', 'Kindness']);
    await waitFor(() => expect(activities()).toBeNull());
    expect(within(screen.getByRole('region', { name: 'Core values' })).getAllByRole('button').filter(b => b.getAttribute('aria-pressed') === 'true')).toEqual([]);
    fireEvent.click(tile('Growth'));
    expect(rowLabels()).toEqual(['Writing reflection']);
  });
});

describe('Nominate, step 1 — to Nomination details and back', () => {
  it('opens Nomination details on a tap of an activity, with who and what picked; Change brings back step 1 with the same person, value and activities', async () => {
    nominated('t-ai');
    openNominate();
    await ready();
    fireEvent.click(radio('Nurul Aisyah, Bangsar'));
    fireEvent.click(tile('Kindness'));
    fireEvent.click(row('Love children'));
    expect(await screen.findByRole('heading', { level: 1, name: 'Nomination details' })).toBeInTheDocument();
    expect(within(screen.getByRole('region', { name: 'Nominee' })).getByText('Nurul Aisyah')).toBeInTheDocument();
    expect(screen.getByText('Love children')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Change' }));
    await ready();
    expect(radio('Nurul Aisyah, Bangsar')).toHaveAttribute('aria-checked', 'true');
    expect(tile('Kindness')).toHaveAttribute('aria-pressed', 'true');
    expect(rowLabels()).toEqual(['Love children']);
  });

  it('keeps a colleague picked from Find in the first place after Change', async () => {
    api.options.colleagues.push({ teacherId: 't-zul', name: 'Zul', blocked: null });
    openNominate();
    await ready();
    fireEvent.click(findButton());
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('option', { name: /^Zul/ }));
    fireEvent.click(tile('Kindness'));
    fireEvent.click(row('Love children'));
    fireEvent.click(await screen.findByRole('button', { name: 'Change' }));
    await ready();
    expect(radioNames()).toEqual(['Myself', 'Zul', 'Nurul Aisyah, Bangsar', 'Nurul Aisyah, Cheras']);
    expect(radio('Zul')).toHaveAttribute('aria-checked', 'true');
  });

  it('from Nomination details opened on its own, Change opens step 1 in its place on that activity’s value', async () => {
    saveDraft('t-mei', { who: 'colleague', colleague: 't-ai', ruleId: 'rule-love', note: NOTE });
    openNominate([STEP_TWO]);
    fireEvent.click(await screen.findByRole('button', { name: 'Change' }));
    await ready();
    await waitFor(() => expect(tile('Kindness')).toHaveAttribute('aria-pressed', 'true'));
    expect(radio('Nurul Aisyah, Bangsar')).toHaveAttribute('aria-checked', 'true');
  });

  it('gives way to My nominations, in its place, once a nomination was sent from step 2 — so Back from there goes where Nominate was opened from', async () => {
    markJustSent('t-mei');
    openNominate();
    await waitFor(() => expect(here()).toBe('/teachers/t-mei/rewards/requests REPLACE {"sent":true}'));
    expect(isJustSent('t-mei')).toBe(false);
  });
});

// Builder's fix, 2026-12-30: a colleague counts as picked only while some approver can decide for them (isPickable).
describe('Nominate, step 1 — a colleague a reload takes away', () => {
  const reload = (page: ReturnType<typeof openNominate>) =>
    act(async () => { await page.client.invalidateQueries({ queryKey: ['points-request-options', 't-mei'] }); });

  it('clears a picked colleague nobody can approve for after a reload — the activities off, “Choose who first.” — saying why under Who until the next pick', async () => {
    api.options.rules = [LOVE, WORKSHOP];
    nominated('t-ai', 't-ravi', 't-ai2');
    const page = openNominate();
    await ready();
    fireEvent.click(radio('Nurul Aisyah, Bangsar'));
    fireEvent.click(tile('Kindness'));
    expect(row('Love children')).not.toHaveAttribute('aria-disabled');
    api.options.colleagues[0].blocked = 'noDecider';
    await reload(page);
    await waitFor(() => expect(who()).toHaveAccessibleDescription('No one can approve happiness points for Nurul Aisyah now. Choose someone else.'));
    expect(radioNames()).toEqual(['Myself', 'Ravi', 'Nurul Aisyah, Cheras']);
    expect(row('Love children')).toHaveAttribute('aria-disabled', 'true');
    expect(row('Love children')).toHaveAccessibleDescription('Choose who first.');
    fireEvent.click(radio('Ravi'));
    expect(who()).not.toHaveAccessibleDescription(/Choose someone else/);
    expect(row('Led a parent workshop')).not.toHaveAttribute('aria-disabled');
  });

  it('says “That colleague can’t be nominated now.” when the one picked has gone from the list', async () => {
    api.options.rules = [LOVE, WORKSHOP];
    nominated('t-ravi');
    const page = openNominate();
    await ready();
    fireEvent.click(radio('Ravi'));
    fireEvent.click(tile('Kindness'));
    api.options.colleagues = api.options.colleagues.filter(c => c.teacherId !== 't-ravi');
    await reload(page);
    await waitFor(() => expect(who()).toHaveAccessibleDescription('That colleague can’t be nominated now. Choose someone else.'));
    expect(radioNames()).toEqual(['Myself', 'Nurul Aisyah, Bangsar', 'Nurul Aisyah, Cheras']);
    expect(row('Love children')).toHaveAttribute('aria-disabled', 'true');
    fireEvent.click(radio('Myself'));
    expect(who()).not.toHaveAccessibleDescription(/Choose someone else/);
  });

  it('says why under Who even where no activity allows nominating yourself', async () => {
    nominated('t-ravi', 't-ai');
    const page = openNominate();
    await ready();
    fireEvent.click(radio('Ravi'));
    api.options.colleagues[2].blocked = 'noDecider';
    await reload(page);
    await waitFor(() => expect(radioNames()).toEqual(['Myself', 'Nurul Aisyah, Bangsar', 'Nurul Aisyah, Cheras']));
    expect(screen.getByText('No one can approve happiness points for Ravi now. Choose someone else.')).toBeInTheDocument();
  });
});

describe('Nominate, step 1 — My nominations, someone else, and loading', () => {
  it('puts My nominations beside the title for the owner, announcing how many still wait — only the waiting ones — and asks for her nominations once', async () => {
    const at = (n: number) => `2026-12-0${n}T02:00:00Z`;
    api.mine = [
      { id: 'q1', status: 'WAITING', teacherId: 't-ravi', createdAt: at(4) }, { id: 'q2', status: 'WAITING', teacherId: 't-ai', createdAt: at(3) },
      { id: 'q3', status: 'APPROVED', teacherId: 't-ai', createdAt: at(2) }, { id: 'q4', status: 'DECLINED', teacherId: 't-ravi', createdAt: at(1) },
    ];
    const first = openNominate();
    await ready();
    const link = screen.getByRole('link', { name: 'My nominations, 2 waiting' });
    expect(link).toHaveAttribute('href', '/teachers/t-mei/rewards/requests');
    expect(screen.getByRole('heading', { level: 1, name: 'Nominate' }).parentElement).toContainElement(link);
    // The same answer gives the recent colleagues: one request, not two.
    expect(radioNames()).toEqual(['Myself', 'Ravi', 'Nurul Aisyah, Bangsar', 'Nurul Aisyah, Cheras']);
    expect(api.mineCalls).toBe(1);
    first.unmount();
    api.mine = [{ id: 'q3', status: 'APPROVED', teacherId: 't-ai', createdAt: at(2) }];
    openNominate();
    await ready();
    expect(screen.getByRole('link', { name: 'My nominations' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /waiting/ })).toBeNull();
  });

  it('tells anyone but the owner that only she can use it — no My nominations — and asks for no colleagues or nominations, the preview included', async () => {
    signInAs('t-boss', 'Boss');
    const page = openNominate();
    expect(await screen.findByText('Only Amelia can use this.')).toBeInTheDocument();
    page.unmount();
    signInAs();
    openNominate([`${STEP_ONE}?preview=1`]);
    expect(await screen.findByText('Only Amelia can use this.')).toBeInTheDocument();
    await settle();
    expect(screen.queryByRole('link', { name: /My nominations/ })).toBeNull();
    expect(screen.queryByRole('radiogroup')).toBeNull();
    expect([api.optionCalls, api.mineCalls]).toEqual([0, 0]);
  });

  it('says it couldn’t load the colleagues and rules, with Retry', async () => {
    api.optionsFail = true;
    openNominate();
    expect((await screen.findByRole('alert')).textContent).toContain('Couldn’t load the colleagues and rules.');
    api.optionsFail = false;
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByRole('radiogroup', { name: 'Who' })).toBeInTheDocument();
  });
});
