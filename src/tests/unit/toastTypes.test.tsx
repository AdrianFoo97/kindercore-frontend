import { describe, it, expect } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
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
