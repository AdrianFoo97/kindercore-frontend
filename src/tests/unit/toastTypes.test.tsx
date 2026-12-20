import { describe, it, expect, vi, afterEach } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { ToastProvider, useToast, type ToastType } from '../../components/common/Toast.js';

// The pop-up message at the top (Toast): done (green tick), failed (red, read out at once), and a heads-up ("info") with
// nothing to celebrate — e.g. what opening a timetable left out (operations-planner.md BR-PLAN-63). A heads-up must not
// look like a failure, nor like a success.

function Shows({ type }: { type?: ToastType }) {
  const { showToast } = useToast();
  return <button type="button" onClick={() => showToast('3 blocks are on Lea, who has left.', type)}>Go</button>;
}
const show = (type?: ToastType) => {
  const r = render(<ToastProvider><Shows type={type} /></ToastProvider>);
  fireEvent.click(screen.getByRole('button', { name: 'Go' }));
  const box = screen.getByText('3 blocks are on Lea, who has left.').closest('.kc-toast') as HTMLElement;
  return { ...r, box, look: [box.getAttribute('role'), box.style.background, box.querySelector('svg')!.getAttribute('data-icon')] };
};

describe('Toast — the three kinds of message', () => {
  it('a heads-up (info) is a calm dark status with an “i” — never red, never a tick', () => {
    expect(show('info').look).toEqual(['status', 'rgb(15, 23, 42)', 'circle-info']);
  });

  it('a success is a dark status with a tick (the default); a failure is red and read out at once', () => {
    const ok = show();
    expect(ok.look).toEqual(['status', 'rgb(15, 23, 42)', 'circle-check']);
    ok.unmount();
    expect(show('error').look).toEqual(['alert', 'rgb(185, 28, 28)', 'circle-xmark']);
  });
});

describe('Toast — how long it stays', () => {
  afterEach(() => { vi.useRealTimers(); });
  /** Two buttons, each showing its own message; the first one's has a “View”. */
  function Two({ onView }: { onView: () => void }) {
    const { showToast } = useToast();
    return (
      <>
        <button type="button" onClick={() => showToast('First message', 'success', undefined, { label: 'View', onClick: onView })}>One</button>
        <button type="button" onClick={() => showToast('Second message')}>Two</button>
      </>
    );
  }
  function start() {
    vi.useFakeTimers();
    const onView = vi.fn();
    render(<ToastProvider><Two onView={onView} /></ToastProvider>);
    return { onView, tap: (name: string) => fireEvent.click(screen.getByRole('button', { name })), wait: (ms: number) => act(() => { vi.advanceTimersByTime(ms); }) };
  }

  it('gives a second message its own full 5 seconds — the first one’s time never takes it away early', () => {
    const { tap, wait } = start();
    tap('One');
    wait(4000);
    expect(screen.getByText('First message')).toBeTruthy();
    tap('Two');
    expect(screen.queryByText('First message')).toBeNull();
    wait(4999);
    expect(screen.getByText('Second message')).toBeTruthy();
    wait(1);
    expect(screen.queryByText('Second message')).toBeNull();
  });

  it('goes away when dismissed or when its action is pressed, and the next message still gets its full 5 seconds', () => {
    for (const close of ['Dismiss', 'View']) {
      const { tap, wait, onView } = start();
      tap('One');
      wait(3000);
      tap(close);
      expect(onView, close).toHaveBeenCalledTimes(close === 'View' ? 1 : 0);
      expect(screen.queryByText('First message'), close).toBeNull();
      tap('Two');
      wait(4999);
      expect(screen.getByText('Second message'), close).toBeTruthy();
      wait(1);
      expect(screen.queryByText('Second message'), close).toBeNull();
      cleanup();
    }
  });
});
