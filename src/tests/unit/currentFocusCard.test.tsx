import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { MissionWithProgress } from '../../api/career-missions.js';

// Staff Home → Current focus (user's mock-up, 2026-12-24): one row — the next step toward their next role, a quiet
// “Required” chip when it's required (a screen reader hears it in the row's name instead). The heading is just “Current
// focus” — nothing beside it. No next step (top role, or all done) → no section. Tapping the row opens the step's details
// in the Mission Board's pop-up, over Home (the user, 2026-12-31: "click on this on home page should show a pop up of the
// mission") — Home stays put, and there's no “Pin as focus” there.
// nextStep() picks the step: the next role's first unfinished required step in board order, else its first unfinished one.
// The card, the pop-up and nextStep() run for real; only the mission categories' request is faked.

vi.mock('../../api/mission-categories.js', async orig => ({
  ...(await orig<typeof import('../../api/mission-categories.js')>()), fetchMissionCategories: async () => [],
}));
const { default: CurrentFocus, nextStep } = await import('../../pages/teacherHome/CurrentFocus.js');
const { default: MissionDetailPopup } = await import('../../pages/career/MissionDetailPopup.js');

/** A step as Home has it: the whole mission from their career page. */
const step = (title: string, required: boolean): MissionWithProgress => ({
  id: `m-${title}`, positionId: 'p-senior', title, category: 'TEACHING' as never, description: `What “${title}” asks of you.`,
  whyItMatters: null, difficulty: 'BASIC', evidenceRequirements: null, required, highPriority: false, requiresApproval: false,
  displayOrder: 1, deletedAt: null, createdAt: '2026-12-01T00:00:00Z', updatedAt: '2026-12-01T00:00:00Z', progress: null, positionName: 'Senior teacher',
});
/** Where the app is — the pop-up must leave Home where it is. */
function Where() { return <output data-testid="where">{useLocation().pathname}</output>; }
const show = (s: MissionWithProgress | null) => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter initialEntries={['/teachers/t-1']}><CurrentFocus step={s} /><Where /></MemoryRouter>
  </QueryClientProvider>,
);

describe('Staff Home — the Current focus card', () => {
  it('shows the next step, marks a required one “Required” for the eye only, and opens its details in a pop-up over Home — its title and description, no “Pin as focus” — staying on Home', async () => {
    show(step('Lead a parent workshop', true));
    expect(screen.getByRole('heading', { level: 2, name: 'Current focus' })).toBeTruthy();
    const row = screen.getByRole('button', { name: 'Lead a parent workshop, required. Open mission details' });
    expect(row.textContent).toBe('Lead a parent workshopRequired');
    expect(within(row).getByText('Required').getAttribute('aria-hidden')).toBe('true');
    fireEvent.click(row);
    const popup = await screen.findByRole('dialog');
    expect(within(popup).getByText('Lead a parent workshop')).toBeTruthy();
    expect(within(popup).getByText('What “Lead a parent workshop” asks of you.')).toBeTruthy();
    expect(within(popup).queryByRole('button', { name: /pin as focus|remove as focus/i })).toBeNull();
    expect(screen.getByTestId('where').textContent).toBe('/teachers/t-1');
  });

  it('closes the pop-up with ✕ or Escape and puts the focus back on the step row', async () => {
    show(step('Lead a parent workshop', true));
    const row = screen.getByRole('button', { name: 'Lead a parent workshop, required. Open mission details' });
    fireEvent.click(row);
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(row);
    fireEvent.click(row);
    fireEvent.keyDown(await screen.findByRole('dialog'), { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(row);
    expect(screen.getByTestId('where').textContent).toBe('/teachers/t-1');
  });

  it('a step that isn’t required has no chip, and its name doesn’t say “required”', () => {
    show(step('Observe a colleague', false));
    const row = screen.getByRole('button', { name: 'Observe a colleague. Open mission details' });
    expect(row.textContent).toBe('Observe a colleague');
    expect(screen.queryByText('Required')).toBeNull();
  });

  it('has nothing beside the heading — the step row is the section’s only control', () => {
    show(step('Observe a colleague', false));
    const section = screen.getByRole('region', { name: 'Current focus' });
    expect(within(section).getByRole('heading', { level: 2 }).textContent).toBe('Current focus');
    // All the section says is its heading and the step row: no link, button or note beside the heading.
    const buttons = within(section).getAllByRole('button');
    expect(buttons.map(b => b.getAttribute('aria-label'))).toEqual(['Observe a colleague. Open mission details']);
    expect(within(section).queryAllByRole('link')).toHaveLength(0);
    expect(section.textContent).toBe('Current focus' + buttons[0].textContent);
  });

  it('shows nothing at all when there is no next step', () => {
    const { container } = show(null);
    // Only the test's own address line is left.
    expect(container.textContent).toBe(screen.getByTestId('where').textContent);
    expect(screen.queryByRole('region', { name: 'Current focus' })).toBeNull();
  });
});

describe('Staff Home — which step Current focus shows', () => {
  const m = (id: string, over: { positionId?: string; required?: boolean; displayOrder?: number; status?: string } = {}) => ({
    title: id, positionId: over.positionId ?? 'p-senior', required: over.required ?? false,
    displayOrder: over.displayOrder ?? 0, progress: over.status ? { status: over.status } : null,
  });

  it('picks the next role’s first unfinished required step in board order, ahead of an earlier optional one', () => {
    const missions = [
      m('optional first', { displayOrder: 1 }),
      m('required later', { displayOrder: 3, required: true }),
      m('required earlier', { displayOrder: 2, required: true }),
    ];
    expect(nextStep(missions, 'p-senior')?.title).toBe('required earlier');
  });

  it('skips finished steps and other roles’ steps; with no required step left, takes the first unfinished one', () => {
    const missions = [
      m('done required', { displayOrder: 1, required: true, status: 'COMPLETED' }),
      m('other role required', { displayOrder: 0, required: true, positionId: 'p-lead' }),
      m('optional b', { displayOrder: 5 }),
      m('optional a', { displayOrder: 4, status: 'IN_PROGRESS' }),
    ];
    expect(nextStep(missions, 'p-senior')?.title).toBe('optional a');
  });

  it('gives no step at the top role (no next role) or once every step is done', () => {
    expect(nextStep([m('x', { required: true })], null)).toBeNull();
    expect(nextStep([m('x', { required: true })], undefined)).toBeNull();
    expect(nextStep([m('x', { status: 'COMPLETED' })], 'p-senior')).toBeNull();
    expect(nextStep([], 'p-senior')).toBeNull();
  });
});

describe('A mission’s pop-up — the keyboard stays inside it', () => {
  it('keeps Tab and Shift+Tab inside the pop-up — from its last control back to the first, from the first to the last, and back in from behind it', async () => {
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <MemoryRouter>
          <button type="button">Behind the pop-up</button>
          <MissionDetailPopup mission={step('Lead a parent workshop', true)} onClose={() => {}} isTargeted={false} onToggleTarget={() => {}} />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    const dialog = await screen.findByRole('dialog');
    const controls = [...dialog.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), input, select, textarea, [tabindex]:not([tabindex="-1"])')]
      .filter(el => el !== dialog);
    expect(controls.length, 'a Close and a Pin at least').toBeGreaterThanOrEqual(2);
    const [first, last] = [controls[0], controls[controls.length - 1]];
    const tab = (shiftKey = false) => fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Tab', shiftKey });
    last.focus();
    tab();
    expect(document.activeElement, 'Tab from the last control').toBe(first);
    tab(true);
    expect(document.activeElement, 'Shift+Tab from the first control').toBe(last);
    screen.getByRole('button', { name: 'Behind the pop-up' }).focus();
    tab();
    expect(dialog.contains(document.activeElement), 'Tab from behind the pop-up comes back into it').toBe(true);
  });
});
