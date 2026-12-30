import { describe, it, expect } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

// Staff Home → Current focus (user's mock-up, 2026-12-24): one row — the next step toward their next role, a quiet
// “Required” chip when it's required (a screen reader hears it in the link's name instead), and a tap to My career.
// The heading is just “Current focus” — nothing beside it. No next step (top role, or all done) → no section.
// nextStep() picks the step: the next role's first unfinished required step in board order, else its first unfinished one.
// The card and nextStep() run for real.

const { default: CurrentFocus, nextStep } = await import('../../pages/teacherHome/CurrentFocus.js');

const show = (step: { title: string; required: boolean } | null) =>
  render(<MemoryRouter><CurrentFocus step={step} careerHref="/teachers/t-1/career" /></MemoryRouter>);

describe('Staff Home — the Current focus card', () => {
  it('shows the next step, marks a required one “Required” for the eye only, and opens My career', () => {
    show({ title: 'Lead a parent workshop', required: true });
    expect(screen.getByRole('heading', { level: 2, name: 'Current focus' })).toBeTruthy();
    const row = screen.getByRole('link', { name: 'Lead a parent workshop, required. Open My career' });
    expect(row.getAttribute('href')).toBe('/teachers/t-1/career');
    expect(row.textContent).toBe('Lead a parent workshopRequired');
    expect(within(row).getByText('Required').getAttribute('aria-hidden')).toBe('true');
  });

  it('a step that isn’t required has no chip, and its name doesn’t say “required”', () => {
    show({ title: 'Observe a colleague', required: false });
    const row = screen.getByRole('link', { name: 'Observe a colleague. Open My career' });
    expect(row.textContent).toBe('Observe a colleague');
    expect(screen.queryByText('Required')).toBeNull();
  });

  it('has nothing beside the heading — the step row is the section’s only link', () => {
    show({ title: 'Observe a colleague', required: false });
    const section = screen.getByRole('region', { name: 'Current focus' });
    expect(within(section).getByRole('heading', { level: 2 }).textContent).toBe('Current focus');
    // All the section says is its heading and the step row: no link, button or note beside the heading.
    const links = within(section).getAllByRole('link');
    expect(links.map(l => l.getAttribute('aria-label'))).toEqual(['Observe a colleague. Open My career']);
    expect(within(section).queryAllByRole('button')).toHaveLength(0);
    expect(section.textContent).toBe('Current focus' + links[0].textContent);
  });

  it('shows nothing at all when there is no next step', () => {
    const { container } = show(null);
    expect(container.textContent).toBe('');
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
