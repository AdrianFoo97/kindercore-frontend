import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';

// Importing children from a file gives no choice about announcing them (staff-noticeboard.md AC-NB-76): the import pages
// send no “announce”, so the server's own rule decides — today's child is news, last year's isn't. The real import pages
// read a real (made-up) file; only the server is faked. The server's rule: the backend's students.schoolNews.test.ts.

type Sent = Record<string, unknown>;
const api = vi.hoisted(() => ({ createStudent: vi.fn(async (_p: Sent) => ({ id: 's-1', onboardingProgress: [] })) }));
vi.mock('../../api/students.js', async orig => ({
  ...(await orig<typeof import('../../api/students.js')>()),
  createStudent: (p: Sent) => api.createStudent(p), updateStudent: async () => ({}), patchOnboardingProgress: async () => ({}), completeOnboarding: async () => ({}),
}));
const lead = { id: 'lead-1', childName: 'Mia Example', childDob: '2021-06-01' };
vi.mock('../../api/leads.js', () => ({
  fetchLeads: async () => ({ items: [lead], total: 1, page: 1, pageSize: 2000 }),
  fetchLeadPhones: async () => [], submitLead: async () => ({ id: 'lead-2' }), updateLead: async () => ({}),
}));
const YEAR = new Date().getFullYear();
vi.mock('../../api/packages.js', async orig => ({
  ...(await orig<typeof import('../../api/packages.js')>()),
  fetchPackages: async () => [{ id: 'pkg-1', year: YEAR, programme: 'Full Day', age: YEAR - 2021, name: 'Full Day', price: 800 }],
}));
vi.stubGlobal('fetch', () => new Promise(() => {}));
const { default: ImportStudentsPage } = await import('../../pages/ImportStudentsPage.js');
const { default: ImportLeadsPage } = await import('../../pages/ImportLeadsPage.js');

beforeEach(() => api.createStudent.mockClear());

/** Opens the page and gives it this file, as choosing one does. */
function choose(page: React.ReactElement, csv: string) {
  const { container } = render(
    <QueryClientProvider client={new QueryClient()}><MemoryRouter>{page}</MemoryRouter></QueryClientProvider>,
  );
  const file = new File([csv], 'children.csv', { type: 'text/csv' });
  file.arrayBuffer = async () => new TextEncoder().encode(csv).buffer as ArrayBuffer; // jsdom's File has none
  fireEvent.change(container.querySelector('input[type="file"]')!, { target: { files: [file] } });
}
async function sent(): Promise<Sent> {
  await waitFor(() => expect(api.createStudent).toHaveBeenCalledTimes(1));
  return api.createStudent.mock.calls[0][0];
}

describe('Importing children — nothing about announcing them', () => {
  it('Import Students enrols the child without sending a choice (AC-NB-76)', async () => {
    choose(<ImportStudentsPage />, `childName,programme,startDate\nMia Example,Full Day,${YEAR}-12-08\n`);
    fireEvent.click(await screen.findByRole('button', { name: /^Import 1 student/ }));
    const child = await sent();
    expect(child).toMatchObject({ leadId: 'lead-1', packageId: 'pkg-1', startDate: `${YEAR}-12-08` });
    expect(child).not.toHaveProperty('announce');
    expect(screen.queryByText('Announce the good news to staff')).toBeNull();
  });

  it('Import Leads enrols the already-enrolled ones without sending a choice (AC-NB-76)', async () => {
    choose(<ImportLeadsPage />, `Child Name,Parent Phone,Child Date of Birth,Enrolment Year,Programme,Status\nMia Example,0123456789,2021-06-01,${YEAR},Full Day,ENROLLED\n`);
    fireEvent.click(await screen.findByRole('button', { name: /^Import 1 Lead/ }));
    const child = await sent();
    expect(child).toMatchObject({ leadId: 'lead-2', packageId: 'pkg-1' });
    expect(child).not.toHaveProperty('announce');
    expect(screen.queryByText('Announce the good news to staff')).toBeNull();
  });
});
