import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { ChecklistItem } from '../../pages/checklistItems.js';

// Settings → Staff onboarding: each step's When (pages/ChecklistEditor.tsx with `timed`; FB-109; ADR 0043; staff-onboarding.md
// BR-ONB-1 to 8; AC-ONB-1, 2, 35, 36; UI-CONVENTIONS §5 "Settings → Staff onboarding"). A dropdown per step, "A day number…"
// with its own field kept as typed, Before start on HR's list only. Only the settings save is faked.

const api = vi.hoisted(() => ({ patchSetting: vi.fn(async (_key: string, _value: unknown) => ({})) }));
vi.mock('../../api/settings.js', async orig => ({ ...(await orig<typeof import('../../api/settings.js')>()), ...api }));
vi.mock('../../hooks/useIsMobile.js', () => ({ useIsMobile: () => ({ isMobile: false, isTablet: false, width: 1280 }) }));
const { default: ChecklistEditor } = await import('../../pages/ChecklistEditor.js');

const show = (items: ChecklistItem[], timed?: 'hr' | 'own') =>
  render(<ChecklistEditor settingKey="staff_onboarding_tasks" initialItems={items} isAdmin onSaved={() => {}} timed={timed} />);
const when = (task: string) => screen.getByRole('combobox', { name: `When: ${task}` }) as HTMLSelectElement;
const dayBox = (task: string) => screen.getByRole('textbox', { name: `Day number: ${task}` }) as HTMLInputElement;
const save = () => screen.getByRole('button', { name: 'Save changes' }) as HTMLButtonElement;
const saved = () => { const calls = api.patchSetting.mock.calls; return calls[calls.length - 1][1]; };

beforeEach(() => api.patchSetting.mockClear());

describe('Settings → Staff onboarding — each step’s When', () => {
  it('shows each step’s When and saves a change with the step — Any time saves none, a day number as a number (AC-ONB-1)', async () => {
    show([{ task: 'Read the handbook' }, { task: 'Meet your buddy', when: 'week1' }, { task: 'Probation review', when: 45 }], 'hr');
    expect([when('Read the handbook').value, when('Meet your buddy').value, when('Probation review').value]).toEqual(['any', 'week1', 'day']);
    expect(dayBox('Probation review').value).toBe('45');
    fireEvent.change(when('Read the handbook'), { target: { value: 'month2' } });
    fireEvent.change(when('Meet your buddy'), { target: { value: 'any' } });
    fireEvent.click(save());
    await waitFor(() => expect(api.patchSetting).toHaveBeenCalledTimes(1));
    expect(api.patchSetting.mock.calls[0][0]).toBe('staff_onboarding_tasks');
    expect(saved()).toEqual([{ task: 'Read the handbook', when: 'month2' }, { task: 'Meet your buddy' }, { task: 'Probation review', when: 45 }]);
  });

  it('keeps a wrong or empty day number as typed, says which, and keeps Save off until it’s right (AC-ONB-2)', async () => {
    show([{ task: 'Probation review', when: 45 }], 'hr');
    fireEvent.change(dayBox('Probation review'), { target: { value: '400' } });
    expect(dayBox('Probation review').value).toBe('400');
    expect(screen.getByText('Use a whole number from 1 to 365.')).toBeTruthy();
    expect([save().disabled, save().title]).toEqual([true, 'Fix the day numbers first.']);
    fireEvent.change(dayBox('Probation review'), { target: { value: '' } });
    expect(screen.getByText('Enter a day number.')).toBeTruthy();
    expect(save().disabled).toBe(true);
    fireEvent.change(dayBox('Probation review'), { target: { value: '30' } });
    expect(save().disabled).toBe(false);
    fireEvent.click(save());
    await waitFor(() => expect(saved()).toEqual([{ task: 'Probation review', when: 30 }]));
  });

  it('choosing “A day number…” starts an empty day field — and Save waits for it', () => {
    show([{ task: 'Probation review' }], 'own');
    fireEvent.change(when('Probation review'), { target: { value: 'day' } });
    expect(dayBox('Probation review').value).toBe('');
    expect(save().disabled).toBe(true);
  });

  it('offers Before start on HR’s list only; a step that already has it on their own list keeps it, labelled “(HR’s list only)” (AC-ONB-35, 36)', () => {
    const options = (task: string) => [...when(task).options].map(o => o.textContent);
    const hr = show([{ task: 'Order a uniform' }], 'hr');
    expect(options('Order a uniform')).toContain('Before start');
    hr.unmount();
    show([{ task: 'Read the handbook' }, { task: 'Sign the contract', when: 'beforeStart' }], 'own');
    expect(options('Read the handbook').some(o => /Before start/.test(o!))).toBe(false);
    expect(options('Sign the contract')).toContain('Before start (HR’s list only)');
    expect(when('Sign the contract').value).toBe('beforeStart');
  });

  it('keeps a step’s When when its button is removed in the step pop-up', async () => {
    show([{ task: 'Open the EPF form', when: 'week2', linkLabel: 'Open form', linkUrl: 'https://example.test/epf' }], 'hr');
    fireEvent.click(screen.getByRole('button', { name: 'Edit “Open the EPF form”' }));
    const dialog = screen.getByRole('dialog', { name: 'Edit step' });
    expect((within(dialog).getByLabelText('When') as HTMLSelectElement).value).toBe('week2');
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
