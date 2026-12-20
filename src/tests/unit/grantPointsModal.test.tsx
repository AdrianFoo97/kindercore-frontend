import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ApiError } from '../../api/client.js';
import type { PointsEarningRule, StaffPointsRow, StaffPointsViewer } from '../../api/points.js';

// HR's Grant points pop-up (pages/hr/points/GrantPointsModal.tsx; FB-102 F1 §5.1; points-rewards.md BR-PTS-99, 100;
// AC-PTS-116, 117): one grant per person, in turn. A refusal (a 4xx) stops the run: those granted leave the field, the
// refused one and the rest stay picked, and nobody after them is granted. No answer, or a server failure (status 0 /
// 5xx), means the grant may have been saved — that person leaves the field too, with "We couldn’t confirm…", so nobody
// is granted twice. The pop-up runs for real; only the server's answers are faked.

const server = vi.hoisted(() => ({
  rules: [] as unknown[],
  leavers: [] as unknown[],
  /** What the grant to each person answers: nothing (ok), or the error it throws. */
  fails: {} as Record<string, unknown>,
  granted: [] as { teacherId: string; body: Record<string, unknown> }[],
}));
vi.mock('../../api/points.js', async orig => ({
  ...(await orig<typeof import('../../api/points.js')>()),
  fetchEarningRules: async () => server.rules,
  fetchStaffPoints: async () => ({ staff: server.leavers, leftCount: server.leavers.length, viewer: VIEWER }),
  grantPoints: async (teacherId: string, body: Record<string, unknown>) => {
    server.granted.push({ teacherId, body });
    if (server.fails[teacherId]) throw server.fails[teacherId];
    return {};
  },
}));
vi.mock('../../hooks/useIsMobile.js', () => ({ useIsMobile: () => ({ isMobile: false, isTablet: false, width: 1280 }) }));
const { default: GrantPointsModal } = await import('../../pages/hr/points/GrantPointsModal.js');
const { ToastProvider } = await import('../../components/common/Toast.js');

const VIEWER: StaffPointsViewer = { canGrant: true, scope: 'all', onStaff: true };
const row = (teacherId: string, name: string, over: Partial<StaffPointsRow> = {}): StaffPointsRow => ({
  teacherId, name, positionName: 'Teacher', balance: 0, earnedThisMonth: 0, lastGrant: null, lastWorkingDay: null, hasLeft: false, changeRefusal: null, ...over,
});
const STAFF = [row('t-a', 'Aisyah Rahman'), row('t-b', 'Bea Lim'), row('t-c', 'Chen Wei')];
const RULE: PointsEarningRule = {
  id: 'rule-att', icon: 'star', label: 'Perfect monthly attendance', description: null, amount: 30, category: 'x', active: true, createdAt: '', updatedAt: '',
};

let client: QueryClient;
let onClose: ReturnType<typeof vi.fn>;
function open(initial = ['t-a', 't-b', 't-c']) {
  onClose = vi.fn();
  render(
    <QueryClientProvider client={client}><ToastProvider>
      <GrantPointsModal staff={STAFF} viewer={VIEWER} initial={initial} onClose={onClose} />
    </ToastProvider></QueryClientProvider>,
  );
}
/** "Other reason", the reason and the points typed in. */
function fillOther(reason = 'Helped at sports day', points = '20') {
  fireEvent.change(screen.getByLabelText('For'), { target: { value: 'other' } });
  fireEvent.change(screen.getByLabelText('Reason'), { target: { value: reason } });
  fireEvent.change(screen.getByLabelText('Points'), { target: { value: points } });
}
const grantButton = () => screen.getByRole('button', { name: 'Grant points' });
const picked = () => (screen.getByLabelText('Staff') as HTMLInputElement).value;
const grantedTo = () => server.granted.map(g => g.teacherId);
/** Which people's points screens were marked out of date. */
const refreshedPeople = () => ['t-a', 't-b', 't-c'].filter(id => client.getQueryState(['points-teacher', id])?.isInvalidated);

beforeEach(() => {
  server.rules = [RULE];
  server.leavers = [];
  server.fails = {};
  server.granted = [];
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  for (const id of ['t-a', 't-b', 't-c']) client.setQueryData(['points-teacher', id], { loaded: true });
  localStorage.setItem('user', JSON.stringify({ id: 'u-hope', email: 'hope@example.test', name: 'Hope Hassan', role: 'USER', teacherId: 't-hope' }));
});
afterEach(() => localStorage.removeItem('user'));

describe('Grant points — several people at once (AC-PTS-116)', () => {
  it('locks Points to the rule’s 30, says “3 staff get 30 points each and are told now.”, and grants each person once, in turn', async () => {
    open();
    await screen.findByRole('option', { name: 'Perfect monthly attendance (30)' });
    fireEvent.change(screen.getByLabelText('For'), { target: { value: 'rule-att' } });
    const points = screen.getByLabelText('Points') as HTMLInputElement;
    expect([points.value, points.readOnly]).toEqual(['30', true]);
    expect(screen.getByRole('status').textContent).toBe('3 staff get 30 points each and are told now.');
    fireEvent.click(grantButton());
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(server.granted).toEqual(['t-a', 't-b', 't-c'].map(teacherId => ({
      teacherId, body: { amount: 30, label: 'Perfect monthly attendance', ruleId: 'rule-att', note: null },
    })));
    expect(await screen.findByText('Points granted')).toBeInTheDocument();
    expect(refreshedPeople()).toEqual(['t-a', 't-b', 't-c']);
  });

  it('keeps Grant points off for “Other reason” until a reason and 1 to 10,000 points are typed — and keeps what was typed', async () => {
    open(['t-a']);
    fireEvent.change(screen.getByLabelText('For'), { target: { value: 'other' } });
    expect(grantButton()).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Reason'), { target: { value: 'Helped' } });
    fireEvent.change(screen.getByLabelText('Points'), { target: { value: '10001' } });
    expect(grantButton()).toBeDisabled();
    expect(screen.getByText('Use 1 to 10,000 points.')).toBeInTheDocument();
    expect((screen.getByLabelText('Points') as HTMLInputElement).value).toBe('10001');
    fireEvent.change(screen.getByLabelText('Points'), { target: { value: '10000' } });
    expect(grantButton()).toBeEnabled();
    expect(screen.getByRole('status').textContent).toBe('Aisyah gets 10,000 points and is told now.');
  });
});

describe('Grant points — when one of several fails (AC-PTS-117)', () => {
  it('stops at a refusal: Aisyah is granted and leaves the field, Bea and Chen stay picked, Chen isn’t granted, and the server’s words are shown', async () => {
    server.fails['t-b'] = new ApiError('Bea Lim has left.', 409);
    open();
    fillOther();
    fireEvent.click(grantButton());
    expect(await screen.findByText('Granted to Aisyah. Couldn’t grant to Bea: Bea Lim has left.')).toBeInTheDocument();
    expect(grantedTo()).toEqual(['t-a', 't-b']);
    expect(picked()).toBe('Bea Lim and Chen Wei');
    expect(onClose).not.toHaveBeenCalled();
    // Only Aisyah's points changed.
    expect(refreshedPeople()).toEqual(['t-a']);
  });

  it('drops a person whose grant got a server failure (500) — “We couldn’t confirm…” — so pressing again never grants them twice', async () => {
    server.fails['t-b'] = new ApiError('Something went wrong', 500);
    open();
    fillOther();
    fireEvent.click(grantButton());
    expect(await screen.findByText('Granted to Aisyah. We couldn’t confirm the grant to Bea. Check Bea’s history before granting again.')).toBeInTheDocument();
    expect(grantedTo()).toEqual(['t-a', 't-b']);
    expect(picked()).toBe('Chen Wei');
    // Bea's screens refresh too, in case the grant was saved.
    expect(refreshedPeople()).toEqual(['t-a', 't-b']);
    // Pressing again grants only the one still picked.
    server.fails = {};
    fireEvent.click(grantButton());
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(grantedTo()).toEqual(['t-a', 't-b', 't-c']);
  });

  it('treats no answer at all (status 0) and a failure that isn’t the server’s the same way, with no “Granted to” when nobody was', async () => {
    for (const failure of [new ApiError('Network error', 0), new TypeError('Failed to fetch')]) {
      server.granted = [];
      server.fails = { 't-a': failure };
      const { unmount } = render(
        <QueryClientProvider client={client}><ToastProvider>
          <GrantPointsModal staff={STAFF} viewer={VIEWER} initial={['t-a', 't-b']} onClose={vi.fn()} />
        </ToastProvider></QueryClientProvider>,
      );
      fillOther();
      fireEvent.click(grantButton());
      expect(await screen.findByText('We couldn’t confirm the grant to Aisyah. Check Aisyah’s history before granting again.'), failure.message).toBeInTheDocument();
      expect(grantedTo()).toEqual(['t-a']);
      expect(picked()).toBe('Bea Lim');
      unmount();
    }
  });
});

describe('Grant points — who can’t be picked (AC-PTS-116)', () => {
  it('lists the reader as “(you)”, not pickable, and a leaver only while searched for, greyed with the day they left', async () => {
    server.leavers = [row('t-lee', 'Lee Left', { hasLeft: true, lastWorkingDay: '2026-11-27', positionName: 'Assistant' })];
    open([]);
    const box = screen.getByLabelText('Staff');
    fireEvent.focus(box);
    const you = await screen.findByRole('option', { name: /Hope Hassan \(you\)/ });
    expect(you).toHaveAttribute('aria-disabled', 'true');
    expect(you.textContent).toContain('You can’t grant to yourself');
    fireEvent.change(box, { target: { value: 'lee' } });
    const lee = await screen.findByRole('option', { name: /Lee Left/ });
    expect(lee).toHaveAttribute('aria-disabled', 'true');
    expect(lee.textContent).toMatch(/Assistant · Left 27 Nov/);
    // The leavers have loaded: with the search cleared, Lee isn't listed.
    fireEvent.change(box, { target: { value: '' } });
    expect(screen.getByRole('option', { name: /Aisyah Rahman/ })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: /Lee Left/ })).toBeNull();
  });
});

describe('Grant points — only the reader’s team can be picked (BR-PTS-122; AC-PTS-138)', () => {
  const IN_AND_OUT = [
    row('t-a', 'Aisyah Rahman'),
    row('t-b', 'Bea Lim', { positionName: 'Assistant', changeRefusal: 'notInLine' }),
    row('t-n', 'Nadia Omar', { positionName: 'Principal', changeRefusal: 'noManager' }),
  ];
  function openWith(staff: StaffPointsRow[], viewer: StaffPointsViewer, initial: string[] = []) {
    onClose = vi.fn();
    render(
      <QueryClientProvider client={client}><ToastProvider>
        <GrantPointsModal staff={staff} viewer={viewer} initial={initial} onClose={onClose} />
      </ToastProvider></QueryClientProvider>,
    );
  }
  const optionNames = () => within(screen.getByRole('listbox')).getAllByRole('option').map(o => o.textContent);

  it('lists only Aisyah (in the team), then “Only staff in your team” last; Bea and Nadia show only when searched for, greyed with why, and can’t be picked', async () => {
    openWith(IN_AND_OUT, VIEWER);
    const box = screen.getByLabelText('Staff');
    fireEvent.focus(box);
    await screen.findByRole('option', { name: /Hope Hassan \(you\)/ });
    expect(optionNames()).toEqual(['Aisyah RahmanTeacher', 'Hope Hassan (you)You can’t grant to yourself', 'Only staff in your team']);
    expect(screen.getByRole('option', { name: 'Only staff in your team' })).toHaveAttribute('aria-disabled', 'true');

    fireEvent.change(box, { target: { value: 'bea' } });
    const bea = await screen.findByRole('option', { name: /Bea Lim/ });
    expect(bea).toHaveAttribute('aria-disabled', 'true');
    expect(bea.textContent).toBe('Bea LimAssistant · Not in your team');
    fireEvent.mouseDown(bea);
    expect(screen.getByRole('option', { name: /Bea Lim/ })).toHaveAttribute('aria-selected', 'false');

    fireEvent.change(box, { target: { value: 'nadia' } });
    const nadia = await screen.findByRole('option', { name: /Nadia Omar/ });
    expect(nadia).toHaveAttribute('aria-disabled', 'true');
    expect(nadia.textContent).toBe('Nadia OmarPrincipal · No manager set');
  });

  it('shows no “Only staff in your team” row to someone who may grant to everyone listed (an admin), and shows it in team scope', async () => {
    const admin = render(
      <QueryClientProvider client={client}><ToastProvider>
        <GrantPointsModal staff={STAFF} viewer={{ ...VIEWER, onStaff: false }} initial={[]} onClose={vi.fn()} />
      </ToastProvider></QueryClientProvider>,
    );
    fireEvent.focus(screen.getByLabelText('Staff'));
    await screen.findByRole('option', { name: /Aisyah Rahman/ });
    expect(screen.queryByRole('option', { name: 'Only staff in your team' })).toBeNull();
    admin.unmount();

    openWith(STAFF, { ...VIEWER, scope: 'team' });
    fireEvent.focus(screen.getByLabelText('Staff'));
    expect(await screen.findByRole('option', { name: 'Only staff in your team' })).toHaveAttribute('aria-disabled', 'true');
  });

  it('offers “Add rules” beside “No earning rules yet.” to whole-school readers only — not to a reader who sees just their team', async () => {
    server.rules = [];
    const all = render(
      <QueryClientProvider client={client}><ToastProvider>
        <GrantPointsModal staff={STAFF} viewer={VIEWER} initial={['t-a']} onClose={vi.fn()} />
      </ToastProvider></QueryClientProvider>,
    );
    expect(await screen.findByText(/No earning rules yet\./)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Add rules/ })).toHaveAttribute('href', '/settings/points-rewards');
    all.unmount();

    openWith(STAFF, { ...VIEWER, scope: 'team' }, ['t-a']);
    expect(await screen.findByText(/No earning rules yet\./)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Add rules/ })).toBeNull();
  });
});
