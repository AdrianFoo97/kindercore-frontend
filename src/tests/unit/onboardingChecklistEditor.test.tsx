import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { ChecklistItem } from '../../pages/checklistItems.js';

// Settings → Staff onboarding: each step's When (pages/ChecklistEditor.tsx with `timed`; FB-109; ADR 0043; staff-onboarding.md
// BR-ONB-1 to 8, 49 to 51; AC-ONB-1, 35, 36, 39 to 41, 47; FB-141; UI-CONVENTIONS §5 "Settings → Staff onboarding"). A unit
// select per step — Any time, Before start (HR's list only), Day, Week, Month — and for a unit its number, kept as typed.
// Only the settings save is faked.

const api = vi.hoisted(() => ({ patchSetting: vi.fn(async (_key: string, _value: unknown) => ({})) }));
vi.mock('../../api/settings.js', async orig => ({ ...(await orig<typeof import('../../api/settings.js')>()), ...api }));
vi.mock('../../hooks/useIsMobile.js', () => ({ useIsMobile: () => ({ isMobile: false, isTablet: false, width: 1280 }) }));
vi.setConfig({ testTimeout: 20_000 });
const { default: ChecklistEditor } = await import('../../pages/ChecklistEditor.js');

const show = (items: ChecklistItem[], timed?: 'hr' | 'own') =>
  render(<ChecklistEditor settingKey="staff_onboarding_tasks" initialItems={items} isAdmin onSaved={() => {}} timed={timed} />);
const when = (task: string) => screen.getByRole('combobox', { name: `When: ${task}` }) as HTMLSelectElement;
const numberBox = (unit: 'Day' | 'Week' | 'Month', task: string) => screen.getByRole('textbox', { name: `${unit} number: ${task}` }) as HTMLInputElement;
const save = () => screen.getByRole('button', { name: 'Save changes' }) as HTMLButtonElement;
const saved = () => { const calls = api.patchSetting.mock.calls; return calls[calls.length - 1][1]; };

beforeEach(() => api.patchSetting.mockClear());

describe('Settings → Staff onboarding — each step’s When', () => {
  it('shows each step’s When as a unit and a number and saves a change with the step — Any time saves none, Day N as the number N, Week 6 as “week6” (AC-ONB-1, 39)', async () => {
    show([{ task: 'Read the handbook' }, { task: 'Meet your buddy', when: 'week1' }, { task: 'Probation review', when: 45 }], 'hr');
    expect([when('Read the handbook').value, when('Meet your buddy').value, when('Probation review').value]).toEqual(['any', 'week', 'day']);
    expect([numberBox('Week', 'Meet your buddy').value, numberBox('Day', 'Probation review').value]).toEqual(['1', '45']);
    expect(screen.queryByRole('textbox', { name: /number: Read the handbook/ })).toBeNull(); // Any time asks for no number
    fireEvent.change(when('Read the handbook'), { target: { value: 'week' } });
    fireEvent.change(numberBox('Week', 'Read the handbook'), { target: { value: '6' } });
    fireEvent.change(when('Meet your buddy'), { target: { value: 'any' } });
    fireEvent.click(save());
    await waitFor(() => expect(api.patchSetting).toHaveBeenCalledTimes(1));
    expect(api.patchSetting.mock.calls[0][0]).toBe('staff_onboarding_tasks');
    expect(saved()).toEqual([{ task: 'Read the handbook', when: 'week6' }, { task: 'Meet your buddy' }, { task: 'Probation review', when: 45 }]);
  });

  it('reads a list saved before flexible due times — First day, Week 1 and 2, Month 1 to 3, Before start, Day 45 — as Day 1, Week 1, Week 2, Month 1 to 3, Before start and Day 45 (AC-ONB-47)', () => {
    show([
      { task: 'a', when: 'firstDay' }, { task: 'b', when: 'week1' }, { task: 'c', when: 'week2' }, { task: 'd', when: 'month1' },
      { task: 'e', when: 'month2' }, { task: 'f', when: 'month3' }, { task: 'g', when: 'beforeStart' }, { task: 'h', when: 45 },
    ], 'hr');
    const read = (task: string) => { const c = when(task).value; const box = screen.queryByRole('textbox', { name: new RegExp(`number: ${task}$`) }) as HTMLInputElement | null; return box ? `${c} ${box.value}` : c; };
    expect(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].map(read)).toEqual(['day 1', 'week 1', 'week 2', 'month 1', 'month 2', 'month 3', 'beforeStart', 'day 45']);
  });

  it('keeps a wrong or empty number as typed, says which beside Save, and keeps Save off until it’s right (AC-ONB-40)', async () => {
    show([{ task: 'Probation review', when: 45 }], 'hr');
    fireEvent.change(numberBox('Day', 'Probation review'), { target: { value: '400' } });
    expect(numberBox('Day', 'Probation review').value).toBe('400');
    expect(screen.getByText('Use a whole number from 1 to 365.')).toBeTruthy();
    expect([save().disabled, save().title]).toEqual([true, 'Step 1: Use a whole number from 1 to 365.']);
    fireEvent.change(numberBox('Day', 'Probation review'), { target: { value: '' } });
    expect(screen.getByText('Enter a number.')).toBeTruthy();
    expect([save().disabled, save().title]).toEqual([true, 'Step 1 needs a number.']);
    fireEvent.change(numberBox('Day', 'Probation review'), { target: { value: '30' } });
    expect(save().disabled).toBe(false);
    fireEvent.click(save());
    await waitFor(() => expect(saved()).toEqual([{ task: 'Probation review', when: 30 }]));
  });

  it('keeps Day 60 when the unit changes to Week and says “Use a whole number from 1 to 52.” — back to Day it saves; “06” weeks saves as Week 6 (AC-ONB-41)', async () => {
    show([{ task: 'Probation review', when: 60 }, { task: 'Meet HR', when: 'week2' }], 'hr');
    fireEvent.change(when('Probation review'), { target: { value: 'week' } });
    expect(numberBox('Week', 'Probation review').value).toBe('60');
    expect(screen.getByText('Use a whole number from 1 to 52.')).toBeTruthy();
    expect(save().disabled).toBe(true);
    fireEvent.change(when('Probation review'), { target: { value: 'day' } });
    expect(numberBox('Day', 'Probation review').value).toBe('60');
    fireEvent.change(numberBox('Week', 'Meet HR'), { target: { value: '06' } });
    expect(save().disabled).toBe(false);
    fireEvent.click(save());
    await waitFor(() => expect(saved()).toEqual([{ task: 'Probation review', when: 60 }, { task: 'Meet HR', when: 'week6' }]));
  });

  it('choosing Week starts an empty number box — and Save waits for it', () => {
    show([{ task: 'Probation review' }], 'own');
    fireEvent.change(when('Probation review'), { target: { value: 'week' } });
    expect(numberBox('Week', 'Probation review').value).toBe('');
    expect(save().disabled).toBe(true);
  });

  it('offers Before start on HR’s list only; a step that already has it on their own list keeps it, labelled “(HR’s list only)” (AC-ONB-35, 36)', () => {
    const options = (task: string) => [...when(task).options].map(o => o.textContent);
    const hr = show([{ task: 'Order a uniform' }], 'hr');
    expect(options('Order a uniform')).toEqual(['Any time', 'Before start', 'Day', 'Week', 'Month']);
    hr.unmount();
    show([{ task: 'Read the handbook' }, { task: 'Sign the contract', when: 'beforeStart' }], 'own');
    expect(options('Read the handbook')).toEqual(['Any time', 'Day', 'Week', 'Month']);
    expect(options('Sign the contract')).toContain('Before start (HR’s list only)');
    expect(when('Sign the contract').value).toBe('beforeStart');
  });

  it('keeps a step’s When when its button is removed in the step pop-up', async () => {
    show([{ task: 'Open the EPF form', when: 'week2', linkLabel: 'Open form', linkUrl: 'https://example.test/epf' }], 'hr');
    fireEvent.click(screen.getByRole('button', { name: 'Edit “Open the EPF form”' }));
    const dialog = screen.getByRole('dialog', { name: 'Edit step' });
    expect((within(dialog).getByLabelText('When') as HTMLSelectElement).value).toBe('week');
    expect((within(dialog).getByRole('textbox', { name: /^Week number/ }) as HTMLInputElement).value).toBe('2');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Remove button' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Done' }));
    fireEvent.click(save());
    await waitFor(() => expect(saved()).toEqual([{ task: 'Open the EPF form', when: 'week2' }]));
  });

  it('gives a student checklist no When at all', () => {
    show([{ task: 'Collect the uniform' }]);
    expect(screen.queryByRole('combobox', { name: /When/ })).toBeNull();
  });
});

// A link saved before links had to be https (checklistItems.ts storedLinksOf; the server's rule in checklist.logic.ts): the
// step pop-up lets it stay as it is, so the list saves again; a new or changed http link gets the https reason.
describe('Settings → a checklist step whose link was saved before links had to be https', () => {
  const OLD = 'http://kindertech.example/handbook';
  const openStep = () => {
    show([{ task: 'Read the handbook', linkLabel: 'Open handbook', linkUrl: OLD }], 'hr');
    fireEvent.click(screen.getByRole('button', { name: 'Edit “Read the handbook”' }));
    return screen.getByRole('dialog', { name: 'Edit step' });
  };
  const done = (dialog: HTMLElement) => within(dialog).getByRole('button', { name: 'Done' }) as HTMLButtonElement;

  it('shows no error and leaves Done on when the old http link is left as it is — and the list saves with it', async () => {
    const dialog = openStep();
    const link = within(dialog).getByRole('textbox', { name: 'Link' }) as HTMLInputElement;
    expect(link.value).toBe(OLD);
    fireEvent.blur(link);
    expect(within(dialog).queryByRole('alert')).toBeNull();
    expect(done(dialog).disabled).toBe(false);
    fireEvent.click(done(dialog));
    fireEvent.click(save());
    await waitFor(() => expect(saved()).toEqual([{ task: 'Read the handbook', linkLabel: 'Open handbook', linkUrl: OLD }]));
  });

  it('says to use https and turns Done off when the link is changed to another http link', () => {
    const dialog = openStep();
    const link = within(dialog).getByRole('textbox', { name: 'Link' });
    fireEvent.change(link, { target: { value: 'http://kindertech.example/handbook-2026' } });
    fireEvent.blur(link);
    expect(within(dialog).getByRole('alert').textContent).toBe('Use a web address starting with https:// (or a page in the app starting with /).');
    expect(done(dialog).disabled).toBe(true);
  });
});
