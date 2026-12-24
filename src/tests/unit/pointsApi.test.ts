import { describe, it, expect, vi, beforeEach } from 'vitest';
import { QueryClient, type QueryKey } from '@tanstack/react-query';

// HR's points calls (api/points.ts, FB-102 F1): a deduction goes through the grant endpoint as a negative amount, so no
// screen negates by hand (BR-PTS-35); and after points change, HR's staff lists and that person's balance, history,
// Changes log and board are all marked out of date — never another person's. Only the network is faked.

const sent = vi.hoisted(() => ({ calls: [] as { url: string; init?: RequestInit }[] }));
vi.mock('../../api/client.js', async orig => ({
  ...(await orig<typeof import('../../api/client.js')>()),
  apiFetch: async (url: string, init?: RequestInit) => { sent.calls.push({ url, init }); return {}; },
}));
const { deductPoints, invalidatePoints, staffPointsKey } = await import('../../api/points.js');
const { fetchMyPointsRequests, fetchRequestOptions, sendPointsRequest, withdrawPointsRequest } = await import('../../api/points.js');
const { approveRewardUse, askToUseReward, declineRewardUse, withdrawRewardUse } = await import('../../api/points.js');

beforeEach(() => { sent.calls = []; });

describe('HR’s points calls — a deduction', () => {
  it('sends 25 points to take away as −25 through the grant endpoint, with the reason as its label and the note', async () => {
    await deductPoints('t-mei', { amount: 25, reason: 'Late three times', note: 'Spoke to her' });
    expect(sent.calls).toHaveLength(1);
    expect(sent.calls[0].url).toBe('/api/teachers/t-mei/points/grant');
    expect(sent.calls[0].init?.method).toBe('POST');
    expect(JSON.parse(String(sent.calls[0].init?.body))).toEqual({ amount: -25, label: 'Late three times', note: 'Spoke to her' });
  });

  it('sends no note as null', async () => {
    await deductPoints('t-mei', { amount: 1, reason: 'Late' });
    expect(JSON.parse(String(sent.calls[0].init?.body))).toEqual({ amount: -1, label: 'Late', note: null });
  });
});

describe('HR’s points calls — what refreshes after points change', () => {
  const WATCHED: Record<string, QueryKey> = {
    current: staffPointsKey(false),
    leavers: staffPointsKey(true),
    meiBalance: ['points-teacher', 't-mei'],
    meiHistory: ['points-tx', 't-mei', 0],
    meiChanges: ['points-changes', 't-mei'],
    meiBoard: ['points-standings', 't-mei', 'current'],
    sitiBalance: ['points-teacher', 't-siti'],
    sitiHistory: ['points-tx', 't-siti'],
    rules: ['points-rules'],
    redemptions: ['points-hr', 'redemptions', 'open'],
  };
  let client: QueryClient;
  const outOfDate = () => Object.entries(WATCHED).filter(([, key]) => client.getQueryState(key)?.isInvalidated).map(([name]) => name);
  beforeEach(() => {
    client = new QueryClient();
    for (const key of Object.values(WATCHED)) client.setQueryData(key, { loaded: true });
  });

  it('marks both staff lists and Mei’s balance, history, Changes log and board out of date — not Siti’s, the rules or the rewards list', () => {
    invalidatePoints(client, ['t-mei']);
    expect(outOfDate()).toEqual(['current', 'leavers', 'meiBalance', 'meiHistory', 'meiChanges', 'meiBoard']);
  });

  it('marks each person named, and only the staff lists when nobody is named', () => {
    invalidatePoints(client, ['t-mei', 't-siti']);
    expect(outOfDate()).toEqual(['current', 'leavers', 'meiBalance', 'meiHistory', 'meiChanges', 'meiBoard', 'sitiBalance', 'sitiHistory']);
    client = new QueryClient();
    for (const key of Object.values(WATCHED)) client.setQueryData(key, { loaded: true });
    invalidatePoints(client);
    expect(outOfDate()).toEqual(['current', 'leavers']);
  });

  it('keys the staff lists under ["points-hr", "staff"] — current and left apart', () => {
    expect(staffPointsKey(false)).toEqual(['points-hr', 'staff', 'current']);
    expect(staffPointsKey(true)).toEqual(['points-hr', 'staff', 'left']);
  });
});

describe('Points requests for a colleague — the calls (ADR 0045)', () => {
  it('reads the form’s options and the person’s own requests at their own address, and asks nothing else', async () => {
    await fetchRequestOptions('t-mei');
    await fetchMyPointsRequests('t-mei');
    expect(sent.calls.map(c => [c.url, c.init?.method ?? 'GET'])).toEqual([
      ['/api/teachers/t-mei/points/requests/options', 'GET'], ['/api/teachers/t-mei/points/requests', 'GET'],
    ]);
  });

  it('sends a request with the colleague, the rule and the words, and withdraws one by its id — both at the asker’s own address', async () => {
    await sendPointsRequest('t-mei', { teacherId: 't-ai', ruleId: 'rule-love', note: 'Stayed late' });
    await withdrawPointsRequest('t-mei', 'req-1');
    expect(sent.calls.map(c => [c.url, c.init?.method])).toEqual([
      ['/api/teachers/t-mei/points/requests', 'POST'], ['/api/teachers/t-mei/points/requests/req-1/withdraw', 'POST'],
    ]);
    expect(JSON.parse(String(sent.calls[0].init?.body))).toEqual({ teacherId: 't-ai', ruleId: 'rule-love', note: 'Stayed late' });
    expect(sent.calls[1].init?.body).toBeUndefined();
  });
});

describe('Using a received reward — the calls (1.268.0)', () => {
  const call = (i = 0) => ({ url: sent.calls[i].url, method: sent.calls[i].init?.method, body: sent.calls[i].init?.body ? JSON.parse(String(sent.calls[i].init?.body)) : undefined });

  it('asks to use one and takes the ask back at the owner’s own address — the day and note as given, the id made safe for the address', async () => {
    await askToUseReward('t-mei', 'rd-1', { useOn: '2026-12-18', note: 'Friday afternoon' });
    await askToUseReward('t-mei', 'rd/2', { useOn: null, note: null });
    await withdrawRewardUse('t-mei', 'rd-1');
    expect([call(0), call(1), call(2)]).toEqual([
      { url: '/api/teachers/t-mei/rewards/rd-1/use', method: 'POST', body: { useOn: '2026-12-18', note: 'Friday afternoon' } },
      { url: '/api/teachers/t-mei/rewards/rd%2F2/use', method: 'POST', body: { useOn: null, note: null } },
      { url: '/api/teachers/t-mei/rewards/rd-1/withdraw-use', method: 'POST', body: undefined },
    ]);
  });

  it('approves one, and declines one with the reason, at HR’s redemptions address', async () => {
    await approveRewardUse('rd-1');
    await declineRewardUse('rd-1', 'That day is the concert');
    expect([call(0), call(1)]).toEqual([
      { url: '/api/redemptions/rd-1/approve-use', method: 'POST', body: undefined },
      { url: '/api/redemptions/rd-1/decline-use', method: 'POST', body: { reason: 'That day is the concert' } },
    ]);
  });
});
