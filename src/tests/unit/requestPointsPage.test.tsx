import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation, useNavigationType } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ApiError } from '../../api/client.js';
import type { RequestOptions } from '../../api/points.js';

// Staff app → How to earn → Request points for a colleague (ADR 0045 piece 5, ADR 0049; points-rewards.md BR-PTS-165 to 167,
// 180, 181, 220 to 225; AC-PTS-183, 184, 190, 191, 195, 250, 256, 257 — the form's half; UI-CONVENTIONS §5 "Points requests for a colleague"). The page
// renders for real; only the points and permission requests are faked, and the fake server refuses with the real one's
// codes. jsdom has no scrollIntoView: it is faked and watched.

const api = vi.hoisted(() => ({
  options: null as unknown as RequestOptions,
  optionCalls: 0,
  optionsFail: false,
  send: vi.fn(async (_teacherId: string, _body: unknown): Promise<{ id: string }> => ({ id: 'req-1' })),
  perms: { isAdmin: false, modules: [] as string[], views: [] as string[] },
  toast: vi.fn((_message: string, _type?: string) => {}),
}));
vi.mock('../../api/points.js', async importOriginal => ({
  ...(await importOriginal<typeof import('../../api/points.js')>()),
  fetchRequestOptions: async () => { api.optionCalls += 1; if (api.optionsFail) throw new Error('offline'); return structuredClone(api.options); },
  fetchTeacherPoints: async () => ({ balance: { current: 0, earnedThisMonth: 0, lifetimeEarned: 0 }, pointsLastSeenAt: null, name: 'Amelia' }),
  sendPointsRequest: api.send,
}));
vi.mock('../../api/me.js', () => ({ fetchMyPermissions: async () => api.perms }));
vi.mock('../../components/common/Toast.js', () => ({ useToast: () => ({ showToast: api.toast }) }));
const { default: RequestPointsPage } = await import('../../pages/rewards/RequestPointsPage.js');
const { clearDraft } = await import('../../pages/rewards/requestForm.js');

const LOVE = { id: 'rule-love', icon: 'heart', label: 'Love children', amount: 20, coreValues: [{ id: 'cv-1', name: 'Kindness' }], requestLimit: 1 as number | null };
const HELP = { id: 'rule-help', icon: 'star', label: 'Helped a colleague', amount: 10, coreValues: [], requestLimit: 1 as number | null };
const OPTIONS = (): RequestOptions => ({
  rules: [HELP, LOVE],
  colleagues: [
    { teacherId: 't-ai', name: 'Nurul Aisyah', branch: 'Bangsar', blocked: null },
    { teacherId: 't-ai2', name: 'Nurul Aisyah', branch: 'Cheras', blocked: null },
    { teacherId: 't-ravi', name: 'Ravi', blocked: null },
    { teacherId: 't-siti', name: 'Siti', blocked: 'canGrant' },
    { teacherId: 't-nora', name: 'Nora', blocked: 'noDecider' },
  ],
  askedThisMonth: [{ teacherId: 't-ravi', ruleId: 'rule-love', count: 1 }],
  month: '2026-12',
});
const NOTE = 'Stayed with a crying child at pick-up.';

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
const sendButton = () => screen.getByRole('button', { name: /^(Send request|Sending…)$/ }) as HTMLButtonElement;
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
  scrolled.mockClear();
  Element.prototype.scrollIntoView = scrolled;
  clearDraft('t-mei');
  localStorage.setItem('user', JSON.stringify({ id: 'u-mei', email: 'mei@kindertech.test', name: 'Mei', role: 'USER', teacherId: 't-mei' }));
});
afterEach(() => { vi.useRealTimers(); });

describe('Request points — filling in the form', () => {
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

  it('with a limit of 1, says it was already asked for that colleague under the rule in the server’s month, keeps the rule in the list off, keeps Send off, and lets another rule be sent (AC-PTS-191)', async () => {
    api.options.month = '2027-01';
    open();
    await screen.findByRole('combobox', { name: 'Colleague' });
    pickRule('rule-love');
    await pickColleague('Ravi');
    type(NOTE);
    expect(ruleBox()).toHaveAccessibleDescription('You’ve already asked for Ravi under “Love children” in January. You can ask again in February.');
    // A fact about the choice, not a mistake: not red, not announced.
    expect(ruleBox()).not.toHaveAttribute('aria-invalid');
    expect(screen.queryByRole('alert')).toBeNull();
    expect(within(ruleBox()).getAllByRole('option').map(o => [o.textContent, (o as HTMLOptionElement).disabled])).toEqual([
      ['Choose an earning rule', false], ['Helped a colleague (10)', false], ['Love children (20) · asked this month', true],
    ]);
    expect(sendButton().disabled).toBe(true);
    expect(sendButton()).not.toHaveAttribute('aria-describedby');
    pickRule('rule-help');
    expect(ruleBox()).toHaveAccessibleDescription('10 points, set by the rule.');
    expect(sendButton().disabled).toBe(false);
  });

  it('says how many more times she can ask for that colleague under a limit above 1 once some is used — and nothing before any is used (AC-PTS-257)', async () => {
    api.options.rules = [HELP, { ...LOVE, requestLimit: 10 }];
    api.options.askedThisMonth = [{ teacherId: 't-ravi', ruleId: 'rule-love', count: 3 }];
    open();
    await fillIn('Ravi');
    expect(screen.getByText('You can ask 7 more times this month for Ravi under this rule.')).toBeInTheDocument();
    expect(ruleBox()).toHaveAccessibleDescription(/20 points, set by the rule..*You can ask 7 more times this month for Ravi under this rule.$/);
    expect(sendButton().disabled).toBe(false);
    await pickColleague('Nurul AisyahBangsar');
    expect(screen.queryByText(/more times? this month/)).toBeNull();
    expect(sendButton().disabled).toBe(false);
  });

  it('at a limit above 1, says she asked 10 times, the most the rule allows, keeps the rule off in the list, and keeps Send off (AC-PTS-250, 257)', async () => {
    api.options.rules = [HELP, { ...LOVE, requestLimit: 10 }];
    api.options.askedThisMonth = [{ teacherId: 't-ravi', ruleId: 'rule-love', count: 10 }];
    open();
    await screen.findByRole('combobox', { name: 'Colleague' });
    pickRule('rule-love');
    await pickColleague('Ravi');
    type(NOTE);
    expect(ruleBox()).toHaveAccessibleDescription('You’ve asked for Ravi under “Love children” 10 times in December, the most this rule allows. You can ask again in January.');
    expect(within(ruleBox()).getAllByRole('option')[2]).toHaveTextContent('Love children (20) · asked 10 of 10 this month');
    expect((within(ruleBox()).getAllByRole('option')[2] as HTMLOptionElement).disabled).toBe(true);
    expect(screen.queryByText(/more times? this month/)).toBeNull();
    expect(sendButton().disabled).toBe(true);
  });

  it('over a limit lowered below what she asked, says how many she asked and what the rule now allows, and lists it as “asked 5, limit 3” (AC-PTS-256)', async () => {
    api.options.rules = [HELP, { ...LOVE, requestLimit: 3 }];
    api.options.askedThisMonth = [{ teacherId: 't-ravi', ruleId: 'rule-love', count: 5 }];
    open();
    await screen.findByRole('combobox', { name: 'Colleague' });
    pickRule('rule-love');
    await pickColleague('Ravi');
    expect(ruleBox()).toHaveAccessibleDescription('You’ve asked for Ravi under “Love children” 5 times in December; this rule now allows 3. You can ask again in January.');
    expect(within(ruleBox()).getAllByRole('option')[2]).toHaveTextContent('Love children (20) · asked 5, limit 3');
    expect(sendButton().disabled).toBe(true);
  });

  it('with no limit, shows no count and no limit line however often she asked, and lets her send (AC-PTS-257)', async () => {
    api.options.rules = [HELP, { ...LOVE, requestLimit: null }];
    api.options.askedThisMonth = [{ teacherId: 't-ravi', ruleId: 'rule-love', count: 40 }];
    open();
    await fillIn('Ravi');
    expect(ruleBox()).toHaveAccessibleDescription(/^20 points, set by the rule./);
    expect(document.body.textContent).not.toMatch(/more times? this month|You’ve asked|already asked/);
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

  // The user, 2026-12-23, of the two lines under the form: "remove this". The rules hold elsewhere — the receiver still
  // sees "Suggested by", the approver keeps the Incident Log reminder.
  it('shows the hint about what to write, and no longer says who will see it was suggested or points to the Incident Log (BR-PTS-180, 181; AC-PTS-195)', async () => {
    open();
    await screen.findByRole('combobox', { name: 'Colleague' });
    expect(noteBox()).toHaveAccessibleDescription('Describe what your colleague did. Having no incidents, complaints or sick days isn’t a reason. Don’t name a child.');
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

describe('Request points — sending', () => {
  it('sends the colleague, the rule and the words without spaces around them, says “Request sent” and opens My requests in place of the form', async () => {
    open();
    await fillIn('Nurul AisyahBangsar', 'rule-love', `  ${NOTE}\n`);
    fireEvent.click(sendButton());
    await waitFor(() => expect(screen.getByTestId('here').textContent).toBe('/teachers/t-mei/rewards/requests REPLACE {"sent":true}'));
    expect(api.send.mock.calls).toEqual([['t-mei', { teacherId: 't-ai', ruleId: 'rule-love', note: NOTE }]]);
    expect(api.toast.mock.calls).toEqual([['Request sent']]);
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

  it('says it couldn’t confirm the request, and to check My requests, when no answer came — keeping everything typed', async () => {
    api.send.mockRejectedValue(new Error('offline'));
    open();
    await fillIn();
    fireEvent.click(sendButton());
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toBe('We couldn’t confirm the request. Check My requests before you send it again.');
    expect(within(alert).getByRole('link', { name: 'My requests' })).toHaveAttribute('href', '/teachers/t-mei/rewards/requests');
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

describe('Request points — each refusal at its field', () => {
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

  it('empties a rule that can’t be requested any more, says so by its name, and puts the focus on For', async () => {
    refuse('RULE_OFF');
    open();
    await fillIn();
    fireEvent.click(sendButton());
    await waitFor(() => expect(ruleBox()).toHaveAccessibleDescription('“Love children” can’t be requested any more. Choose another rule.'));
    expect(ruleBox()).toHaveValue('');
    expect(document.activeElement).toBe(ruleBox());
  });

  it('says the limit was reached, worded from the refusal’s numbers, at For, until the colleague or the rule changes (AC-PTS-191, 250)', async () => {
    api.send.mockRejectedValue(new ApiError('Refused', 409, 'REQUEST_LIMIT', { code: 'REQUEST_LIMIT', message: 'Refused', limit: 2, count: 2, month: '2026-12' }));
    open();
    await fillIn();
    fireEvent.click(sendButton());
    await waitFor(() => expect(ruleBox()).toHaveAccessibleDescription('You’ve asked for Nurul Aisyah under “Love children” 2 times in December, the most this rule allows. You can ask again in January.'));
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
    api.send.mockRejectedValue(new ApiError('You’ve already asked for Nurul under “Love children” in December. You can ask again in January.', 409, 'REQUEST_LIMIT'));
    open();
    await fillIn();
    fireEvent.click(sendButton());
    await waitFor(() => expect(ruleBox()).toHaveAccessibleDescription('You’ve already asked for Nurul under “Love children” in December. You can ask again in January.'));
    expect(sendButton().disabled).toBe(true);
  });
});

describe('Request points — someone else, and loading', () => {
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
