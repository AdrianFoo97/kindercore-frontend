import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, cleanup, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import type { AppNotification } from '../../api/notifications.js';
import type { AppraisalTask } from '../../api/appraisal-runs.js';

// Someone else's staff app (View Staff App, ADR 0067; or a manager on another person's /teachers/:id page): the person's
// own data, as they see it — and nothing that acts as the viewer. In the View Staff App window a floating "View only"
// pill says so once, instead of a note on each page. The pieces run for real; only the server's answers are faked.

const fake = vi.hoisted(() => ({
  toasts: [] as string[],
  tasks: [] as AppraisalTask[],
  tasksAsked: 0,
  bell: { items: [] as AppNotification[], unread: 0 },
  markRead: vi.fn(async () => undefined),
  markAllRead: vi.fn(async () => undefined),
  permissionsAsked: 0,
}));
vi.mock('../../components/common/Toast.js', () => ({ useToast: () => ({ showToast: (m: string) => { fake.toasts.push(m); } }) }));
vi.mock('../../hooks/useIsMobile.js', () => ({ useIsMobile: () => ({ isMobile: true, isTablet: false, width: 390 }) }));
vi.mock('../../api/planner.js', async orig => ({
  ...(await orig<typeof import('../../api/planner.js')>()),
  fetchTeachers: async () => [{ id: 't-amy', name: 'Amirah', color: '#7c3aed' }],
}));
vi.mock('../../api/appraisal-runs.js', async orig => ({
  ...(await orig<typeof import('../../api/appraisal-runs.js')>()),
  fetchMyAppraisalTasks: async () => { fake.tasksAsked += 1; return fake.tasks; },
}));
vi.mock('../../api/notifications.js', async orig => ({
  ...(await orig<typeof import('../../api/notifications.js')>()),
  fetchNotificationSettings: async () => ({ events: [{ kind: 'STAFF_NOTICE', category: 'Notices', label: 'Staff notice', description: '', from: [], enabled: true }] }),
  fetchNotifications: async () => fake.bell,
  markNotificationRead: fake.markRead,
  markAllNotificationsRead: fake.markAllRead,
}));
vi.mock('../../api/me.js', () => ({ fetchMyPermissions: async () => { fake.permissionsAsked += 1; return { isAdmin: false, modules: [], views: [] }; } }));

const { default: ViewOnlyPill, StaffAppSignedOut } = await import('../../components/common/ViewOnlyPill.js');
const { ViewOnlyBand } = await import('../../pages/rewards/rewardsUi.js');
const { OwnAppOnly, OthersAppBand } = await import('../../pages/staffApp/OthersAppOnly.js');
const { MyAppraisalTasksCard } = await import('../../pages/teacherHome/MyAppraisalTasksCard.js');
const { default: NotificationBell } = await import('../../components/common/NotificationBell.js');
const { usePermissions } = await import('../../hooks/usePermissions.js');
const { useOthersStaffApp } = await import('../../hooks/useOthersStaffApp.js');
const { STAFF_APP_SIGNED_OUT_EVENT, VIEW_ONLY_REFUSED_EVENT } = await import('../../utils/staffAppWindow.js');

const ME = { id: 'u-me', email: 'me@kindertech.test', name: 'Mei', role: 'USER', teacherId: 't-me' };
const ADMIN = { id: 'u-ada', email: 'ada@kindertech.test', name: 'Ada', role: 'ADMIN', teacherId: null };
const signInAs = (user: object) => localStorage.setItem('user', JSON.stringify(user));
/** This browser window is an admin's View Staff App window for `teacherId`. */
const inWindowFor = (teacherId: string) => { window.name = `kc-staff-app-${teacherId}`; };

function wrap(ui: ReactNode, at = '/teachers/t-amy/home', path = '/teachers/:id/home') {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const r = render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[at]}>
        <Routes><Route path={path} element={ui} /></Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return { ...r, qc };
}
const task = (over: Partial<AppraisalTask> = {}): AppraisalTask => ({
  id: 'run-1', teacherId: 't-amy', teacherName: 'Amirah', formName: 'Teacher appraisal', period: { year: 2026, month: 11 }, status: 'AWAITING_ACKNOWLEDGEMENT', todo: 'ACKNOWLEDGE', ...over,
});
const note = (id: string): AppNotification => ({ id, kind: 'STAFF_NOTICE', title: `Notice ${id}`, body: null, link: '/teachers/t-amy/notices', createdAt: '2026-12-28T02:00:00Z', readAt: null });

beforeEach(() => {
  fake.toasts = [];
  fake.tasks = [];
  fake.tasksAsked = 0;
  fake.bell = { items: [], unread: 0 };
  fake.markRead.mockClear();
  fake.markAllRead.mockClear();
  fake.permissionsAsked = 0;
});
afterEach(() => {
  cleanup();
  window.name = '';
  localStorage.clear();
});

describe('View Staff App — the floating “View only” pill', () => {
  it('shows only in a View Staff App window, never in an ordinary one', () => {
    const plain = render(<ViewOnlyPill />);
    expect(plain.container.textContent).toBe('');
    cleanup();
    inWindowFor('t-amy');
    render(<ViewOnlyPill />);
    expect(screen.getByRole('status').textContent).toBe('View only · nothing can be changed here');
  });

  it('says “View only — nothing can be changed here” when the server refuses a change from the window', async () => {
    inWindowFor('t-amy');
    render(<ViewOnlyPill />);
    act(() => { window.dispatchEvent(new Event(VIEW_ONLY_REFUSED_EVENT)); });
    await waitFor(() => expect(fake.toasts).toEqual(['View only — nothing can be changed here']));
  });

  it('covers the window with “Signed out — close this window” once the admin’s session has ended — never a login page', () => {
    inWindowFor('t-amy');
    render(<ViewOnlyPill />);
    act(() => { window.dispatchEvent(new Event(STAFF_APP_SIGNED_OUT_EVENT)); });
    expect(screen.getByRole('alert').textContent).toBe('Signed out — close this window');
    expect(screen.queryByRole('status')).toBeNull();
    expect(screen.queryByRole('textbox')).toBeNull();
    cleanup();
    render(<StaffAppSignedOut />);
    expect(screen.getByRole('alert').textContent).toBe('Signed out — close this window');
  });
});

describe('Someone else’s staff app — no note on each page in the window, a note elsewhere', () => {
  it('shows the view-only note on someone else’s page in an ordinary window, and leaves it to the pill in a View Staff App window', () => {
    render(<ViewOnlyBand name="Amirah" preview={false} what="profile" />);
    expect(screen.getByRole('note').textContent).toContain('Amirah’s');
    cleanup();
    inWindowFor('t-amy');
    const { container } = render(<ViewOnlyBand name="Amirah" preview={false} what="profile" />);
    expect(container.textContent).toBe('');
  });

  it('opens a form that files something as the signed-in person (report an incident, request an item) only in their own app — elsewhere its title and who may use it', async () => {
    signInAs(ME);
    wrap(<OwnAppOnly title="Report an incident" action="report an incident"><p>THE FORM</p></OwnAppOnly>, '/teachers/t-me/home');
    expect(screen.getByText('THE FORM')).toBeTruthy();
    cleanup();
    wrap(<OwnAppOnly title="Report an incident" action="report an incident"><p>THE FORM</p></OwnAppOnly>);
    expect(screen.queryByText('THE FORM')).toBeNull();
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Report an incident');
    await waitFor(() => expect(screen.getByRole('note').textContent).toContain('Only Amirah can report an incident.'));
  });

  it('in a View Staff App window shows the form page’s title with no form and no note (the pill says it)', () => {
    signInAs(ADMIN);
    inWindowFor('t-amy');
    wrap(<OwnAppOnly title="Request an item" action="request or change items"><p>THE FORM</p></OwnAppOnly>);
    expect(screen.queryByText('THE FORM')).toBeNull();
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Request an item');
    expect(screen.queryByRole('note')).toBeNull();
  });

  it('above someone else’s list says whose it is and who may add to it', async () => {
    signInAs(ME);
    wrap(<OthersAppBand what="incident reports" action="report an incident" />);
    expect((await screen.findByText('Viewing Amirah’s incident reports. Only Amirah can report an incident.'))).toBeTruthy();
  });

  it('counts a page as the person’s own when the signed-in person isn’t known, and as someone else’s in any View Staff App window for another person', () => {
    const others = (teacherId?: string) => renderHook(() => useOthersStaffApp(teacherId)).result.current;
    expect(others('t-amy')).toBe(false); // nobody known: their own
    signInAs({ ...ME, teacherId: undefined });
    expect(others('t-amy')).toBe(false);
    signInAs(ME);
    expect(others('t-amy')).toBe(true);
    expect(others('t-me')).toBe(false);
    signInAs(ADMIN);
    inWindowFor('t-amy');
    expect(others('t-amy')).toBe(true);
    expect(others()).toBe(true);
  });
});

describe('Home → Appraisals: only the person’s own to-dos', () => {
  it('shows the Appraisals card on their own Home', async () => {
    signInAs({ ...ME, teacherId: 't-amy' });
    fake.tasks = [task()];
    wrap(<MyAppraisalTasksCard teacherId="t-amy" sectionLabelStyle={{}} />);
    expect(await screen.findByRole('heading', { name: 'Appraisals' })).toBeTruthy();
  });

  it('never shows — or even asks for — the signed-in person’s appraisal to-dos on someone else’s Home', async () => {
    signInAs(ME);
    fake.tasks = [task({ teacherId: 't-me', teacherName: 'Mei' })];
    const { container } = wrap(<MyAppraisalTasksCard teacherId="t-amy" sectionLabelStyle={{}} />);
    await new Promise(r => setTimeout(r, 50));
    expect(container.textContent).toBe('');
    expect(fake.tasksAsked).toBe(0);
  });

  it('shows the person’s own to-dos in a View Staff App window (the server answers as them)', async () => {
    signInAs(ADMIN);
    inWindowFor('t-amy');
    fake.tasks = [task()];
    wrap(<MyAppraisalTasksCard teacherId="t-amy" sectionLabelStyle={{}} />);
    expect(await screen.findByRole('heading', { name: 'Appraisals' })).toBeTruthy();
    expect(fake.tasksAsked).toBe(1);
  });
});

describe('View Staff App — the bell shows the person’s notifications, read-only', () => {
  it('marks nothing read in the window: opening and closing the bell, tapping a notification, and Mark all as read is off', async () => {
    signInAs(ADMIN);
    inWindowFor('t-amy');
    fake.bell = { items: [note('n1'), { ...note('n2'), kind: 'SCHOOL_EVENT', link: '/teachers/t-amy/notices/events/e1' }], unread: 2 };
    wrap(<NotificationBell variant="teacher" />);
    const bell = await screen.findByRole('button', { name: 'Notifications, 2 unread' });
    fireEvent.click(bell);
    expect((screen.getByRole('button', { name: 'Mark all as read' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Mark all as read' }));
    fireEvent.click(bell); // close: normally "seen them all"
    fireEvent.click(bell);
    fireEvent.click(screen.getByRole('button', { name: /Notice n1/ }));
    await new Promise(r => setTimeout(r, 50));
    expect(fake.markRead).not.toHaveBeenCalled();
    expect(fake.markAllRead).not.toHaveBeenCalled();
  });

  it('still marks a notification read in an ordinary window when it is opened', async () => {
    signInAs(ME);
    fake.bell = { items: [note('n1')], unread: 1 };
    wrap(<NotificationBell variant="teacher" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Notifications, 1 unread' }));
    fireEvent.click(screen.getByRole('button', { name: /Notice n1/ }));
    await waitFor(() => expect(fake.markRead).toHaveBeenCalledWith('n1'));
  });
});

describe('View Staff App — what the person may open', () => {
  it('keeps the person’s access apart from the admin’s own, so the window never borrows the admin’s answer (or the other way round)', async () => {
    signInAs(ADMIN);
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
    const own = renderHook(() => usePermissions(), { wrapper });
    await waitFor(() => expect(own.result.current.loading).toBe(false));
    own.unmount();
    inWindowFor('t-amy');
    const viewed = renderHook(() => usePermissions(), { wrapper });
    await waitFor(() => expect(viewed.result.current.loading).toBe(false));
    expect(qc.getQueryCache().findAll({ queryKey: ['my-permissions'] }).map(q => q.queryKey)).toEqual([
      ['my-permissions', 'u-ada'], ['my-permissions', 'view-as:t-amy'],
    ]);
    expect(fake.permissionsAsked).toBe(2);
  });
});
