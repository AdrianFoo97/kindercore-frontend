import { describe, it, expect, vi, afterEach } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState, type ReactNode } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

// Safari on a phone (the user, 2027-01-01): the page itself scrolls now, so each of the app's pop-ups holds the page behind
// it still while it's open — the shared lock (useScrollLock: overflow hidden on <html>, UI-CONVENTIONS §6), which keeps
// the page where it was. The shared pop-ups (the form pop-up, the confirm dialog, the delete dialog), the phone's
// notifications list, the private-file viewer and the database diagram's full screen run for real; only the notifications server answers and the screen size are faked. jsdom lays
// nothing out, so whether the page can scroll is read from <html>'s overflow.

vi.mock('../../hooks/useIsMobile.js', () => ({ useIsMobile: () => ({ isMobile: true, isTablet: true, width: 390 }) }));
vi.mock('../../api/notifications.js', async orig => ({
  ...(await orig<typeof import('../../api/notifications.js')>()),
  fetchNotificationSettings: async () => ({ events: [{ kind: 'SCHOOL_NEWS', category: 'School', label: 'School news', description: '', from: ['Being on the staff'], enabled: true }] }),
  fetchNotifications: async () => ({ items: [], unread: 0 }),
}));
const { default: FormModal } = await import('../../components/common/FormModal.js');
const { default: ConfirmDialog } = await import('../../components/common/ConfirmDialog.js');
const { default: DeleteDialog } = await import('../../components/common/DeleteDialog.js');
const { default: NotificationBell } = await import('../../components/common/NotificationBell.js');
const { ToastProvider } = await import('../../components/common/Toast.js');
const { PrivateFileViewer } = await import('../../components/common/PrivateFileViewer.js');
const { default: DatabaseErd } = await import('../../pages/DatabaseErd.js');

const root = document.documentElement;
afterEach(() => { cleanup(); root.style.overflow = ''; document.body.style.overflow = ''; });

/** A page with a button that opens a pop-up, and another, outside it, that closes it. */
function Host({ popUp }: { popUp: (close: () => void) => ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>Open it</button>
      <button type="button" onClick={() => setOpen(false)}>Close it from the page</button>
      {open && popUp(() => setOpen(false))}
    </>
  );
}
/** Opens the pop-up: the page is held still; closes it: the page scrolls again. */
function expectHeldStillWhileOpen(popUp: (close: () => void) => ReactNode) {
  render(<Host popUp={popUp} />);
  expect(root.style.overflow, 'before it opens').toBe('');
  fireEvent.click(screen.getByRole('button', { name: 'Open it' }));
  expect(root.style.overflow, 'while it is open').toBe('hidden');
  fireEvent.click(screen.getByRole('button', { name: 'Close it from the page', hidden: true }));
  expect(root.style.overflow, 'after it closes').toBe('');
}

describe('On a phone, the page behind each pop-up stays still while it’s open (the user, 2027-01-01)', () => {
  it('holds the page still behind a form pop-up, and lets it scroll again once it closes', () => {
    expectHeldStillWhileOpen(close => <FormModal title="Add a note" onClose={close}><p>Note</p></FormModal>);
  });

  it('holds the page still behind a confirm dialog, and lets it scroll again once it closes', () => {
    expectHeldStillWhileOpen(close => <ConfirmDialog title="Send it?" message="It goes to all staff." onConfirm={close} onCancel={close} />);
  });

  it('holds the page still behind a delete dialog, and lets it scroll again once it closes', () => {
    expectHeldStillWhileOpen(close => <DeleteDialog entityType="note" entityName="First-day note" onConfirm={close} onCancel={close} />);
  });

  it('holds the page still behind the notifications list on a phone, and lets it scroll again once it closes', async () => {
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <ToastProvider><MemoryRouter><NotificationBell variant="teacher" /></MemoryRouter></ToastProvider>
      </QueryClientProvider>,
    );
    const bell = await screen.findByRole('button', { name: 'Notifications' });
    expect(root.style.overflow, 'before it opens').toBe('');
    fireEvent.click(bell);
    expect(screen.getByRole('dialog', { name: 'Notifications' })).toBeTruthy();
    expect(root.style.overflow, 'while it is open').toBe('hidden');
    fireEvent.click(bell);
    await act(async () => { await new Promise(r => setTimeout(r, 0)); });
    expect(screen.queryByRole('dialog', { name: 'Notifications' })).toBeNull();
    expect(root.style.overflow, 'after it closes').toBe('');
  });

  it('holds the page still behind the private-file viewer, and lets it scroll again once it closes', () => {
    const photo = { id: 'f-a', kind: 'image', size: 1200, name: 'a.jpg' } as const;
    const load = async () => new Blob(['x'], { type: 'image/jpeg' });
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <Host popUp={close => <PrivateFileViewer files={[photo]} index={0} cacheKey={['lock-test']} load={load} onClose={close} />} />
      </QueryClientProvider>,
    );
    expect(root.style.overflow, 'before it opens').toBe('');
    fireEvent.click(screen.getByRole('button', { name: 'Open it' }));
    expect(root.style.overflow, 'while it is open').toBe('hidden');
    fireEvent.click(screen.getByRole('button', { name: 'Close it from the page', hidden: true }));
    expect(root.style.overflow, 'after it closes').toBe('');
  });

  it('holds the page still while the database diagram fills the screen, and lets it scroll again once it leaves full screen', () => {
    render(<DatabaseErd schema={{ database: 'kindercore', readAt: '2027-01-01T00:00:00Z', tables: [], relations: [] }} visibleNames={new Set()} onOpenTable={() => {}} />);
    expect(root.style.overflow, 'before full screen').toBe('');
    fireEvent.click(screen.getByRole('button', { name: 'Full screen' }));
    expect(root.style.overflow, 'in full screen').toBe('hidden');
    fireEvent.click(screen.getByRole('button', { name: 'Exit full screen' }));
    expect(root.style.overflow, 'after leaving full screen').toBe('');
  });
});
