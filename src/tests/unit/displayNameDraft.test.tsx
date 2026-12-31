import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { forgetAllDrafts } from '../../utils/formDrafts.js';
import type { SignedInUser } from '../../utils/signedInUser.js';

// My Profile → “The name others see” keeps a half-typed name like every staff form (ADR 0091; staff-form-drafts.md
// BR-DRAFT-1, 6, 11): leaving My Profile mid-edit keeps it in the app's memory, and coming back the editor is open again
// with it; Cancel asks before throwing a change away; if the saved name changed meanwhile, the kept one is dropped and the
// page says so above the profile card, until they press the pencil again. My Profile, the editor and the draft store run for
// real; only the server's answers and the toast are faked.

const api = vi.hoisted(() => ({ save: vi.fn(async (displayName: string | null) => ({ displayName })) }));
vi.mock('../../api/profilePhoto.js', async orig => ({
  ...(await orig<typeof import('../../api/profilePhoto.js')>()), saveMyDisplayName: api.save, fetchMyPhoto: async () => null,
}));
vi.mock('../../components/common/Toast.js', () => ({ useToast: () => ({ showToast: () => {} }) }));
vi.mock('../../api/points.js', async orig => ({
  ...(await orig<typeof import('../../api/points.js')>()), fetchStandings: async () => ({ onBoard: true, rows: [], me: null }),
}));
vi.mock('../../api/career-missions.js', async orig => ({
  ...(await orig<typeof import('../../api/career-missions.js')>()), fetchTeacherCareer: async () => ({ currentPosition: { name: 'Class Teacher' } }),
}));
vi.mock('../../api/planner.js', async orig => ({ ...(await orig<typeof import('../../api/planner.js')>()), fetchTeachers: async () => [] }));
const { default: TeacherMySettingsPage } = await import('../../pages/TeacherMySettingsPage.js');

const DRAFT_CHANGED = 'This was changed since you left it, so your changes weren’t kept.';
/** My Profile's own words for it (the designer, 2026-12-31). */
const NAME_CHANGED = 'Your display name was changed since you left it, so your changes weren’t kept.';
const MEI = { id: 'u-mei', email: 'mei@kindertech.test', name: 'Tan Mei Ling', role: 'USER', teacherId: 't-mei', displayName: 'Mei' };
const signedIn = (over: Partial<SignedInUser> = {}) => localStorage.setItem('user', JSON.stringify({ ...MEI, ...over }));

/** Opens My Profile, with the signed-in user as stored now. */
const openProfile = () => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter initialEntries={['/teachers/t-mei/my-settings']}>
      <Routes><Route path="/teachers/:id/my-settings" element={<TeacherMySettingsPage />} /></Routes>
    </MemoryRouter>
  </QueryClientProvider>,
);
const pencil = () => screen.getByRole('button', { name: 'Change the name the app shows you by' });
/** The profile card: the photo, the name and “All staff can see your profile photo.” together. */
const profileCard = () => {
  let el: HTMLElement | null = pencil();
  while (el && !el.textContent?.includes('All staff can see your profile photo.')) el = el.parentElement;
  return el!.parentElement!;
};
const startEditing = () => fireEvent.click(pencil());
const nameField = () => screen.queryByLabelText('Display name') as HTMLInputElement | null;
const typeName = (value: string) => fireEvent.change(nameField()!, { target: { value } });

beforeEach(() => {
  forgetAllDrafts();
  api.save.mockClear();
  signedIn();
});

describe('My Profile — a half-typed display name is kept (ADR 0091; BR-DRAFT-1, 6, 11)', () => {
  it('keeps a changed name when they leave My Profile mid-edit, and opens the editor again with it when they come back', () => {
    const first = openProfile();
    startEditing();
    typeName('Mei Mei');
    first.unmount(); // left My Profile (Back, another tab) without saving

    openProfile();
    expect(nameField()?.value).toBe('Mei Mei');
    expect(screen.queryByText(NAME_CHANGED)).toBeNull();
    expect(screen.queryByText(DRAFT_CHANGED)).toBeNull();
  });

  it('drops the kept name when the saved name changed meanwhile — the name shows as saved, not being edited, with “Your display name was changed since you left it, so your changes weren’t kept.” above the profile card, gone once the pencil is pressed again', async () => {
    const first = openProfile();
    startEditing();
    typeName('Mei Mei');
    first.unmount();
    // Changed on another device (or by an admin) while they were away.
    signedIn({ displayName: 'Meimei' });

    openProfile();
    expect(nameField()).toBeNull();
    expect(screen.getByText('Meimei')).toBeTruthy();
    const band = await screen.findByText(NAME_CHANGED);
    const card = profileCard();
    expect(card.contains(band), 'the line is outside the profile card').toBe(false);
    expect(band.compareDocumentPosition(card) & Node.DOCUMENT_POSITION_FOLLOWING, 'the line is above the card').toBeTruthy();
    expect(within(card).queryByText(DRAFT_CHANGED), 'no second line inside the card').toBeNull();
    startEditing();
    expect(nameField()?.value).toBe('Meimei');
    await waitFor(() => expect(screen.queryByText(NAME_CHANGED), 'gone once the pencil is pressed again').toBeNull());
  });

  it('asks “Discard your changes?” on Cancel after a change — “Mei” stays as it was — and closes at once when nothing changed', async () => {
    openProfile();
    startEditing();
    typeName('Mei Mei');
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    const ask = await screen.findByRole('alertdialog');
    expect(within(ask).getByText('Discard your changes?')).toBeTruthy();
    expect(within(ask).getByText('“Mei” stays as it was.')).toBeTruthy();
    fireEvent.click(within(ask).getByRole('button', { name: 'Keep editing' }));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(nameField()?.value).toBe('Mei Mei');

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Discard' }));
    expect(nameField()).toBeNull();
    expect(screen.getByText('Mei')).toBeTruthy();

    // Nothing changed: Cancel closes at once, without asking.
    startEditing();
    expect(nameField()?.value).toBe('Mei');
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(nameField()).toBeNull();
    expect(api.save).not.toHaveBeenCalled();
  });

  it('keeps Save on when the name is just as saved — pressing it closes the editor quietly, saving nothing (house rule: Save is never off for “unchanged”)', () => {
    openProfile();
    startEditing();
    const save = screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement;
    expect(save.disabled, 'Save is on with the saved name').toBe(false);
    fireEvent.click(save);
    expect(nameField(), 'the editor closed').toBeNull();
    expect(screen.getByText('Mei')).toBeTruthy();
    expect(api.save).not.toHaveBeenCalled();
  });
});
