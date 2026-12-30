import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { ApiError } from '../../api/client.js';
import type { RequestOptions } from '../../api/points.js';
import { HELP, LOVE, NOTE, OPTIONS, REFLECT, STEP_ONE, STEP_TWO, WORKSHOP, openNominate, signInAs } from '../fixtures/nominate.js';

// Staff app → Nominate, step 2 of 2: Nomination details (ADR 0045 piece 5, ADR 0049, 0054, 0055, 0071; points-rewards.md
// BR-PTS-180, 181, 220 to 232, 243 to 245, 261, 282, 286, 290; AC-PTS-183, 190, 191, 195, 250, 256, 257, 264 to 267, 279,
// 282, 289, 293, 327; UI-CONVENTIONS §5 "The form in two steps"). Who and the activity come from step 1 (the draft); here
// she writes what they did, adds evidence and sends. Both pages render for real on their routes; only the points,
// settings and permission requests are faked, and the fake server refuses with the real one's codes.

const api = vi.hoisted(() => ({
  options: null as unknown as RequestOptions,
  optionCalls: 0,
  send: vi.fn(async (_teacherId: string, _body: unknown, _files?: File[], _onProgress?: (f: number) => void): Promise<{ id: string }> => ({ id: 'req-1' })),
  perms: { isAdmin: false, modules: [] as string[], views: [] as string[] },
  toast: vi.fn((_message: string, _type?: string) => {}),
}));
vi.mock('../../api/points.js', async importOriginal => ({
  ...(await importOriginal<typeof import('../../api/points.js')>()),
  fetchRequestOptions: async () => { api.optionCalls += 1; return structuredClone(api.options); },
  fetchTeacherPoints: async () => ({ balance: { current: 0, earnedThisMonth: 0, lifetimeEarned: 0 }, pointsLastSeenAt: null, name: 'Amelia' }),
  sendPointsRequest: api.send,
  fetchMyPointsRequests: async () => [],
}));
vi.mock('../../api/settings.js', async importOriginal => ({
  ...(await importOriginal<typeof import('../../api/settings.js')>()),
  fetchSettings: async () => ({ company_core_values: [{ id: 'cv-g', name: 'Growth' }, { id: 'cv-1', name: 'Kindness' }] }),
}));
vi.mock('../../api/me.js', () => ({ fetchMyPermissions: async () => api.perms }));
vi.mock('../../components/common/Toast.js', () => ({ useToast: () => ({ showToast: api.toast }) }));
const { clearDraft, isJustSent, loadDraft, saveDraft } = await import('../../pages/rewards/requestForm.js');

/** Step 1 done — who and the activity in the draft — and Nomination details opened from it, over step 1 in history. */
function openDetails(pick: { who?: 'self' | 'colleague'; colleague?: string; ruleId?: string; note?: string } = {}, fromStep1 = true) {
  saveDraft('t-mei', { who: pick.who ?? 'colleague', colleague: pick.colleague ?? 't-ai', ruleId: pick.ruleId ?? 'rule-love', note: pick.note ?? '' });
  return openNominate(fromStep1 ? [STEP_ONE, { pathname: STEP_TWO, state: { fromStep1: true, value: null } }] : [STEP_TWO]);
}
const noteBox = () => screen.getByRole('textbox', { name: /^What did .+ do\?$/ });
const type = (text: string) => fireEvent.change(noteBox(), { target: { value: text } });
const sendButton = () => screen.getByRole('button', { name: /^(Send nomination|Sending…|Uploading \d+%…|Saving…)$/ }) as HTMLButtonElement;
const nominee = () => screen.getByRole('region', { name: 'Nominee' });
const changeButton = () => screen.getByRole('button', { name: 'Change' });
const here = () => screen.getByTestId('here').textContent;
const pdf = (name = 'plan.pdf') => new File(['%PDF-1.4'], name, { type: 'application/pdf' });
/** Picks files through the form's own file input, as the phone's chooser would. */
const addFiles = (...files: File[]) => fireEvent.change(document.querySelector('input[type="file"]')!, { target: { files } });
const CONSENT = 'Only show or name children if parents’ consent allows it.';
async function ready() { await screen.findByRole('heading', { level: 1, name: 'Nomination details' }); await screen.findByRole('region', { name: 'Nominee' }); }

beforeEach(() => {
  api.options = OPTIONS();
  api.optionCalls = 0;
  api.send.mockReset();
  api.send.mockImplementation(async () => ({ id: 'req-1' }));
  api.perms = { isAdmin: false, modules: [], views: [] };
  api.toast.mockClear();
  Element.prototype.scrollIntoView = () => {};
  // jsdom has no blob addresses: a picked file's tile asks for one.
  URL.createObjectURL = () => 'blob:picked';
  URL.revokeObjectURL = () => {};
  clearDraft('t-mei');
  signInAs();
});

describe('Nomination details — opening it', () => {
  it('goes back to step 1, in its place, when opened without who and an activity picked — a reload or a link', async () => {
    for (const draft of [null, { who: 'colleague' as const, colleague: 't-ai', ruleId: '', note: NOTE }, { who: 'colleague' as const, colleague: '', ruleId: 'rule-love', note: NOTE }]) {
      clearDraft('t-mei');
      if (draft) saveDraft('t-mei', draft);
      const page = openNominate([STEP_TWO]);
      expect(await screen.findByRole('radiogroup', { name: 'Who' })).toBeInTheDocument();
      expect(screen.queryByRole('heading', { name: 'Nomination details' })).toBeNull();
      page.unmount();
    }
  });

  it('goes back to step 1 too when the colleague in the draft can no longer be nominated — nobody can approve for them now', async () => {
    api.options.colleagues[0].blocked = 'noDecider';
    openDetails({ colleague: 't-ai' }, false);
    expect(await screen.findByRole('radiogroup', { name: 'Who' })).toBeInTheDocument();
  });

  it('shows who and the activity picked — their name, the core value and the points — and asks “What did Nurul Aisyah do?”', async () => {
    openDetails();
    await ready();
    expect(within(nominee()).getByText('Nurul Aisyah')).toBeInTheDocument();
    expect(within(nominee()).getByText('Nominee')).toBeInTheDocument();
    expect(within(nominee()).getByText('Love children')).toBeInTheDocument();
    await waitFor(() => expect(within(nominee()).getByText('Kindness')).toBeInTheDocument());
    expect(within(nominee()).getByText('+20 pts')).toBeInTheDocument();
    expect(noteBox()).toHaveAccessibleName('What did Nurul Aisyah do?');
    // The points are the rule's: nothing to change them.
    expect(screen.queryByRole('spinbutton')).toBeNull();
  });

  it('for herself says “You”, “Self-nomination”, and asks “What did you do?”', async () => {
    api.options.rules = [REFLECT];
    openDetails({ who: 'self', colleague: '', ruleId: 'rule-reflect' });
    await ready();
    expect(within(nominee()).getByText('You')).toBeInTheDocument();
    expect(within(nominee()).getByText('Self-nomination')).toBeInTheDocument();
    expect(noteBox()).toHaveAccessibleName('What did you do?');
    expect(sendButton()).toHaveAccessibleDescription('Write what you did.');
  });

  it('tells anyone but the owner that only she can use it, and asks for no colleagues', async () => {
    signInAs('t-boss', 'Boss');
    openDetails();
    expect(await screen.findByText('Only Amelia can use this.')).toBeInTheDocument();
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(api.optionCalls).toBe(0);
  });
});

describe('Nomination details — what they did, and the limits', () => {
  it('keeps Send off, saying “Write what Nurul Aisyah did.” right under the box, until something is written — spaces don’t count (AC-PTS-183)', async () => {
    openDetails();
    await ready();
    expect(sendButton().disabled).toBe(true);
    expect(sendButton()).toHaveAccessibleDescription('Write what Nurul Aisyah did.');
    // Said once, right under the box it is about — not above Send (user, 2026-12-30).
    const line = screen.getByText('Write what Nurul Aisyah did.');
    expect(noteBox().nextElementSibling).toBe(line);
    expect(noteBox()).toHaveAccessibleDescription('Nurul will see what you write. Write what Nurul Aisyah did.');
    expect(sendButton().previousElementSibling).toBeNull();
    type('   ');
    expect(noteBox().nextElementSibling).toBe(screen.getByText('Write what Nurul Aisyah did.'));
    expect(sendButton().disabled).toBe(true);
    type(NOTE);
    expect(sendButton().disabled).toBe(false);
    expect(sendButton()).not.toHaveAttribute('aria-describedby');
  });

  it('keeps every letter typed past 500, says how many there are, and keeps Send off; exactly 500 can be sent', async () => {
    openDetails({ note: 'x'.repeat(501) });
    await ready();
    expect(noteBox()).toHaveValue('x'.repeat(501));
    expect(noteBox()).toHaveAccessibleDescription('Nurul will see what you write. Use 500 characters or fewer. This has 501.');
    expect(noteBox()).toHaveAttribute('aria-invalid', 'true');
    expect(sendButton().disabled).toBe(true);
    type('x'.repeat(500));
    expect(sendButton().disabled).toBe(false);
  });

  it('says how many more times she can nominate that colleague under a limit above 1 once some is used — and nothing before any is used (AC-PTS-257)', async () => {
    api.options.rules = [HELP, { ...LOVE, requestLimit: 10 }];
    api.options.askedThisMonth = [{ teacherId: 't-ravi', ruleId: 'rule-love', count: 3 }];
    const page = openDetails({ colleague: 't-ravi', note: NOTE });
    await ready();
    expect(screen.getByText('You can nominate Ravi 7 more times this month under this rule.')).toBeInTheDocument();
    expect(sendButton().disabled).toBe(false);
    page.unmount();
    openDetails({ colleague: 't-ai', note: NOTE });
    await ready();
    expect(screen.queryByText(/more times? this month/)).toBeNull();
  });

  it('at the limit, says so as a fact — not red, not announced — and keeps Send off: once a month, the most it allows, or over a lowered limit (AC-PTS-191, 250, 256)', async () => {
    const cases: [number, number, string, string][] = [
      [1, 1, '2027-01', 'You’ve already nominated Ravi under “Love children” in January. You can nominate again in February.'],
      [10, 10, '2026-12', 'You’ve nominated Ravi under “Love children” 10 times in December, the most this rule allows. You can nominate again in January.'],
      [3, 5, '2026-12', 'You’ve nominated Ravi under “Love children” 5 times in December; this rule now allows 3. You can nominate again in January.'],
    ];
    for (const [limit, count, month, says] of cases) {
      api.options.rules = [{ ...LOVE, requestLimit: limit }];
      api.options.askedThisMonth = [{ teacherId: 't-ravi', ruleId: 'rule-love', count }];
      api.options.month = month;
      const page = openDetails({ colleague: 't-ravi', note: NOTE });
      await ready();
      expect(screen.getByText(says)).toBeInTheDocument();
      expect(screen.queryByRole('alert')).toBeNull();
      expect(sendButton().disabled).toBe(true);
      expect(sendButton()).not.toHaveAttribute('aria-describedby');
      page.unmount();
    }
  });

  it('with no limit, shows no count and no limit line however often she nominated, and lets her send (AC-PTS-257)', async () => {
    api.options.rules = [{ ...LOVE, requestLimit: null }];
    api.options.askedThisMonth = [{ teacherId: 't-ravi', ruleId: 'rule-love', count: 40 }];
    openDetails({ colleague: 't-ravi', note: NOTE });
    await ready();
    expect(document.body.textContent).not.toMatch(/more times? this month|You’ve nominated|already nominated/);
    expect(sendButton().disabled).toBe(false);
  });

  it('counts the limit for herself on its own, worded “yourself” (AC-PTS-279, 280)', async () => {
    api.options.rules = [WORKSHOP];
    api.options.askedThisMonth = [{ teacherId: 't-mei', ruleId: 'rule-workshop', count: 2 }, { teacherId: 't-ravi', ruleId: 'rule-workshop', count: 1 }];
    const page = openDetails({ colleague: 't-ravi', ruleId: 'rule-workshop', note: NOTE });
    await ready();
    expect(screen.getByText('You can nominate Ravi 2 more times this month under this rule.')).toBeInTheDocument();
    page.unmount();
    openDetails({ who: 'self', colleague: '', ruleId: 'rule-workshop', note: NOTE });
    await ready();
    expect(screen.getByText('You’ve nominated yourself under “Led a parent workshop” 2 times in December, the most this rule allows. You can nominate again in January.')).toBeInTheDocument();
    expect(sendButton().disabled).toBe(true);
  });

  it('says “Nurul Aisyah can’t receive … again in December.” for someone at the monthly limit they can receive, and “You can’t receive …” for herself — Send off, no count (AC-PTS-327)', async () => {
    api.options.rules = [HELP, REFLECT];
    api.options.receiveFull = { 'rule-help': ['t-ai'], 'rule-reflect': ['t-mei'] };
    const page = openDetails({ ruleId: 'rule-help', note: NOTE });
    await ready();
    expect(screen.getByText('Nurul Aisyah can’t receive “Helped a colleague” again in December.')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(sendButton().disabled).toBe(true);
    expect(document.body.textContent).not.toMatch(/\d+ times? in December/);
    page.unmount();
    openDetails({ who: 'self', colleague: '', ruleId: 'rule-reflect', note: NOTE });
    await ready();
    expect(screen.getByText('You can’t receive “Writing reflection” again in December.')).toBeInTheDocument();
    expect(sendButton().disabled).toBe(true);
  });

  // The user, 2026-12-23, of the lines under the form: "remove this", then "please don't use this kind of description".
  // Since ADR 0080 the colleague reads the words on the moment, so the form says so before anything is typed (AC-PTS-407).
  it('says above the box that Nurul will see what you write, and under it only “Write what Nurul Aisyah did.” while it’s empty — no hint about what to write, nothing about who will see it was suggested, no Incident Log (BR-PTS-180, 181, 261, 356; AC-PTS-195, 293, 407)', async () => {
    openDetails();
    await ready();
    expect(noteBox()).toHaveAccessibleDescription('Nurul will see what you write. Write what Nurul Aisyah did.');
    type(NOTE);
    expect(noteBox()).toHaveAccessibleDescription('Nurul will see what you write.');
    expect(screen.getByText(/will see what you write/).compareDocumentPosition(noteBox()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/Describe what|isn’t a reason|Don’t name a child/);
    // No file limits before a file breaks one, and no consent line before a file is added (BR-PTS-232).
    expect(document.body.textContent).not.toMatch(/MB|seconds|consent/);
    expect(screen.queryByText(/If it’s approved|will see that you suggested it|About a child’s safety/)).toBeNull();
    expect(screen.queryByRole('link', { name: 'Incident Log' })).toBeNull();
    expect(document.querySelector('a[href$="/incidents/new"]')).toBeNull();
  });
});

describe('Nomination details — sending', () => {
  it('sends the colleague, the activity and the words without spaces around them, says “Nomination sent”, and step 1 gives way to My nominations — so Back goes where Nominate was opened from', async () => {
    openDetails({ note: `  ${NOTE}\n` });
    await ready();
    fireEvent.click(sendButton());
    await waitFor(() => expect(here()).toBe('/teachers/t-mei/rewards/requests REPLACE {"sent":true}'));
    expect(api.send.mock.calls).toEqual([['t-mei', { teacherId: 't-ai', ruleId: 'rule-love', note: NOTE, receiverToldNote: true }, [], undefined]]);
    expect(api.toast.mock.calls).toEqual([['Nomination sent']]);
    expect(isJustSent('t-mei')).toBe(false);
    // Nothing kept for next time.
    expect(loadDraft('t-mei', OPTIONS())).toMatchObject({ colleague: '', ruleId: '', note: '', files: [] });
  });

  it('opened some other way, opens My nominations in its place once sent', async () => {
    openDetails({ note: NOTE }, false);
    await ready();
    fireEvent.click(sendButton());
    await waitFor(() => expect(here()).toBe('/teachers/t-mei/rewards/requests REPLACE {"sent":true}'));
  });

  it('sends a nomination for herself as the person (ADR 0055; AC-PTS-287)', async () => {
    api.options.rules = [REFLECT];
    openDetails({ who: 'self', colleague: 't-ai', ruleId: 'rule-reflect', note: ' Wrote up the reading corner. ' });
    await ready();
    fireEvent.click(sendButton());
    await waitFor(() => expect(api.send.mock.calls).toEqual([['t-mei', { teacherId: 't-mei', ruleId: 'rule-reflect', note: 'Wrote up the reading corner.', receiverToldNote: true }, [], undefined]]));
  });

  it('keeps what was typed when she goes back with Change, and brings it back with the same pick', async () => {
    openDetails();
    await ready();
    type(NOTE);
    fireEvent.click(changeButton());
    await screen.findByRole('radiogroup', { name: 'Who' });
    expect(loadDraft('t-mei', api.options)).toMatchObject({ who: 'colleague', colleague: 't-ai', ruleId: 'rule-love', note: NOTE });
  });

  it('says “Sending…”, takes nothing more while it sends, and sends once however often Send is pressed', async () => {
    let answer: (v: { id: string }) => void = () => {};
    api.send.mockImplementation(() => new Promise(r => { answer = r; }));
    openDetails({ note: NOTE });
    await ready();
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
    openDetails({ note: NOTE });
    await ready();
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
    openDetails({ note: NOTE });
    await ready();
    fireEvent.click(sendButton());
    expect((await screen.findByRole('alert')).textContent).toBe('Validation error');
  });
});

describe('Nomination details — each refusal at its place', () => {
  const refuse = (code: string, message = 'Refused', body?: Record<string, unknown>) => api.send.mockRejectedValue(new ApiError(message, 409, code, body));
  async function sendRefused() {
    await ready();
    fireEvent.click(sendButton());
    await waitFor(() => expect(api.send).toHaveBeenCalled());
  }

  it('says a manager may grant that colleague herself, linking to Grant happiness points, reads the colleagues again and puts the focus on Change (AC-PTS-190)', async () => {
    api.perms = { isAdmin: false, modules: ['HR'], views: ['HR_SEE_ALL_STAFF'] };
    refuse('CAN_GRANT');
    openDetails({ note: NOTE });
    await sendRefused();
    expect(await screen.findByRole('link', { name: 'Grant happiness points' })).toHaveAttribute('href', '/hr/points/t-ai');
    expect(within(nominee()).getByText(/You can grant Nurul Aisyah happiness points yourself\./)).toBeInTheDocument();
    await waitFor(() => expect(changeButton()).toHaveFocus());
    await waitFor(() => expect(api.optionCalls).toBe(2));
    expect(sendButton().disabled).toBe(true);
  });

  it('says nobody can approve for that colleague, at the nominee, red — Send off', async () => {
    refuse('NO_DECIDER');
    openDetails({ note: NOTE });
    await sendRefused();
    expect(within(nominee()).getByRole('alert')).toHaveTextContent('No one can approve happiness points for Nurul Aisyah yet. Choose someone else.');
    await waitFor(() => expect(changeButton()).toHaveFocus());
    expect(sendButton().disabled).toBe(true);
  });

  it('says nobody can decide happiness points for you, when a nomination for herself is refused that way (AC-PTS-282)', async () => {
    api.options.rules = [WORKSHOP];
    refuse('NO_DECIDER');
    openDetails({ who: 'self', colleague: '', ruleId: 'rule-workshop', note: NOTE });
    await sendRefused();
    expect(within(nominee()).getByRole('alert')).toHaveTextContent('Nobody can decide happiness points for you at the moment.');
    expect(sendButton().disabled).toBe(true);
  });

  it('says the colleague has left, keeping the words', async () => {
    refuse('COLLEAGUE_GONE');
    openDetails({ note: NOTE });
    await sendRefused();
    expect(within(nominee()).getByRole('alert')).toHaveTextContent('Nurul Aisyah has left. Choose another colleague.');
    expect(noteBox()).toHaveValue(NOTE);
    expect(sendButton().disabled).toBe(true);
  });

  it('says an activity no longer allows nominations, by its name, and takes it off — Send off', async () => {
    refuse('RULE_OFF');
    openDetails({ note: NOTE });
    await sendRefused();
    expect(within(nominee()).getByRole('alert')).toHaveTextContent('“Love children” no longer allows nominations. Choose another rule.');
    expect(within(nominee()).queryByText('+20 pts')).toBeNull();
    expect(sendButton().disabled).toBe(true);
  });

  it('says the limit was reached, worded from the refusal’s numbers, red — Send off (AC-PTS-191, 250)', async () => {
    refuse('REQUEST_LIMIT', 'Refused', { code: 'REQUEST_LIMIT', message: 'Refused', limit: 2, count: 2, month: '2026-12' });
    openDetails({ note: NOTE });
    await sendRefused();
    expect(within(nominee()).getByRole('alert')).toHaveTextContent('You’ve nominated Nurul Aisyah under “Love children” 2 times in December, the most this rule allows. You can nominate again in January.');
    expect(sendButton().disabled).toBe(true);
  });

  it('says the server’s own words for a limit refusal that came without its numbers', async () => {
    refuse('REQUEST_LIMIT', 'You’ve already nominated Nurul under “Love children” in December. You can nominate again in January.');
    openDetails({ note: NOTE });
    await sendRefused();
    expect(within(nominee()).getByRole('alert')).toHaveTextContent('You’ve already nominated Nurul under “Love children” in December. You can nominate again in January.');
  });

  it('when refused at the limit they can receive meanwhile, says it in the month the server named, as a fact — Send off (ADR 0071; AC-PTS-327)', async () => {
    refuse('RECEIVE_LIMIT', 'Nurul can’t receive “Love children” again in January.', { code: 'RECEIVE_LIMIT', month: '2027-01' });
    openDetails({ note: NOTE });
    await sendRefused();
    expect(await within(nominee()).findByText('Nurul Aisyah can’t receive “Love children” again in January.')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(sendButton().disabled).toBe(true);
  });
});

describe('Nomination details — photos, a video or a document (ADR 0054; BR-PTS-228 to 232)', () => {
  it('sends without files, and once a document is added shows its tile and the one consent line, and sends it with the words (AC-PTS-264, 267, 289)', async () => {
    openDetails({ note: NOTE });
    await ready();
    expect(screen.getByRole('group', { name: /^Evidence/ })).toBeInTheDocument();
    expect(screen.queryByText(CONSENT)).toBeNull();
    const file = pdf();
    addFiles(file);
    expect(await screen.findByRole('button', { name: 'Open “plan.pdf”' })).toBeInTheDocument();
    expect(screen.getByText(CONSENT)).toBeInTheDocument();
    fireEvent.click(sendButton());
    await waitFor(() => expect(api.send).toHaveBeenCalledTimes(1));
    const [, body, files, onProgress] = api.send.mock.calls[0];
    expect([body, files]).toEqual([{ teacherId: 't-ai', ruleId: 'rule-love', note: NOTE, receiverToldNote: true }, [file]]);
    expect(typeof onProgress).toBe('function');
  });

  it('keeps Send off with the reason when files are added but nothing is written (AC-PTS-264)', async () => {
    openDetails();
    await ready();
    addFiles(pdf());
    await screen.findByRole('button', { name: 'Open “plan.pdf”' });
    expect(sendButton().disabled).toBe(true);
    expect(sendButton()).toHaveAccessibleDescription('Write what Nurul Aisyah did.');
  });

  it('refuses a Word file at once, with the reason, keeping the other files and the words (AC-PTS-265)', async () => {
    openDetails({ note: NOTE });
    await ready();
    addFiles(pdf(), new File(['x'], 'notes.docx', { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }));
    expect((await screen.findByRole('alert')).textContent).toMatch(/^“notes\.docx” isn’t a photo, video or PDF\./);
    expect(await screen.findByRole('button', { name: 'Open “plan.pdf”' })).toBeInTheDocument();
    expect(noteBox()).toHaveValue(NOTE);
    expect(api.send).not.toHaveBeenCalled();
  });

  it('says why under the files when the server refuses them — its own words when nothing looks wrong here — keeping everything, until the files change (AC-PTS-266)', async () => {
    api.send.mockRejectedValueOnce(new ApiError('A file couldn’t be read.', 400, 'FILE_PROBLEM'));
    openDetails({ note: NOTE });
    await ready();
    addFiles(pdf());
    await screen.findByRole('button', { name: 'Open “plan.pdf”' });
    fireEvent.click(sendButton());
    await waitFor(() => expect(screen.getByRole('group', { name: /^Evidence/ })).toHaveAccessibleDescription('A file couldn’t be read.'));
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
    openDetails({ note: NOTE });
    await ready();
    addFiles(pdf());
    await screen.findByRole('button', { name: 'Open “plan.pdf”' });
    fireEvent.click(sendButton());
    expect((await screen.findByRole('alert')).textContent).toBe('The files are too big to send. Use a shorter video.');
    expect(sendButton().disabled).toBe(true);
  });
});

describe('Nomination details — an activity that requires evidence (ADR 0081; BR-PTS-362 to 364)', () => {
  const requireEvidence = (ruleId: string) => {
    api.options.rules = api.options.rules.map(r => (r.id === ruleId ? { ...r, evidenceRequired: true } : r));
  };
  const evidenceGroup = () => screen.getByRole('group', { name: /^Evidence/ });

  it('marks Evidence “Required” and keeps Send off, saying “Add a photo, video or document of what Nurul Aisyah did.”, until a file is added — an Optional activity sends without one', async () => {
    requireEvidence('rule-love');
    const page = openDetails({ note: NOTE });
    await ready();
    expect(evidenceGroup()).toHaveAccessibleName('Evidence Required');
    expect(sendButton().disabled).toBe(true);
    const why = 'Add a photo, video or document of what Nurul Aisyah did.';
    expect(evidenceGroup()).toHaveAccessibleDescription(why);
    expect(sendButton()).toHaveAccessibleDescription(why);
    addFiles(pdf());
    await screen.findByRole('button', { name: 'Open “plan.pdf”' });
    expect(screen.queryByText(why)).toBeNull();
    expect(sendButton().disabled).toBe(false);
    page.unmount();

    api.options = OPTIONS();
    openDetails({ note: NOTE });
    await ready();
    expect(evidenceGroup()).toHaveAccessibleName('Evidence Optional');
    expect(sendButton().disabled).toBe(false);
  });

  it('says “… of what you did.” for a self-nomination under a Required activity', async () => {
    api.options.rules = [{ ...REFLECT, evidenceRequired: true }];
    openDetails({ who: 'self', colleague: '', ruleId: 'rule-reflect', note: 'Wrote up the reading corner.' });
    await ready();
    expect(sendButton().disabled).toBe(true);
    expect(sendButton()).toHaveAccessibleDescription('Add a photo, video or document of what you did.');
  });

  it('when the activity became Required meanwhile, says what to add under the files, reads the activities again and keeps Send off — keeping the words (AC-PTS-410)', async () => {
    openDetails({ note: NOTE });
    await ready();
    expect(sendButton().disabled).toBe(false);
    requireEvidence('rule-love');
    api.send.mockRejectedValueOnce(new ApiError('This activity needs a photo, video or document.', 400, 'EVIDENCE_REQUIRED'));
    fireEvent.click(sendButton());
    await waitFor(() => expect(evidenceGroup()).toHaveAccessibleDescription('Add a photo, video or document of what Nurul Aisyah did.'));
    expect(api.optionCalls).toBe(2);
    expect(sendButton().disabled).toBe(true);
    expect(noteBox()).toHaveValue(NOTE);
    expect(api.toast).not.toHaveBeenCalledWith('Nomination sent');
    addFiles(pdf());
    await screen.findByRole('button', { name: 'Open “plan.pdf”' });
    expect(sendButton().disabled).toBe(false);
  });
});

describe('Nomination details — the words the colleague will read (ADR 0080; BR-PTS-356)', () => {
  it('says nothing about who will see the words on a self-nomination — they are your own', async () => {
    api.options.rules = [REFLECT];
    openDetails({ who: 'self', colleague: '', ruleId: 'rule-reflect' });
    await ready();
    expect(screen.queryByText(/will see what you write/)).toBeNull();
    expect(noteBox()).toHaveAccessibleDescription('Write what you did.');
  });
});
