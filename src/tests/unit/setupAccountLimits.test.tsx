import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

// Setting up an account from an invite (pages/SetupAccountPage.tsx): the server refuses a name over 191 characters
// (after trimming) and a password over 72 bytes — bcrypt reads only the first 72, so a longer one would also match on
// its first 72 alone. The page says so as soon as it's typed and keeps Create account off, so nobody presses it only
// to be refused; emoji take 4 bytes each, so 20 of them are already too long. Only the invite read and the activation
// are faked.

const TOKEN = '3c9e1f7a2b8d4e6f0a1c3e5b7d9f2a4c6e8b0d2f4a6c8e1b3d5f7a9c2e4b6d8f';
const api = vi.hoisted(() => ({ activations: [] as Record<string, unknown>[] }));
vi.mock('../../api/client.js', () => ({
  apiFetch: async (path: string, init?: { method?: string; body?: string }) => {
    if (path.startsWith('/api/auth/invite/')) return { email: 'new.teacher@kindertech.test', role: 'USER' };
    if (path === '/api/auth/activate') { api.activations.push(JSON.parse(init?.body ?? '{}')); return { user: { id: 'u-1', email: 'new.teacher@kindertech.test', name: 'Nina', role: 'USER' } }; }
    throw new Error(`Unexpected request ${path}`);
  },
  rememberUser: () => {},
}));
const { default: SetupAccountPage } = await import('../../pages/SetupAccountPage.js');

const NAME_TOO_LONG = 'Your name is too long — use 191 characters or fewer.';
const PASSWORD_TOO_LONG = 'Password is too long — please use a shorter one.';
/** A password that meets every rule (upper, lower, number), `length` characters long, all ASCII (1 byte each). */
const passwordOf = (length: number) => `Aa1${'x'.repeat(length - 3)}`;

async function open() {
  render(<MemoryRouter initialEntries={[`/setup?token=${TOKEN}`]}><SetupAccountPage /></MemoryRouter>);
  await screen.findByRole('heading', { name: 'Set up your account' });
}
const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label, { selector: 'input' }), { target: { value } });
const createAccount = () => screen.getByRole('button', { name: 'Create account' });
function fill(name: string, password: string) {
  type('Full name', name);
  type('Password', password);
  type('Confirm password', password);
}

beforeEach(() => { api.activations = []; });
afterEach(cleanup);

describe('Setting up an account — the name and password limits', () => {
  it('says “Your name is too long — use 191 characters or fewer.” as soon as a 192-character name is typed, and turns Create account off', async () => {
    await open();
    fill('N'.repeat(192), passwordOf(12));
    expect(screen.getByText(NAME_TOO_LONG)).toBeInTheDocument();
    expect(screen.getByLabelText('Full name', { selector: 'input' })).toHaveAttribute('aria-invalid', 'true');
    expect(createAccount()).toBeDisabled();
  });

  it('accepts 191 characters with spaces around them, and sends the name trimmed', async () => {
    await open();
    fill(`  ${'N'.repeat(191)}  `, passwordOf(12));
    expect(screen.queryByText(NAME_TOO_LONG)).toBeNull();
    expect(createAccount()).toBeEnabled();
    fireEvent.click(createAccount());
    await screen.findByRole('heading', { name: 'Account created' });
    expect(api.activations).toHaveLength(1);
    expect(api.activations[0].name).toBe('N'.repeat(191));
  });

  it('shows the “Too long” rule and “Password is too long — please use a shorter one.” for a 73-character password, and turns Create account off', async () => {
    await open();
    fill('Nina Teacher', passwordOf(73));
    expect(screen.getByText('Too long')).toBeInTheDocument();
    expect(screen.getByText(PASSWORD_TOO_LONG)).toBeInTheDocument();
    expect(createAccount()).toBeDisabled();
  });

  it('accepts a 72-character password, with no “Too long”', async () => {
    await open();
    fill('Nina Teacher', passwordOf(72));
    expect(screen.queryByText('Too long')).toBeNull();
    expect(screen.queryByText(PASSWORD_TOO_LONG)).toBeNull();
    expect(createAccount()).toBeEnabled();
  });

  it('counts bytes, not letters: 20 emoji (80 bytes) are already too long', async () => {
    await open();
    fill('Nina Teacher', '😀'.repeat(20));
    expect(screen.getByText('Too long')).toBeInTheDocument();
    expect(screen.getByText(PASSWORD_TOO_LONG)).toBeInTheDocument();
    expect(createAccount()).toBeDisabled();
  });

  it('sends nothing when the form is sent while a limit is broken — even by pressing Enter', async () => {
    await open();
    fill('N'.repeat(192), passwordOf(12));
    fireEvent.click(createAccount());
    fireEvent.submit(createAccount().closest('form')!);
    fill('Nina Teacher', passwordOf(73));
    fireEvent.submit(createAccount().closest('form')!);
    await new Promise(r => setTimeout(r, 20));
    expect(api.activations).toEqual([]);
    expect(screen.queryByRole('heading', { name: 'Account created' })).toBeNull();
  });
});
