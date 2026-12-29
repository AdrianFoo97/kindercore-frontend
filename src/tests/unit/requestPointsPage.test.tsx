import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation, useNavigationType } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ApiError } from '../../api/client.js';
import type { RequestOptions, RequestableRule } from '../../api/points.js';

// Staff app → How to earn → Nominate for points (ADR 0045 piece 5, ADR 0049, 0054, 0055; points-rewards.md BR-PTS-165 to 167,
// 180, 181, 220 to 232, 243 to 247, 255, 261; AC-PTS-183, 184, 190, 191, 195, 250, 256, 257, 264 to 267, 278, 279, 282,
// 287, 289, 293 — the form's half; UI-CONVENTIONS §5 "Nominate"). The page renders for real; only the points and permission
// requests are faked, and the fake server refuses with the real one's codes. jsdom has no scrollIntoView: it is faked and
// watched.

const api = vi.hoisted(() => ({
  options: null as unknown as RequestOptions,
  optionCalls: 0,
  optionsFail: false,
  send: vi.fn(async (_teacherId: string, _body: unknown, _files?: File[], _onProgress?: (f: number) => void): Promise<{ id: string }> => ({ id: 'req-1' })),
  perms: { isAdmin: false, modules: [] as string[], views: [] as string[] },
  toast: vi.fn((_message: string, _type?: string) => {}),
  /** Her own nominations (the My nominations row counts the waiting ones), and how often they were asked for. */
  mine: [] as { id: string; status: string }[],
  mineCalls: 0,
}));
vi.mock('../../api/points.js', async importOriginal => ({
  ...(await importOriginal<typeof import('../../api/points.js')>()),
  fetchRequestOptions: async () => { api.optionCalls += 1; if (api.optionsFail) throw new Error('offline'); return structuredClone(api.options); },
  fetchTeacherPoints: async () => ({ balance: { current: 0, earnedThisMonth: 0, lifetimeEarned: 0 }, pointsLastSeenAt: null, name: 'Amelia' }),
  sendPointsRequest: api.send,
  fetchMyPointsRequests: async () => { api.mineCalls += 1; return api.mine; },
}));
vi.mock('../../api/me.js', () => ({ fetchMyPermissions: async () => api.perms }));
vi.mock('../../components/common/Toast.js', () => ({ useToast: () => ({ showToast: api.toast }) }));
const { default: RequestPointsPage } = await import('../../pages/rewards/RequestPointsPage.js');
const { clearDraft } = await import('../../pages/rewards/requestForm.js');

const LOVE: RequestableRule = {
  id: 'rule-love', icon: 'heart', label: 'Love children', amount: 20, coreValues: [{ id: 'cv-1', name: 'Kindness', icon: 'hand-heart' }],
  forColleague: true, forSelf: false, requestLimit: 1, selfRequestLimit: null,
};
const HELP: RequestableRule = {
  id: 'rule-help', icon: 'star', label: 'Helped a colleague', amount: 10, coreValues: [], forColleague: true, forSelf: false, requestLimit: 1, selfRequestLimit: null,
};
const OPTIONS = (): RequestOptions => ({
  rules: [HELP, LOVE],
  colleagues: [
    { teacherId: 't-ai', name: 'Nurul Aisyah', branch: 'Bangsar', blocked: null },
    { teacherId: 't-ai2', name: 'Nurul Aisyah', branch: 'Cheras', blocked: null },
    { teacherId: 't-ravi', name: 'Ravi', blocked: null },
    { teacherId: 't-siti', name: 'Siti', blocked: 'canGrant' },
    { teacherId: 't-nora', name: 'Nora', blocked: 'noDecider' },
  ],
  self: { blocked: null },
  askedThisMonth: [{ teacherId: 't-ravi', ruleId: 'rule-love', count: 1 }],
  month: '2026-12',
});
const NOTE = 'Stayed with a crying child at pick-up.';
/** For themselves only; and one for both, each with its own limit (AC-PTS-277). */
const REFLECT: RequestableRule = {
  id: 'rule-reflect', icon: 'study', label: 'Writing reflection', amount: 15, coreValues: [{ id: 'cv-g', name: 'Growth', icon: 'seedling' }],
  forColleague: false, forSelf: true, requestLimit: 1, selfRequestLimit: 4,
};
const WORKSHOP: RequestableRule = {
  id: 'rule-workshop', icon: 'star', label: 'Led a parent workshop', amount: 50, coreValues: [], forColleague: true, forSelf: true, requestLimit: 3, selfRequestLimit: 2,
};
const pdf = (name = 'plan.pdf') => new File(['%PDF-1.4'], name, { type: 'application/pdf' });
/** Picks files through the form's own file input, as the phone's chooser would. */
const addFiles = (...files: File[]) => fireEvent.change(document.querySelector('input[type="file"]')!, { target: { files } });
const whoChoice = (name: 'Myself' | 'A colleague') => within(screen.getByRole('radiogroup', { name: 'Who' })).getByRole('radio', { name });
const CONSENT = 'Only show or name children if parents’ consent allows it.';

function Here() {
  const { pathname, state } = useLocation();
  return <p data-testid="here">{`${pathname} ${useNavigationType()} ${JSON.stringify(state)}`}</p>;
}
function open(path = '/teachers/t-mei/rewards/requests/new') {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={['/teachers/t-mei/rewards/earn', path]} initialIndex={1}>
        <Routes>
          <Route path="/teachers/:id/rewards/requests/new" element={<RequestPointsPage />} />
          <Route path="*" element={<Here />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}
const colleagueBox = () => screen.getByRole('combobox', { name: 'Colleague' });
const ruleBox = () => screen.getByRole('combobox', { name: 'For' });
const noteBox = () => screen.getByRole('textbox', { name: 'What you saw' });
const sendButton = () => screen.getByRole('button', { name: /^(Send nomination|Sending…|Uploading \d+%…|Saving…)$/ }) as HTMLButtonElement;
const colleagueRows = () => within(screen.getByRole('listbox')).getAllByRole('option');
async function pickColleague(text: string) {
  fireEvent.click(await screen.findByRole('combobox', { name: 'Colleague' }));
  fireEvent.mouseDown(colleagueRows().find(o => o.textContent!.startsWith(text))!);
}
const pickRule = (id: string) => fireEvent.change(ruleBox(), { target: { value: id } });
const type = (text: string) => fireEvent.change(noteBox(), { target: { value: text } });
async function fillIn(colleague = 'Nurul AisyahBangsar', rule = 'rule-love', note = NOTE) {
  await pickColleague(colleague);
  pickRule(rule);
  type(note);
}
const scrolled = vi.fn();

beforeEach(() => {
  api.options = OPTIONS();
  api.optionCalls = 0;
  api.optionsFail = false;
  api.send.mockReset();
  api.send.mockImplementation(async () => ({ id: 'req-1' }));
  api.perms = { isAdmin: false, modules: [], views: [] };
  api.toast.mockClear();
  api.mine = [];
  api.mineCalls = 0;
  scrolled.mockClear();
  Element.prototype.scrollIntoView = scrolled;
  // jsdom has no blob addresses: a picked file's tile asks for one.
  URL.createObjectURL = () => 'blob:picked';
  URL.revokeObjectURL = () => {};
  clearDraft('t-mei');
  localStorage.setItem('user', JSON.stringify({ id: 'u-mei', email: 'mei@kindertech.test', name: 'Mei', role: 'USER', teacherId: 't-mei' }));
});
afterEach(() => { vi.useRealTimers(); });

describe('Nominate — filling in the form', () => {
  it('keeps Send off, saying what is missing first — a colleague, then a rule, then what they saw — and turns it on once all three are there (AC-PTS-183)', async () => {
    open();
    await screen.findByRole('combobox', { name: 'Colleague' });
    expect(sendButton().disabled).toBe(true);
    expect(sendButton()).toHaveAccessibleDescription('Choose a colleague.');
    await pickColleague('Nurul AisyahBangsar');
    expect(sendButton()).toHaveAccessibleDescription('Choose an earning rule.');
    pickRule('rule-love');
    expect(sendButton()).toHaveAccessibleDescription('Write what you saw.');
    type('   ');
    expect(sendButton().disabled).toBe(true);
    type(NOTE);
    expect(sendButton().disabled).toBe(false);
    expect(sendButton()).not.toHaveAttribute('aria-describedby');
  });

  it('offers only the rules the server sends, with the rule’s points and core values and nothing to change the points (AC-PTS-183)', async () => {
    open();
    await screen.findByRole('combobox', { name: 'Colleague' });
    expect(within(ruleBox()).getAllByRole('option').map(o => o.textContent)).toEqual(['Choose an earning rule', 'Helped a colleague (10)', 'Love children (20)']);
    pickRule('rule-love');
    expect(screen.getByText('20 points, set by the rule.')).toBeInTheDocument();
    expect(screen.getByText(/Kindness/)).toBeInTheDocument();
    expect(screen.queryByRole('spinbutton')).toBeNull();
    expect(screen.getAllByRole('textbox').map(t => t.getAttribute('aria-label') ?? t.id)).toEqual(['request-note']);
  });

  it('turns For into a search box past 15 rules', async () => {
    api.options.rules = Array.from({ length: 16 }, (_, i) => ({ ...HELP, id: `rule-${i}`, label: `Rule ${String(i).padStart(2, '0')}` }));
    open();
    await screen.findByRole('combobox', { name: 'Colleague' });
    expect(ruleBox().tagName).toBe('INPUT');
  });

  it('lists the colleagues who can be asked for first and those nobody can approve for last, off, with why; two of one name show their branch (AC-PTS-184)', async () => {
    open();
    fireEvent.click(await screen.findByRole('combobox', { name: 'Colleague' }));
    expect(colleagueRows().map(o => [o.textContent, o.getAttribute('aria-disabled')])).toEqual([
      ['Nurul AisyahBangsar', null], ['Nurul AisyahCheras', null], ['Ravi', null], ['SitiYou can grant them points yourself', null],
      ['NoraNo one can approve points for them yet', 'true'],
    ]);
    fireEvent.mouseDown(colleagueRows()[4]);
    expect(colleagueBox()).toHaveValue('');
    fireEvent.mouseDown(colleagueRows()[1]);
    expect(colleagueBox()).toHaveValue('Nurul Aisyah — Cheras');
  });

  it('says a manager may grant someone points herself, with a link to Grant points when she can open Staff points, and keeps Send off (AC-PTS-190)', async () => {
    api.perms = { isAdmin: false, modules: ['HR'], views: ['HR_POINTS_GRANT'] };
    const page = open();
    await fillIn('Siti');
    expect(colleagueBox()).toHaveAccessibleDescription('You can grant Siti points yourself. Grant points');
    expect(screen.getByRole('link', { name: 'Grant points' })).toHaveAttribute('href', '/hr/points/t-siti');
    expect(sendButton().disabled).toBe(true);
    page.unmount();
    clearDraft('t-mei');
    api.perms = { isAdmin: false, modules: [], views: [] };
    open();
    await fillIn('Siti');
    expect(colleagueBox()).toHaveAccessibleDescription('You can grant Siti points yourself, in Staff points.');
    expect(screen.queryByRole('link', { name: 'Grant points' })).toBeNull();
    expect(sendButton().disabled).toBe(true);
  });

  it('with a limit of 1, says that colleague was already nominated under the rule in the server’s month, keeps the rule in the list off, keeps Send off, and lets another rule be sent (AC-PTS-191)', async () => {
    api.options.month = '2027-01';
    open();
    await screen.findByRole('combobox', { name: 'Colleague' });
    pickRule('rule-love');
    await pickColleague('Ravi');
    type(NOTE);
    expect(ruleBox()).toHaveAccessibleDescription('You’ve already nominated Ravi under “Love children” in January. You can nominate again in February.');
    // A fact about the choice, not a mistake: not red, not announced.
    expect(ruleBox()).not.toHaveAttribute('aria-invalid');
    expect(screen.queryByRole('alert')).toBeNull();
    expect(within(ruleBox()).getAllByRole('option').map(o => [o.textContent, (o as HTMLOptionElement).disabled])).toEqual([
      ['Choose an earning rule', false], ['Helped a colleague (10)', false], ['Love children (20) · nominated this month', true],
    ]);
    expect(sendButton().disabled).toBe(true);
    expect(sendButton()).not.toHaveAttribute('aria-describedby');
    pickRule('rule-help');
    expect(ruleBox()).toHaveAccessibleDescription('10 points, set by the rule.');
    expect(sendButton().disabled).toBe(false);
  });

  it('says how many more times she can nominate that colleague under a limit above 1 once some is used — and nothing before any is used (AC-PTS-257)', async () => {
    api.options.rules = [HELP, { ...LOVE, requestLimit: 10 }];
    api.options.askedThisMonth = [{ teacherId: 't-ravi', ruleId: 'rule-love', count: 3 }];
    open();
    await fillIn('Ravi');
    expect(screen.getByText('You can nominate Ravi 7 more times this month under this rule.')).toBeInTheDocument();
    expect(ruleBox()).toHaveAccessibleDescription(/20 points, set by the rule..*You can nominate Ravi 7 more times this month under this rule.$/);
    expect(sendButton().disabled).toBe(false);
    await pickColleague('Nurul AisyahBangsar');
    expect(screen.queryByText(/more times? this month/)).toBeNull();
    expect(sendButton().disabled).toBe(false);
  });

  it('at a limit above 1, says she nominated them 10 times, the most the rule allows, keeps the rule off in the list, and keeps Send off (AC-PTS-250, 257)', async () => {
    api.options.rules = [HELP, { ...LOVE, requestLimit: 10 }];
    api.options.askedThisMonth = [{ teacherId: 't-ravi', ruleId: 'rule-love', count: 10 }];
    open();
    await screen.findByRole('combobox', { name: 'Colleague' });
    pickRule('rule-love');
    await pickColleague('Ravi');
    type(NOTE);
    expect(ruleBox()).toHaveAccessibleDescription('You’ve nominated Ravi under “Love children” 10 times in December, the most this rule allows. You can nominate again in January.');
    expect(within(ruleBox()).getAllByRole('option')[2]).toHaveTextContent('Love children (20) · nominated 10 of 10 this month');
    expect((within(ruleBox()).getAllByRole('option')[2] as HTMLOptionElement).disabled).toBe(true);
    expect(screen.queryByText(/more times? this month/)).toBeNull();
    expect(sendButton().disabled).toBe(true);
  });

  it('over a limit lowered below how often she nominated, says how many and what the rule now allows, and lists it as “nominated 5, limit 3” (AC-PTS-256)', async () => {
    api.options.rules = [HELP, { ...LOVE, requestLimit: 3 }];
    api.options.askedThisMonth = [{ teacherId: 't-ravi', ruleId: 'rule-love', count: 5 }];
    open();
    await screen.findByRole('combobox', { name: 'Colleague' });
    pickRule('rule-love');
    await pickColleague('Ravi');
    expect(ruleBox()).toHaveAccessibleDescription('You’ve nominated Ravi under “Love children” 5 times in December; this rule now allows 3. You can nominate again in January.');
    expect(within(ruleBox()).getAllByRole('option')[2]).toHaveTextContent('Love children (20) · nominated 5, limit 3');
    expect(sendButton().disabled).toBe(true);
  });

  it('with no limit, shows no count and no limit line however often she nominated, and lets her send (AC-PTS-257)', async () => {
    api.options.rules = [HELP, { ...LOVE, requestLimit: null }];
    api.options.askedThisMonth = [{ teacherId: 't-ravi', ruleId: 'rule-love', count: 40 }];
    open();
    await fillIn('Ravi');
    expect(ruleBox()).toHaveAccessibleDescription(/^20 points, set by the rule./);
    expect(document.body.textContent).not.toMatch(/more times? this month|You’ve nominated|already nominated/);
    expect(within(ruleBox()).getAllByRole('option')[2]).toHaveTextContent(/^Love children \(20\)$/);
    expect(sendButton().disabled).toBe(false);
  });

  it('keeps every letter typed past 500, says how many there are, and keeps Send off; exactly 500 can be sent', async () => {
    open();
    await fillIn('Ravi', 'rule-help', 'x'.repeat(501));
    expect(noteBox()).toHaveValue('x'.repeat(501));
    expect(noteBox()).toHaveAccessibleDescription('Use 500 characters or fewer. This has 501.');
    expect(noteBox()).toHaveAttribute('aria-invalid', 'true');
    expect(sendButton().disabled).toBe(true);
    type('x'.repeat(500));
    expect(sendButton().disabled).toBe(false);
  });

  // The user, 2026-12-23, of the lines under the form: "remove this", then "please don't use this kind of description".
  // The rules hold elsewhere — the receiver still sees "Nominated by", the approver keeps the Incident Log reminder.
  it('shows no line under what they saw — no hint about what to write — and doesn’t say who will see it was suggested or point to the Incident Log (BR-PTS-180, 181, 261; AC-PTS-195, 293)', async () => {
    open();
    await screen.findByRole('combobox', { name: 'Colleague' });
    expect(noteBox()).not.toHaveAttribute('aria-describedby');
    expect(document.body.textContent).not.toMatch(/Describe what|isn’t a reason|Don’t name a child/);
    // No file limits before a file breaks one, and no consent line before a file is added (BR-PTS-232).
    expect(document.body.textContent).not.toMatch(/MB|seconds|consent/);
    const neither = () => {
      expect(screen.queryByText(/If it’s approved|will see that you suggested it/)).toBeNull();
      expect(screen.queryByText(/About a child’s safety/)).toBeNull();
      expect(screen.queryByRole('link', { name: 'Incident Log' })).toBeNull();
      expect(document.querySelector('a[href$="/incidents/new"]')).toBeNull();
    };
    neither();
    await pickColleague('Ravi');
    neither();
  });
});

describe('Nominate — sending', () => {
  it('sends the colleague, the rule and the words without spaces around them, says “Nomination sent” and opens My nominations in place of the form', async () => {
    open();
    await fillIn('Nurul AisyahBangsar', 'rule-love', `  ${NOTE}\n`);
    fireEvent.click(sendButton());
    await waitFor(() => expect(screen.getByTestId('here').textContent).toBe('/teachers/t-mei/rewards/requests REPLACE {"sent":true}'));
    expect(api.send.mock.calls).toEqual([['t-mei', { teacherId: 't-ai', ruleId: 'rule-love', note: NOTE }, [], undefined]]);
    expect(api.toast.mock.calls).toEqual([['Nomination sent']]);
  });

  it('starts empty the next time once sent, but keeps what was typed when the form was left without sending', async () => {
    const first = open();
    await fillIn();
    first.unmount();
    const second = open();
    await screen.findByRole('combobox', { name: 'Colleague' });
    expect([colleagueBox(), ruleBox(), noteBox()].map(b => (b as HTMLInputElement).value)).toEqual(['Nurul Aisyah — Bangsar', 'rule-love', NOTE]);
    fireEvent.click(sendButton());
    await screen.findByTestId('here');
    second.unmount();
    open();
    await screen.findByRole('combobox', { name: 'Colleague' });
    expect([colleagueBox(), ruleBox(), noteBox()].map(b => (b as HTMLInputElement).value)).toEqual(['', '', '']);
  });

  it('drops a kept colleague or rule that can no longer be picked, keeps the words, and says what to choose', async () => {
    const first = open();
    await fillIn();
    first.unmount();
    api.options.rules = [HELP];
    api.options.colleagues[0].blocked = 'noDecider';
    open();
    await screen.findByRole('combobox', { name: 'Colleague' });
    expect([colleagueBox(), ruleBox(), noteBox()].map(b => (b as HTMLInputElement).value)).toEqual(['', '', NOTE]);
    expect(sendButton()).toHaveAccessibleDescription('Choose a colleague.');
  });

  it('says “Sending…”, takes nothing more while it sends, and sends once however often Send is pressed', async () => {
    let answer: (v: { id: string }) => void = () => {};
    api.send.mockImplementation(() => new Promise(r => { answer = r; }));
    open();
    await fillIn();
    fireEvent.click(sendButton());
    fireEvent.click(sendButton());
    expect(sendButton()).toHaveTextContent('Sending…');
    expect(noteBox()).toBeDisabled();
    expect(api.send).toHaveBeenCalledTimes(1);
    await act(async () => { answer({ id: 'req-1' }); });
    await screen.findByTestId('here');
  });

  it('says it couldn’t confirm the nomination, and to check My nominations, when no answer came — keeping everything typed', async () => {
    api.send.mockRejectedValue(new Error('offline'));
    open();
    await fillIn();
    fireEvent.click(sendButton());
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toBe('We couldn’t confirm the nomination. Check My nominations before you send it again.');
    expect(within(alert).getByRole('link', { name: 'My nominations' })).toHaveAttribute('href', '/teachers/t-mei/rewards/requests');
    expect(noteBox()).toHaveValue(NOTE);
    expect(sendButton().disabled).toBe(false);
    expect(api.toast).not.toHaveBeenCalled();
  });

  it('says a refusal it has no place for above Send', async () => {
    api.send.mockRejectedValue(new ApiError('Validation error', 400));
    open();
    await fillIn();
    fireEvent.click(sendButton());
    expect((await screen.findByRole('alert')).textContent).toBe('Validation error');
  });
});

describe('Nominate — each refusal at its field', () => {
  const refuse = (code: string) => api.send.mockRejectedValue(new ApiError('Refused', 409, code));

  it('sends a manager who may grant that colleague herself to Grant points, focusing the link, and reads the colleagues again (AC-PTS-190)', async () => {
    api.perms = { isAdmin: false, modules: ['HR'], views: ['HR_SEE_ALL_STAFF'] };
    refuse('CAN_GRANT');
    open();
    await fillIn();
    fireEvent.click(sendButton());
    const link = await screen.findByRole('link', { name: 'Grant points' });
    expect(link).toHaveAttribute('href', '/hr/points/t-ai');
    await waitFor(() => expect(document.activeElement).toBe(link));
    expect(api.optionCalls).toBe(2);
    expect(sendButton().disabled).toBe(true);
  });

  it('says nobody can approve for that colleague, at the colleague, until another is picked', async () => {
    refuse('NO_DECIDER');
    open();
    await fillIn();
    fireEvent.click(sendButton());
    await waitFor(() => expect(colleagueBox()).toHaveAccessibleDescription('No one can approve points for Nurul Aisyah yet. Choose someone else.'));
    expect(colleagueBox()).toHaveAttribute('aria-invalid', 'true');
    expect(scrolled).toHaveBeenCalled();
    expect(sendButton().disabled).toBe(true);
    await pickColleague('Ravi');
    expect(colleagueBox()).not.toHaveAttribute('aria-invalid');
    expect(colleagueBox()).not.toHaveAttribute('aria-describedby');
  });

  it('empties the colleague who has left and says so', async () => {
    refuse('COLLEAGUE_GONE');
    open();
    await fillIn();
    fireEvent.click(sendButton());
    await waitFor(() => expect(colleagueBox()).toHaveAccessibleDescription('Nurul Aisyah has left. Choose another colleague.'));
    expect(colleagueBox()).toHaveValue('');
    expect(noteBox()).toHaveValue(NOTE);
    expect(scrolled).toHaveBeenCalled();
  });

  it('empties a rule that no longer allows nominations, says so by its name, and puts the focus on For', async () => {
    refuse('RULE_OFF');
    open();
    await fillIn();
    fireEvent.click(sendButton());
    await waitFor(() => expect(ruleBox()).toHaveAccessibleDescription('“Love children” no longer allows nominations. Choose another rule.'));
    expect(ruleBox()).toHaveValue('');
    expect(document.activeElement).toBe(ruleBox());
  });

  it('says the limit was reached, worded from the refusal’s numbers, at For, until the colleague or the rule changes (AC-PTS-191, 250)', async () => {
    api.send.mockRejectedValue(new ApiError('Refused', 409, 'REQUEST_LIMIT', { code: 'REQUEST_LIMIT', message: 'Refused', limit: 2, count: 2, month: '2026-12' }));
    open();
    await fillIn();
    fireEvent.click(sendButton());
    await waitFor(() => expect(ruleBox()).toHaveAccessibleDescription('You’ve nominated Nurul Aisyah under “Love children” 2 times in December, the most this rule allows. You can nominate again in January.'));
    expect(ruleBox()).toHaveAttribute('aria-invalid', 'true');
    expect(document.activeElement).toBe(ruleBox());
    expect(sendButton().disabled).toBe(true);
    await pickColleague('Nurul AisyahCheras');
    expect(ruleBox()).not.toHaveAttribute('aria-invalid');
    expect(sendButton().disabled).toBe(false);
    fireEvent.click(sendButton());
    await waitFor(() => expect(ruleBox()).toHaveAttribute('aria-invalid', 'true'));
    pickRule('rule-help');
    expect(ruleBox()).not.toHaveAttribute('aria-invalid');
  });

  it('says the server’s own words for a limit refusal that came without its numbers', async () => {
    api.send.mockRejectedValue(new ApiError('You’ve already nominated Nurul under “Love children” in December. You can nominate again in January.', 409, 'REQUEST_LIMIT'));
    open();
    await fillIn();
    fireEvent.click(sendButton());
    await waitFor(() => expect(ruleBox()).toHaveAccessibleDescription('You’ve already nominated Nurul under “Love children” in December. You can nominate again in January.'));
    expect(sendButton().disabled).toBe(true);
  });
});

describe('Nominate — Myself or a colleague (ADR 0055; BR-PTS-243, 246, 247, 255)', () => {
  it('starts on A colleague with Myself on screen but off, saying why, when no rule allows nominating yourself (AC-PTS-278)', async () => {
    open();
    await screen.findByRole('combobox', { name: 'Colleague' });
    expect(whoChoice('A colleague')).toHaveAttribute('aria-checked', 'true');
    expect(whoChoice('Myself')).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByRole('group', { name: 'Who' })).toHaveAccessibleDescription('No earning rule allows nominating yourself yet.');
    fireEvent.click(whoChoice('Myself'));
    expect(whoChoice('A colleague')).toHaveAttribute('aria-checked', 'true');
  });

  it('opens on Myself when only nominating yourself is allowed: no Colleague field, “What you did”, only those rules, and it sends them as the person (AC-PTS-278, 287)', async () => {
    api.options.rules = [REFLECT];
    open();
    await screen.findByRole('combobox', { name: 'For' });
    expect(whoChoice('Myself')).toHaveAttribute('aria-checked', 'true');
    expect(whoChoice('A colleague')).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByRole('group', { name: 'Who' })).toHaveAccessibleDescription('No earning rule allows nominating a colleague yet.');
    expect(screen.queryByRole('combobox', { name: 'Colleague' })).toBeNull();
    expect(within(ruleBox()).getAllByRole('option').map(o => o.textContent)).toEqual(['Choose an earning rule', 'Writing reflection (15)']);
    expect(sendButton()).toHaveAccessibleDescription('Choose an earning rule.');
    pickRule('rule-reflect');
    expect(ruleBox()).toHaveAccessibleDescription(/^15 points, set by the rule\./);
    const did = screen.getByRole('textbox', { name: 'What you did' });
    expect(did).not.toHaveAttribute('aria-describedby');
    expect(sendButton()).toHaveAccessibleDescription('Write what you did.');
    fireEvent.change(did, { target: { value: ' Wrote up the reading corner. ' } });
    expect(sendButton().disabled).toBe(false);
    fireEvent.click(sendButton());
    await waitFor(() => expect(api.send.mock.calls).toEqual([['t-mei', { teacherId: 't-mei', ruleId: 'rule-reflect', note: 'Wrote up the reading corner.' }, [], undefined]]));
  });

  it('lists only the rules for the Who chosen, and keeps the words and the colleague when switching back and forth', async () => {
    api.options.rules = [HELP, REFLECT, WORKSHOP];
    open();
    await pickColleague('Ravi');
    type(NOTE);
    expect(within(ruleBox()).getAllByRole('option').map(o => o.textContent)).toEqual(['Choose an earning rule', 'Helped a colleague (10)', 'Led a parent workshop (50)']);
    fireEvent.click(whoChoice('Myself'));
    expect(within(ruleBox()).getAllByRole('option').map(o => o.textContent)).toEqual(['Choose an earning rule', 'Writing reflection (15)', 'Led a parent workshop (50)']);
    expect(screen.getByRole('textbox', { name: 'What you did' })).toHaveValue(NOTE);
    fireEvent.click(whoChoice('A colleague'));
    expect(colleagueBox()).toHaveValue('Ravi');
    expect(noteBox()).toHaveValue(NOTE);
  });

  /** The words box, “What you saw” for a colleague or “What you did” for yourself. */
  const words = () => screen.getByRole('textbox', { name: /^What you (saw|did)$/ });

  it('clears a rule picked for a colleague when switching to Myself — not offered there, no red line, Send off, the words kept — and brings it back on switching back, unless another rule was picked (AC-PTS-287)', async () => {
    api.options.rules = [HELP, REFLECT, WORKSHOP];
    open();
    await fillIn('Ravi', 'rule-help');
    fireEvent.click(whoChoice('Myself'));
    // Not usable for yourself, so not there at all: an empty box, nothing red.
    expect(ruleBox()).toHaveValue('');
    expect(ruleBox()).not.toHaveAttribute('aria-invalid');
    expect(ruleBox()).not.toHaveAccessibleDescription(/can’t be used/);
    expect(screen.queryByText(/can’t be used to nominate yourself/)).toBeNull();
    expect(within(ruleBox()).getAllByRole('option').map(o => o.textContent)).toEqual(['Choose an earning rule', 'Writing reflection (15)', 'Led a parent workshop (50)']);
    expect(words()).toHaveValue(NOTE);
    expect(sendButton().disabled).toBe(true);
    // Back to the colleague: the rule they had picked comes back, ready to send.
    fireEvent.click(whoChoice('A colleague'));
    expect(ruleBox()).toHaveValue('rule-help');
    expect(colleagueBox()).toHaveValue('Ravi');
    expect(sendButton().disabled).toBe(false);
    // Picking another rule on Myself forgets it: switching back keeps the one picked.
    fireEvent.click(whoChoice('Myself'));
    pickRule('rule-workshop');
    expect(sendButton().disabled).toBe(false);
    fireEvent.click(whoChoice('A colleague'));
    expect(ruleBox()).toHaveValue('rule-workshop');
    expect(words()).toHaveValue(NOTE);
  });

  it('clears a rule only for yourself on switching to A colleague, and brings it back on Myself — until another rule is picked (AC-PTS-287)', async () => {
    api.options.rules = [HELP, REFLECT, WORKSHOP];
    open();
    await screen.findByRole('combobox', { name: 'Colleague' });
    fireEvent.click(whoChoice('Myself'));
    pickRule('rule-reflect');
    fireEvent.change(words(), { target: { value: NOTE } });
    fireEvent.click(whoChoice('A colleague'));
    expect(ruleBox()).toHaveValue('');
    expect(ruleBox()).not.toHaveAttribute('aria-invalid');
    expect(within(ruleBox()).queryByRole('option', { name: 'Writing reflection (15)' })).toBeNull();
    fireEvent.click(whoChoice('Myself'));
    expect(ruleBox()).toHaveValue('rule-reflect');
    expect(sendButton().disabled).toBe(false);
    fireEvent.click(whoChoice('A colleague'));
    pickRule('rule-help');
    fireEvent.click(whoChoice('Myself'));
    expect(ruleBox()).toHaveValue('');
  });

  it('doesn’t let a red line under the hidden Colleague field hold Send off on Myself', async () => {
    api.options.rules = [WORKSHOP];
    api.send.mockRejectedValueOnce(new ApiError('Refused', 409, 'NO_DECIDER'));
    open();
    await fillIn('Nurul AisyahBangsar', 'rule-workshop');
    fireEvent.click(sendButton());
    await waitFor(() => expect(colleagueBox()).toHaveAttribute('aria-invalid', 'true'));
    expect(sendButton().disabled).toBe(true);
    fireEvent.click(whoChoice('Myself'));
    expect(screen.queryByRole('combobox', { name: 'Colleague' })).toBeNull();
    expect(sendButton().disabled).toBe(false);
    fireEvent.click(sendButton());
    await waitFor(() => expect(api.send.mock.calls[1]).toEqual(['t-mei', { teacherId: 't-mei', ruleId: 'rule-workshop', note: NOTE }, [], undefined]));
  });

  it('says nobody can decide points for you, under Who, when the server refuses a nomination for yourself that way — until the choice changes (AC-PTS-282)', async () => {
    api.options.rules = [WORKSHOP];
    api.send.mockRejectedValueOnce(new ApiError('Refused', 409, 'NO_DECIDER'));
    open();
    await screen.findByRole('combobox', { name: 'Colleague' });
    fireEvent.click(whoChoice('Myself'));
    pickRule('rule-workshop');
    fireEvent.change(screen.getByRole('textbox', { name: 'What you did' }), { target: { value: NOTE } });
    fireEvent.click(sendButton());
    const line = await screen.findByRole('alert');
    expect(line).toHaveTextContent('Nobody can decide points for you at the moment.');
    expect(screen.getByRole('group', { name: 'Who' })).toHaveAccessibleDescription('Nobody can decide points for you at the moment.');
    expect(sendButton().disabled).toBe(true);
    fireEvent.click(whoChoice('A colleague'));
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('turns Myself off with the reason when nobody can decide points for them (AC-PTS-282)', async () => {
    api.options.rules = [WORKSHOP];
    api.options.self = { blocked: 'noDecider' };
    open();
    await screen.findByRole('combobox', { name: 'Colleague' });
    expect(whoChoice('Myself')).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByRole('group', { name: 'Who' })).toHaveAccessibleDescription('Nobody can decide points for you at the moment.');
  });

  it('counts the limit for yourself on its own: her own nominations of herself, worded “yourself” (AC-PTS-279, 280)', async () => {
    api.options.rules = [WORKSHOP];
    // Two for herself (her limit 2); one for Ravi (limit 3).
    api.options.askedThisMonth = [{ teacherId: 't-mei', ruleId: 'rule-workshop', count: 2 }, { teacherId: 't-ravi', ruleId: 'rule-workshop', count: 1 }];
    open();
    await fillIn('Ravi', 'rule-workshop');
    expect(ruleBox()).toHaveAccessibleDescription(/You can nominate Ravi 2 more times this month under this rule\.$/);
    expect(sendButton().disabled).toBe(false);
    fireEvent.click(whoChoice('Myself'));
    expect(ruleBox()).toHaveAccessibleDescription('You’ve nominated yourself under “Led a parent workshop” 2 times in December, the most this rule allows. You can nominate again in January.');
    expect(within(ruleBox()).getAllByRole('option')[1]).toHaveTextContent('Led a parent workshop (50) · nominated 2 of 2 this month');
    expect(sendButton().disabled).toBe(true);
  });
});

describe('Nominate — photos, a video or a document (ADR 0054; BR-PTS-228 to 232)', () => {
  it('sends without files, and once a document is added shows its tile and the one consent line, and sends it with the words (AC-PTS-264, 267, 289)', async () => {
    open();
    await fillIn();
    expect(screen.getByRole('button', { name: 'Add photos, a video or a document' })).toBeInTheDocument();
    expect(screen.queryByText(CONSENT)).toBeNull();
    const file = pdf();
    addFiles(file);
    expect(await screen.findByRole('button', { name: 'Open “plan.pdf”' })).toBeInTheDocument();
    expect(screen.getByText(CONSENT)).toBeInTheDocument();
    fireEvent.click(sendButton());
    await waitFor(() => expect(api.send).toHaveBeenCalledTimes(1));
    const [, body, files, onProgress] = api.send.mock.calls[0];
    expect([body, files]).toEqual([{ teacherId: 't-ai', ruleId: 'rule-love', note: NOTE }, [file]]);
    expect(typeof onProgress).toBe('function');
  });

  it('keeps Send off with the reason when files are added but nothing is written (AC-PTS-264)', async () => {
    open();
    await pickColleague('Ravi');
    pickRule('rule-help');
    addFiles(pdf());
    await screen.findByRole('button', { name: 'Open “plan.pdf”' });
    expect(sendButton().disabled).toBe(true);
    expect(sendButton()).toHaveAccessibleDescription('Write what you saw.');
  });

  it('refuses a Word file at once, with the reason, keeping the other files and the words (AC-PTS-265)', async () => {
    open();
    await fillIn();
    addFiles(pdf(), new File(['x'], 'notes.docx', { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }));
    expect((await screen.findByRole('alert')).textContent).toMatch(/^“notes\.docx” isn’t a photo, video or PDF\./);
    expect(await screen.findByRole('button', { name: 'Open “plan.pdf”' })).toBeInTheDocument();
    expect(noteBox()).toHaveValue(NOTE);
    expect(api.send).not.toHaveBeenCalled();
  });

  it('says why under the files when the server refuses them — its own words when nothing looks wrong here — keeping everything, until the files change (AC-PTS-266)', async () => {
    api.send.mockRejectedValueOnce(new ApiError('A file couldn’t be read.', 400, 'FILE_PROBLEM'));
    open();
    await fillIn();
    addFiles(pdf());
    await screen.findByRole('button', { name: 'Open “plan.pdf”' });
    fireEvent.click(sendButton());
    await waitFor(() => expect(screen.getByRole('group', { name: /^Attachments/ })).toHaveAccessibleDescription('A file couldn’t be read.'));
    expect(screen.getByRole('alert')).toHaveTextContent('A file couldn’t be read.');
    expect(sendButton().disabled).toBe(true);
    expect(noteBox()).toHaveValue(NOTE);
    expect(api.optionCalls).toBe(1); // a file problem is no reason to read the colleagues again
    fireEvent.click(screen.getByRole('button', { name: 'Remove document 1' }));
    expect(screen.queryByRole('alert')).toBeNull();
    expect(sendButton().disabled).toBe(false);
  });

  it('says the files are too big to send when the host in front of the server refuses their size', async () => {
    api.send.mockRejectedValueOnce(new ApiError('Request Entity Too Large', 413));
    open();
    await fillIn();
    addFiles(pdf());
    await screen.findByRole('button', { name: 'Open “plan.pdf”' });
    fireEvent.click(sendButton());
    expect((await screen.findByRole('alert')).textContent).toBe('The files are too big to send. Use a shorter video.');
    expect(sendButton().disabled).toBe(true);
  });
});

describe('Nominate — someone else, and loading', () => {
  it('tells anyone but the owner that only she can use it, and asks the server for no colleagues — the preview included', async () => {
    localStorage.setItem('user', JSON.stringify({ id: 'u-hr', email: 'hr@kindertech.test', name: 'HR', role: 'USER', teacherId: 't-hr' }));
    const page = open();
    expect(await screen.findByText('Only Amelia can use this.')).toBeInTheDocument();
    page.unmount();
    localStorage.setItem('user', JSON.stringify({ id: 'u-mei', email: 'mei@kindertech.test', name: 'Mei', role: 'USER', teacherId: 't-mei' }));
    open('/teachers/t-mei/rewards/requests/new?preview=1');
    expect(await screen.findByText('Only Amelia can use this.')).toBeInTheDocument();
    expect(screen.queryByRole('combobox')).toBeNull();
    expect(api.optionCalls).toBe(0);
  });

  it('says it couldn’t load the colleagues and rules, with Retry', async () => {
    api.optionsFail = true;
    open();
    expect((await screen.findByRole('alert')).textContent).toContain('Couldn’t load the colleagues and rules.');
    api.optionsFail = false;
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByRole('combobox', { name: 'Colleague' })).toBeInTheDocument();
  });
});

describe('Nominate — the way to My nominations (moved from How to earn; user, 2026-12-24)', () => {
  const myNominations = () => screen.findByRole('link', { name: /^My nominations/ });

  it('opens with a “My nominations” row above the form for the owner, saying how many still wait — counting only waiting ones — and no count when none waits', async () => {
    api.mine = [{ id: 'q1', status: 'WAITING' }, { id: 'q2', status: 'WAITING' }, { id: 'q3', status: 'APPROVED' }, { id: 'q4', status: 'DECLINED' }];
    const first = open();
    const row = await myNominations();
    expect(row.getAttribute('href')).toBe('/teachers/t-mei/rewards/requests');
    await waitFor(() => expect(row.textContent).toBe('My nominations2 waiting'));
    expect(row.compareDocumentPosition(await screen.findByRole('combobox', { name: 'Colleague' })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    first.unmount();

    api.mine = [{ id: 'q3', status: 'APPROVED' }];
    open();
    const none = await myNominations();
    await waitFor(() => expect(api.mineCalls).toBe(2));
    expect(none.textContent).toBe('My nominations');
  });

  it('shows no My nominations row to anyone but the owner, and asks for nobody’s nominations', async () => {
    localStorage.setItem('user', JSON.stringify({ id: 'u-boss', email: 'boss@kindertech.test', name: 'Boss', role: 'USER', teacherId: 't-boss' }));
    open();
    expect(await screen.findByText('Only Amelia can use this.')).toBeTruthy();
    expect(screen.queryByRole('link', { name: /My nominations/ })).toBeNull();
    expect(api.mineCalls).toBe(0);
  });
});
