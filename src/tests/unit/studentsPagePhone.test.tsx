import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { Student } from '../../types/index.js';

// All Students on a phone (the user, 2027-01-02: "Manager view pages must work on a phone"): each child shows as a card,
// and a tap anywhere on it opens the child's page, as a table row does on a computer. The card isn't a button itself (it
// holds the ⋮ button, and a button inside a button is lost on screen readers, WCAG 4.1.2): the child's name is a real link
// to their page, which is what Tab, Enter and screen readers use. The ⋮ opens the menu and stays on the list. Only the
// server's answer is faked; the page renders for real.

const api = vi.hoisted(() => ({ students: [] as unknown[] }));
vi.mock('../../api/students.js', async importOriginal => ({
  ...(await importOriginal<typeof import('../../api/students.js')>()),
  fetchStudents: async () => ({ items: api.students, total: api.students.length, page: 1, pageSize: 1000 }),
}));
const { default: StudentsPage } = await import('../../pages/StudentsPage.js');

const student = (id: string, childName: string): Student => ({
  id, leadId: `l-${id}`, enrolmentYear: 2026, enrolmentMonth: 1, packageId: 'p-1', enrolledAt: '2026-01-05T00:00:00Z',
  startDate: null, notes: null, monthlyFee: null, feeOverridden: false, ageOffset: 0, onboardingProgress: null,
  onboardingCompleted: true, withdrawnAt: null, withdrawReason: null, rfid: null, status: 'active', createdAt: '2026-01-05T00:00:00Z',
  siblings: [], lead: { childName, childDob: '2021-03-14', parentPhone: '0123456789', submittedAt: '2025-11-01T00:00:00Z' },
  package: { name: 'Full day', programme: 'Full day', age: 5, year: 2026 },
});

let at = '';
function Where() { const l = useLocation(); at = l.pathname; return null; }
function open() {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={['/students']}>
        <Routes>
          <Route path="/students" element={<StudentsPage />} />
          <Route path="/students/:id" element={<p>A child’s page</p>} />
        </Routes>
        <Where />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}
/** The child's name on their card: a link to their page. */
const nameLink = (name: string) => screen.findByRole('link', { name });
/** Every element around `el`, up to the page, that acts as a button or sits in the Tab order: none should. */
const clickableAround = (el: HTMLElement) => {
  const found: string[] = [];
  for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
    if (p.getAttribute('role') === 'button' || p.hasAttribute('tabindex') || p.tagName === 'BUTTON' || p.tagName === 'A') found.push(p.outerHTML.slice(0, 80));
  }
  return found;
};
/** The card around a child's name: the nearest part that also holds its ⋮. */
const card = async (name: string) => {
  let el: HTMLElement | null = await nameLink(name);
  while (el && !el.querySelector('button')) el = el.parentElement;
  expect(el, `${name}’s card with its ⋮`).not.toBeNull();
  return el!;
};

const desktop = window.innerWidth;
beforeEach(() => {
  window.innerWidth = 390;
  api.students = [student('s-1', 'Aisyah binti Ahmad'), student('s-2', 'Adrian Foo Jun Wei')];
});
afterEach(() => { window.innerWidth = desktop; });

describe('All Students on a phone — a child’s card opens their page', () => {
  it('opens the child’s page when their card is tapped, not only its name', async () => {
    open();
    fireEvent.click(await card('Aisyah binti Ahmad'));
    expect(at).toBe('/students/s-1');
    expect(screen.getByText('A child’s page')).toBeInTheDocument();
  });

  it('opens the child’s page from the keyboard too — their name is a link, reached with Tab — and the card itself isn’t a button', async () => {
    open();
    const link = await nameLink('Aisyah binti Ahmad');
    expect(link).toHaveAttribute('href', '/students/s-1');
    expect(link.tabIndex, 'the link is in the Tab order').toBe(0);
    link.focus();
    expect(document.activeElement).toBe(link);
    // jsdom doesn't turn Enter on a link into a click as a browser does; the click is what Enter sends.
    fireEvent.click(link);
    expect(at).toBe('/students/s-1');
  });

  it('keeps the card itself out of the Tab order and not a button, since its ⋮ is a button inside it', async () => {
    open();
    expect(clickableAround(await nameLink('Aisyah binti Ahmad'))).toEqual([]);
    expect(screen.queryByRole('button', { name: /Aisyah binti Ahmad/ })).toBeNull();
  });

  it('opens the card’s menu from its ⋮ and stays on the list', async () => {
    open();
    const aisyah = await card('Aisyah binti Ahmad');
    const dots = within(aisyah).getByRole('button');
    fireEvent.click(dots);
    expect(at).toBe('/students');
    expect(screen.getByRole('button', { name: /Withdraw/ })).toBeInTheDocument();
  });

  it('shows the initials of the first two words of the child’s name on the card — “Adrian Foo Jun Wei” is AF', async () => {
    open();
    const adrian = await card('Adrian Foo Jun Wei');
    expect(within(adrian).getByText('AF')).toBeInTheDocument();
  });
});
