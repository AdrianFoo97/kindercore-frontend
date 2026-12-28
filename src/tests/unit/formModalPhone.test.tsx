import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, within, fireEvent } from '@testing-library/react';

// A form pop-up on a phone (FormModal): a bottom sheet with a grabber by default — and, opted into with phone="popup",
// a centred card with the same Cancel / title / main-action header and no grabber (user, 2026-12-28, for the staff
// Timetable's task form: "use pop up instead of this"). A computer's dialog is the same either way. The real component
// runs; only the screen size is faked. The task form's own use of it: staffTimetableList.test.tsx.

const screenSize = vi.hoisted(() => ({ mobile: true }));
vi.mock('../../hooks/useIsMobile.js', () => ({
  useIsMobile: () => ({ isMobile: screenSize.mobile, isTablet: false, width: screenSize.mobile ? 390 : 1280 }),
}));
const { default: FormModal } = await import('../../components/common/FormModal.js');

const onClose = vi.fn();
const onAdd = vi.fn();
const open = (phone?: 'sheet' | 'popup') => render(
  <FormModal title="New task" onClose={onClose} primary={{ label: 'Add', onClick: onAdd }} phone={phone}>
    <label>Title <input /></label>
  </FormModal>,
);
/** The sheet's grabber: a 36 × 5 pill at the top. */
const grabberIn = (el: Element) => [...el.querySelectorAll('span')].find(s => s.style.width === '36px' && s.style.height === '5px') ?? null;

beforeEach(() => { screenSize.mobile = true; onClose.mockClear(); onAdd.mockClear(); });

describe('A form pop-up on a phone — sheet or centred pop-up', () => {
  it('with phone="popup" is a centred card — no grabber — with Cancel, the title and Add along its top', () => {
    open('popup');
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

  it('by default (and with phone="sheet") stays a bottom sheet with its grabber — every other form is unchanged', () => {
    for (const phone of [undefined, 'sheet'] as const) {
      const r = open(phone);
      const dialog = screen.getByRole('dialog', { name: 'New task' });
      expect(dialog.className, String(phone)).toBe('');
      expect(grabberIn(dialog), String(phone)).not.toBeNull();
      expect([dialog.style.position, dialog.style.bottom, dialog.style.borderRadius]).toEqual(['fixed', '0px', '16px 16px 0 0']);
      expect(within(dialog).getAllByRole('button').map(b => b.textContent)).toEqual(['Cancel', 'Add']);
      r.unmount();
    }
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
