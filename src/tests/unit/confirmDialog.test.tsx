import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import ConfirmDialog from '../../components/common/ConfirmDialog';

// The shared confirmation dialog's keyboard (design-guidelines: Return confirms a safe dialog; Escape cancels). Return in
// a text box is a new line — the Postpone dialog's optional reason box mustn't postpone the event mid-sentence — and
// Return on a button presses that button, never the dialog's confirm. A destructive dialog never confirms on Return.

function open(o: { destructive?: boolean; disabled?: boolean } = {}) {
  const onConfirm = vi.fn();
  const onCancel = vi.fn();
  const { unmount } = render(
    <ConfirmDialog title="Postpone “Sports day”?" confirmLabel="Postpone" destructive={o.destructive} disabled={o.disabled}
      message={<><label htmlFor="reason">Reason (optional)</label><textarea id="reason" /><input aria-label="Note" /></>}
      onConfirm={onConfirm} onCancel={onCancel} />,
  );
  return { onConfirm, onCancel, unmount };
}

describe('Confirmation dialog — the keyboard', () => {
  it('takes Return in a text box as a new line, never as confirming the dialog', () => {
    const { onConfirm } = open();
    const box = screen.getByLabelText('Reason (optional)');
    box.focus();
    fireEvent.keyDown(box, { key: 'Enter' });
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('still confirms a safe dialog on Return from anywhere else, cancels on Escape, and never confirms a destructive or switched-off one on Return', () => {
    const safe = open();
    fireEvent.keyDown(screen.getByLabelText('Note'), { key: 'Enter' });
    expect(safe.onConfirm).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(safe.onCancel).toHaveBeenCalledTimes(1);
    safe.unmount();

    const destructive = open({ destructive: true });
    fireEvent.keyDown(screen.getByLabelText('Note'), { key: 'Enter' });
    expect(destructive.onConfirm).not.toHaveBeenCalled();
    destructive.unmount();

    const off = open({ disabled: true });
    fireEvent.keyDown(screen.getByLabelText('Note'), { key: 'Enter' });
    expect(off.onConfirm).not.toHaveBeenCalled();
  });

  it('lets Return on a button press that button — not the dialog’s confirm', () => {
    const { onConfirm, onCancel } = open();
    const cancel = screen.getByRole('button', { name: 'Cancel' });
    fireEvent.keyDown(cancel, { key: 'Enter' });
    expect(onConfirm).not.toHaveBeenCalled();
    fireEvent.click(cancel);
    expect(onCancel).toHaveBeenCalledTimes(1);
  });
});

describe('Confirmation dialog — Return held down', () => {
  /** Presses Return on it; false when the dialog stopped the browser from acting on it (pressing the button, adding a line). */
  const pressesOn = (el: Element, held: boolean) => fireEvent.keyDown(el, { key: 'Enter', repeat: held });

  it('does nothing on a button while Return is still held from the press that opened the question — a fresh press works', () => {
    const { onConfirm } = open();
    for (const name of ['Postpone', 'Cancel']) {
      const button = screen.getByRole('button', { name });
      expect(pressesOn(button, true), `${name}, held`).toBe(false);
      expect(pressesOn(button, false), `${name}, fresh`).toBe(true);
    }
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('never confirms from elsewhere in the dialog while Return is held, and still adds lines in a text box', () => {
    const { onConfirm } = open();
    pressesOn(screen.getByLabelText('Note'), true);
    expect(pressesOn(screen.getByLabelText('Reason (optional)'), true), 'a held Return adds lines').toBe(true);
    expect(onConfirm).not.toHaveBeenCalled();
    pressesOn(screen.getByLabelText('Note'), false);
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });
});

describe('Confirmation dialog — while it works (FB-102 F2: Cancel reward)', () => {
  it('names what it is doing on the confirm button — “Cancelling…” — with both buttons off, and “Working…” when not told', () => {
    const props = { title: 'Cancel this reward?', message: 'Mei gets 80 points back.', confirmLabel: 'Cancel reward', destructive: true, loading: true, onConfirm: vi.fn(), onCancel: vi.fn() };
    const { unmount } = render(<ConfirmDialog {...props} loadingLabel="Cancelling…" />);
    const buttons = screen.getAllByRole('button');
    expect(screen.getByRole('button', { name: 'Cancelling…' })).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Cancel reward' })).toBeNull();
    for (const b of buttons) expect(b, b.textContent ?? '').toBeDisabled();
    unmount();
    render(<ConfirmDialog {...props} />);
    expect(screen.getByRole('button', { name: 'Working…' })).toBeDisabled();
  });

  it('shows its own label again once it is done', () => {
    render(<ConfirmDialog title="Cancel this reward?" message="Mei gets 80 points back." confirmLabel="Cancel reward" loadingLabel="Cancelling…" onConfirm={vi.fn()} onCancel={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Cancel reward' })).toBeEnabled();
    expect(screen.queryByText('Cancelling…')).toBeNull();
  });
});

// A third choice (the Training section's "Save your ticks for …?": Save, Discard, Cancel): altLabel + onAlt, red with
// altDestructive. It is never the default (focus and Return stay on the confirm button), and it is off with the others
// while the dialog works. Without altLabel there is no third button.
describe('Confirmation dialog — a third choice', () => {
  const ask = { title: 'Save your ticks for Jan – Jun 2026?', message: 'Unsaved ticks can’t be kept while you look at another semester.', confirmLabel: 'Save' };

  it('shows a third button that does only its own thing — never the default — and turns it off with the others while working', () => {
    const onConfirm = vi.fn(), onCancel = vi.fn(), onAlt = vi.fn();
    const { rerender } = render(<ConfirmDialog {...ask} altLabel="Discard" altDestructive onAlt={onAlt} onConfirm={onConfirm} onCancel={onCancel} />);
    expect(screen.getAllByRole('button').map(b => b.textContent).sort()).toEqual(['Cancel', 'Discard', 'Save']);
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Save' }));
    fireEvent.click(screen.getByRole('button', { name: 'Discard' }));
    expect(onAlt).toHaveBeenCalledTimes(1);
    expect(onConfirm).not.toHaveBeenCalled();
    expect(onCancel).not.toHaveBeenCalled();
    rerender(<ConfirmDialog {...ask} altLabel="Discard" altDestructive onAlt={onAlt} onConfirm={onConfirm} onCancel={onCancel} loading loadingLabel="Saving…" />);
    for (const name of ['Saving…', 'Discard', 'Cancel']) expect(screen.getByRole('button', { name })).toBeDisabled();
  });

  it('has no third button without one asked for', () => {
    render(<ConfirmDialog {...ask} onConfirm={vi.fn()} onCancel={vi.fn()} />);
    expect(screen.getAllByRole('button').map(b => b.textContent).sort()).toEqual(['Cancel', 'Save']);
  });
});
