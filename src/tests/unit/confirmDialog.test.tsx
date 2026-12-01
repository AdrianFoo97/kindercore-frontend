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
