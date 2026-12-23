import { describe, it, expect, vi, afterEach } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { nextAfterRemoval, stepOption, untilScreenHasSaved } from '../../pages/planner/keepOpen';
import { LOCK_WHILE_SAVING, useKeepOpenSave } from '../../pages/planner/useKeepOpenSave';
import FormModal from '../../components/common/FormModal';

// The Planner's edit pop-ups stay open after Save (FB-136; operations-planner.md BR-PLAN-125 to 128; AC-PLAN-156 to 159):
// waiting for the saved copy (at most 5 seconds), stepping through the picker, where to go after a delete, and the
// close question — "Unsaved changes to ⟨name⟩. [Keep editing] [Don’t save] [Save]" — asked in place of the buttons.

afterEach(() => { vi.useRealTimers(); });

describe('Pop-ups that stay open — waiting for the saved copy', () => {
  it('is done once the list behind the pop-up has refreshed, one task later', async () => {
    let refreshed = false;
    const done = untilScreenHasSaved(Promise.resolve().then(() => { refreshed = true; }));
    await expect(done).resolves.toBe(true);
    expect(refreshed).toBe(true);
  });

  it('gives up after 5 seconds — offline the refresh never comes — and says so, so the pop-up keeps its draft', async () => {
    vi.useFakeTimers();
    let answer: boolean | null = null;
    void untilScreenHasSaved(new Promise(() => {})).then(v => { answer = v; });
    await vi.advanceTimersByTimeAsync(4999);
    expect(answer).toBeNull();
    // At 5 s it gives up — then one task more, for the screen to catch up.
    await vi.advanceTimersByTimeAsync(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(answer).toBe(false);
  });
});

describe('Pop-ups that stay open — the picker and deleting', () => {
  const items = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];

  it('‹ › step to the item before or after in the picker’s order — nothing past either end, nothing for an item not listed', () => {
    expect(stepOption(items, 'b', -1)?.id).toBe('a');
    expect(stepOption(items, 'b', 1)?.id).toBe('c');
    expect(stepOption(items, 'a', -1)).toBeNull();
    expect(stepOption(items, 'c', 1)).toBeNull();
    expect(stepOption(items, 'x', 1)).toBeNull();
  });

  it('after a delete goes to the next item, or the one before when it was the last — none when nothing is left', () => {
    expect(nextAfterRemoval(items, 'a')?.id).toBe('b');
    expect(nextAfterRemoval(items, 'c')?.id).toBe('b');
    expect(nextAfterRemoval([{ id: 'a' }], 'a')).toBeNull();
    expect(nextAfterRemoval(items, 'gone')?.id).toBe('a');
    expect(nextAfterRemoval([], 'gone')).toBeNull();
  });
});

/** A pop-up built the way the Planner's are: one field, Save that keeps it open, Close that asks first. */
function Editor({ onClose, onSave, fail = false, canSave = true }: { onClose: () => void; onSave: (v: string) => Promise<void>; fail?: boolean; canSave?: boolean }) {
  const [saved, setSaved] = useState('8 AM');
  const [value, setValue] = useState('8 AM');
  const [busy, setBusy] = useState(false);
  const dirty = value !== saved;
  const save = () => {
    if (!dirty) { keep.done(); return; }
    setBusy(true);
    void onSave(value).then(() => { setBusy(false); if (fail) { keep.failed(); return; } setSaved(value); keep.done(); });
  };
  const keep = useKeepOpenSave({ dirty, name: 'Aisyah', onClose, save, canSave, busy });
  return (
    <FormModal title="Teacher details" onClose={keep.requestClose} cancelLabel="Close" notice={keep.notice} footer={keep.footer}
      primary={{ label: busy ? 'Saving…' : 'Save', busy, onClick: keep.primaryClick }}>
      <fieldset disabled={busy} style={LOCK_WHILE_SAVING}>
        <label>Start <input aria-label="Start" value={value} onChange={e => setValue(e.target.value)} /></label>
      </fieldset>
    </FormModal>
  );
}
const show = (o: Partial<React.ComponentProps<typeof Editor>> = {}) => {
  const onClose = vi.fn();
  const onSave = o.onSave ?? vi.fn(async () => {});
  render(<Editor onClose={onClose} onSave={onSave} fail={o.fail} canSave={o.canSave} />);
  return { onClose, onSave };
};
const start = () => screen.getByRole('textbox', { name: 'Start' }) as HTMLInputElement;
const btn = (name: string) => screen.getByRole('button', { name }) as HTMLButtonElement;
const question = () => screen.queryByText('Unsaved changes to Aisyah.');

describe('Pop-ups that stay open — Save and Close (AC-PLAN-156, 157)', () => {
  it('Save keeps the pop-up open on the same item, showing the saved value and "Saved"', async () => {
    const { onClose, onSave } = show();
    fireEvent.change(start(), { target: { value: '8:15 AM' } });
    await act(async () => { fireEvent.click(btn('Save')); });
    expect(onSave).toHaveBeenCalledWith('8:15 AM');
    expect(screen.getByText('Saved')).toBeTruthy();
    expect(start().value).toBe('8:15 AM');
    expect(onClose).not.toHaveBeenCalled();
    // The next edit ends "Saved".
    fireEvent.change(start(), { target: { value: '9 AM' } });
    expect(screen.queryByText('Saved')).toBeNull();
  });

  it('Save with nothing changed sends nothing and stays open, saying "Saved"', () => {
    const { onClose, onSave } = show();
    fireEvent.click(btn('Save'));
    expect(onSave).not.toHaveBeenCalled();
    expect(screen.getByText('Saved')).toBeTruthy();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('with nothing unsaved, Close and Escape shut it without asking', () => {
    const { onClose } = show();
    fireEvent.click(btn('Close'));
    expect(onClose).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(2);
    expect(question()).toBeNull();
  });

  it('with an unsaved change, Close asks first in place of the buttons — Keep editing leaves it open with the change still there', () => {
    const { onClose } = show();
    fireEvent.change(start(), { target: { value: '8:15 AM' } });
    fireEvent.click(btn('Close'));
    expect(question()).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Close' })).toBeNull();
    // Focus goes to Save, the Return default.
    expect(document.activeElement).toBe(btn('Save'));
    fireEvent.click(btn('Keep editing'));
    expect(question()).toBeNull();
    expect(start().value).toBe('8:15 AM');
    expect(onClose).not.toHaveBeenCalled();
  });

  it('Escape asks first too — and Escape again on the question means keep editing', () => {
    const { onClose } = show();
    fireEvent.change(start(), { target: { value: '8:15 AM' } });
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(question()).toBeTruthy();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(question()).toBeNull();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('"Don’t save" closes it with nothing saved', () => {
    const { onClose, onSave } = show();
    fireEvent.change(start(), { target: { value: '8:15 AM' } });
    fireEvent.click(btn('Close'));
    fireEvent.click(btn('Don’t save'));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onSave).not.toHaveBeenCalled();
  });

  it('Save on the question saves the change, then closes', async () => {
    const { onClose, onSave } = show();
    fireEvent.change(start(), { target: { value: '8:15 AM' } });
    fireEvent.click(btn('Close'));
    await act(async () => { fireEvent.click(btn('Save')); });
    expect(onSave).toHaveBeenCalledWith('8:15 AM');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('when the save is refused, stays open with its normal buttons and the change kept — nothing closes', async () => {
    const { onClose } = show({ fail: true });
    fireEvent.change(start(), { target: { value: '8:15 AM' } });
    fireEvent.click(btn('Close'));
    await act(async () => { fireEvent.click(btn('Save')); });
    expect(onClose).not.toHaveBeenCalled();
    expect(question()).toBeNull();
    expect(btn('Close')).toBeTruthy();
    expect(start().value).toBe('8:15 AM');
  });

  it('keeps the question’s Save off while the change can’t be saved — Keep editing gets the focus', () => {
    show({ canSave: false });
    fireEvent.change(start(), { target: { value: '8:15 AM' } });
    fireEvent.click(btn('Close'));
    expect(btn('Save').disabled).toBe(true);
    expect(document.activeElement).toBe(btn('Keep editing'));
  });

  it('locks the form while saving and gives focus back to the field once it’s saved', async () => {
    let finish: () => void = () => {};
    show({ onSave: () => new Promise<void>(res => { finish = res; }) });
    fireEvent.change(start(), { target: { value: '8:15 AM' } });
    start().focus();
    fireEvent.click(btn('Save'));
    const fieldset = start().closest('fieldset') as HTMLFieldSetElement;
    expect(fieldset.disabled).toBe(true);
    expect(btn('Saving…')).toBeTruthy();
    // A disabled field drops its focus to the page, as a browser does.
    start().blur();
    await act(async () => { finish(); });
    expect(fieldset.disabled).toBe(false);
    expect(document.activeElement).toBe(start());
  });
});

describe('Pop-up frame — a notice of what Save will cause', () => {
  it('shows `noticeAbove` full width above the buttons, apart from the leading "Saved" slot', () => {
    render(<FormModal title="Subject details" onClose={() => {}} primary={{ label: 'Save anyway', onClick: () => {} }}
      notice={<span>Saved</span>} noticeAbove={<strong>3 Music lessons fall outside 8 AM–10 AM.</strong>}><p>Body</p></FormModal>);
    const statuses = screen.getAllByRole('status').map(s => s.textContent);
    expect(statuses).toContain('3 Music lessons fall outside 8 AM–10 AM.');
    expect(statuses).toContain('Saved');
    expect(screen.getByRole('button', { name: 'Save anyway' })).toBeTruthy();
  });
});
