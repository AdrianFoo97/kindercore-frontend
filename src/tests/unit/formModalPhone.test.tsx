import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, within, fireEvent } from '@testing-library/react';

// A form pop-up on a phone (FormModal): always a centred card with Cancel / title / main action along its top — never
// a bottom sheet with a grabber (user, 2026-12-30: "use popup in center or new page instead"). Escape asks the caller
// to close; a tap on the backdrop closes only a read-only pop-up (no main action), never a form. A computer's dialog is
// unchanged. The real component runs; only the screen size is faked. The task form's own use of it:
// staffTimetableList.test.tsx.

const screenSize = vi.hoisted(() => ({ mobile: true }));
vi.mock('../../hooks/useIsMobile.js', () => ({
  useIsMobile: () => ({ isMobile: screenSize.mobile, isTablet: false, width: screenSize.mobile ? 390 : 1280 }),
}));
const { default: FormModal } = await import('../../components/common/FormModal.js');

const onClose = vi.fn();
const onAdd = vi.fn();
const open = (phone?: 'popup') => render(
  <FormModal title="New task" onClose={onClose} primary={{ label: 'Add', onClick: onAdd }} phone={phone}>
    <label>Title <input /></label>
  </FormModal>,
);
/** The old bottom sheet's grabber: a 36 × 5 pill at the top. */
const grabberIn = (el: Element) => [...el.querySelectorAll('span')].find(s => s.style.width === '36px' && s.style.height === '5px') ?? null;

beforeEach(() => { screenSize.mobile = true; onClose.mockClear(); onAdd.mockClear(); });

describe('A form pop-up on a phone — a centred pop-up, never a bottom sheet', () => {
  it('is a centred card — no grabber — with Cancel, the title and Add along its top', () => {
    open();
    const dialog = screen.getByRole('dialog', { name: 'New task' });
    expect(dialog.className).toBe('kc-popup');
    expect(grabberIn(dialog)).toBeNull();
    const backdrop = dialog.parentElement as HTMLElement;
    expect([backdrop.style.position, backdrop.style.display, backdrop.style.alignItems, backdrop.style.justifyContent]).toEqual(['fixed', 'flex', 'center', 'center']);
    expect([dialog.style.maxWidth, dialog.style.borderRadius]).toEqual(['420px', '20px']);
    // The header row: Cancel on the left, the title in the middle, Add on the right — nothing above it.
    const header = dialog.firstElementChild as HTMLElement;
    expect(within(header).getAllByRole('button').map(b => b.textContent)).toEqual(['Cancel', 'Add']);
    expect(within(header).getByRole('heading', { level: 2 }).textContent).toBe('New task');
    // The form is below, inside the card.
    expect(within(dialog).getByLabelText('Title')).toBeTruthy();
    fireEvent.click(within(header).getByRole('button', { name: 'Add' }));
    expect(onAdd).toHaveBeenCalledTimes(1);
    fireEvent.click(within(header).getByRole('button', { name: 'Cancel' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('ignores a tap on the backdrop when it has a main action (a form) — Escape still closes it', () => {
    open();
    const backdrop = screen.getByRole('dialog', { name: 'New task' }).parentElement as HTMLElement;
    fireEvent.pointerDown(backdrop);
    fireEvent.click(backdrop);
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog', { name: 'New task' })).toBeTruthy();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('closes a read-only pop-up on a tap on the backdrop — but not on a tap inside it, or a drag out of it', () => {
    render(<FormModal title="About this page" onClose={onClose}><p>Read me</p></FormModal>);
    const dialog = screen.getByRole('dialog', { name: 'About this page' });
    const backdrop = dialog.parentElement as HTMLElement;
    const text = within(dialog).getByText('Read me');
    fireEvent.pointerDown(text);
    fireEvent.click(text);
    fireEvent.pointerDown(text);
    fireEvent.click(backdrop);
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.pointerDown(backdrop);
    fireEvent.click(backdrop);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('on a computer is the same dialog either way — never the phone pop-up or sheet', () => {
    screenSize.mobile = false;
    const popup = open('popup');
    const a = screen.getByRole('dialog', { name: 'New task' });
    expect(a.className).not.toBe('kc-popup');
    expect(grabberIn(a)).toBeNull();
    const html = a.outerHTML;
    popup.unmount();
    open();
    expect(screen.getByRole('dialog', { name: 'New task' }).outerHTML).toBe(html);
  });
  it('colours Cancel and the main action in the staff app’s violet when given an accent, and the admin indigo otherwise', () => {
    // The header row: the title's row, with Cancel and Add.
    const colours = () => within(within(screen.getByRole('dialog', { name: 'New task' })).getByRole('heading', { level: 2 }).parentElement as HTMLElement)
      .getAllByRole('button').map(b => b.style.color);
    const plain = open();
    expect(colours()).toEqual(['rgb(90, 103, 216)', 'rgb(90, 103, 216)']);
    plain.unmount();
    render(
      <FormModal title="New task" onClose={onClose} primary={{ label: 'Add', onClick: onAdd }} accent="#7c3aed">
        <label>Title <input /></label>
      </FormModal>,
    );
    expect(colours()).toEqual(['rgb(124, 58, 237)', 'rgb(124, 58, 237)']);
  });
});
