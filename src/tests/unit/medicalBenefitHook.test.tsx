import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { ReactNode } from 'react';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

// The Medical benefit card's figures (useMedicalBenefit; ADR 0063, 0065): on the person's own Benefits page, their own
// limit, used and left — asked for only when the page is the signed-in person's own; anyone else viewing it (an admin on
// someone's pay page) gets the school's limit, never a request for another person's totals (the server refuses those).
// Only the two server reads are faked.

const api = vi.hoisted(() => ({
  school: vi.fn(async () => ({ limit: { amountSen: 50000, period: 'QUARTER' as const } })),
  mine: vi.fn(async (_teacherId: string) => ({ benefit: { period: 'QUARTER' as const, label: 'Q4 2026', from: '2026-10-01', to: '2026-12-31', limitSen: 60000, usedSen: 12000, leftSen: 48000 } })),
}));
vi.mock('../../api/medicalClaims.js', async orig => ({
  ...(await orig<typeof import('../../api/medicalClaims.js')>()),
  fetchMedicalBenefit: () => api.school(),
  fetchMyMedicalBenefit: (teacherId: string) => api.mine(teacherId),
}));
const { useMedicalBenefit } = await import('../../pages/teacherPay/benefits/useMedicalBenefit.js');

const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{children}</QueryClientProvider>
);
const signedInAs = (teacherId: string | null) =>
  localStorage.setItem('user', JSON.stringify({ id: 'u-1', email: 'x@kindertech.test', name: 'X', role: 'USER', teacherId }));

beforeEach(() => { api.school.mockClear(); api.mine.mockClear(); });
afterEach(() => localStorage.removeItem('user'));

describe('Medical benefit card — whose figures it asks for (ADR 0065)', () => {
  it('asks for Ann’s own limit, used and left on her own page, and shows her own limit', async () => {
    signedInAs('t-ann');
    const { result } = renderHook(() => useMedicalBenefit('t-ann'), { wrapper });
    await waitFor(() => expect(result.current.state).toBe('ready'));
    expect(api.mine).toHaveBeenCalledWith('t-ann');
    expect(api.school).not.toHaveBeenCalled();
    expect(result.current).toMatchObject({ limit: { amountSen: 60000, period: 'QUARTER' }, mine: { usedSen: 12000, leftSen: 48000 } });
  });

  it('never asks for someone else’s totals — an admin opening Ann’s page, or someone with no staff record, gets the school’s limit', async () => {
    for (const viewer of ['t-ada', null]) {
      signedInAs(viewer);
      const { result, unmount } = renderHook(() => useMedicalBenefit('t-ann'), { wrapper });
      await waitFor(() => expect(result.current.state).toBe('ready'));
      expect(result.current).toMatchObject({ limit: { amountSen: 50000, period: 'QUARTER' }, mine: undefined });
      unmount();
    }
    expect(api.mine).not.toHaveBeenCalled();
  });

  it('asks for Ann’s own figures in an admin’s View Staff App window for Ann — the server answers as her (ADR 0067) — and only for her', async () => {
    signedInAs(null);
    window.name = 'kc-staff-app-t-ann';
    try {
      const { result, unmount } = renderHook(() => useMedicalBenefit('t-ann'), { wrapper });
      await waitFor(() => expect(result.current.state).toBe('ready'));
      expect(api.mine).toHaveBeenCalledWith('t-ann');
      expect(result.current).toMatchObject({ mine: { usedSen: 12000, leftSen: 48000 } });
      unmount();
      api.mine.mockClear();
      // Another person's page opened inside Ann's window: still never their totals.
      const other = renderHook(() => useMedicalBenefit('t-ben'), { wrapper });
      await waitFor(() => expect(other.result.current.state).toBe('ready'));
      expect(api.mine).not.toHaveBeenCalled();
    } finally { window.name = ''; }
  });
});
