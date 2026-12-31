import { describe, it, expect, afterEach, vi } from 'vitest';
import { fetchTeacherPayPools } from '../../api/finance';
import { fakeApi } from '../fixtures/fakeApi';

// Staff Pay → what the pool pages ask the server for (ADR 0064, 0092): nothing (the server picks), a quarter, or — for the
// Annual Bonus page opened on an earlier year from a bell or board line — a year on its own, so the server, not the
// phone's clock, decides which quarter of it is "now". The server is faked at the network (fixtures/fakeApi).

afterEach(() => { vi.unstubAllGlobals(); });

describe('Staff Pay — what the pool pages ask the server for (ADR 0092)', () => {
  it('asks for nothing, a year and quarter, or a year on its own — ?year=2026 with no quarter for the Annual Bonus page', async () => {
    const answer = () => ({ body: { year: 2026, quarterIdx: 3 } });
    const calls = fakeApi({
      'GET /api/teachers/t-me/pay-pools': answer,
      'GET /api/teachers/t-me/pay-pools?year=2025&quarter=1': answer,
      'GET /api/teachers/t-me/pay-pools?year=2026': answer,
    });
    await fetchTeacherPayPools('t-me');
    await fetchTeacherPayPools('t-me', { year: 2025, quarterIdx: 1 });
    await fetchTeacherPayPools('t-me', { year: 2026 } as Parameters<typeof fetchTeacherPayPools>[1]);
    expect(calls.map(c => `${c.method} ${c.path}`)).toEqual([
      'GET /api/teachers/t-me/pay-pools',
      'GET /api/teachers/t-me/pay-pools?year=2025&quarter=1',
      'GET /api/teachers/t-me/pay-pools?year=2026',
    ]);
  });
});
