import { vi } from 'vitest';

// The server, faked at the network: `fetch` answers each "METHOD /path?query" it's given, and records every call, so a
// screen is tested through the requests it really sends — whatever its own modules are called. Anything not given
// answers 500 ("Not faked"), as a server error would.

export interface FakeCall { method: string; path: string; body: unknown }
/** An answer: `n` is how many times this route has now been called (1 the first time). */
export type FakeRoute = (body: any, n: number) => { status?: number; body: unknown };

export function fakeApi(routes: Record<string, FakeRoute>): FakeCall[] {
  const calls: FakeCall[] = [];
  vi.stubGlobal('fetch', vi.fn(async (url: string | URL, init: RequestInit = {}) => {
    const path = String(url).replace(/^https?:\/\/[^/]+/, '');
    const method = (init.method ?? 'GET').toUpperCase();
    const body = init.body ? JSON.parse(String(init.body)) : undefined;
    calls.push({ method, path, body });
    const route = routes[`${method} ${path}`];
    const n = calls.filter(c => c.method === method && c.path === path).length;
    const answer = route ? route(body, n) : { status: 500, body: { message: 'Not faked' } };
    return new Response(JSON.stringify(answer.body), { status: answer.status ?? 200, headers: { 'Content-Type': 'application/json' } });
  }));
  return calls;
}

/** The calls sent to one route. */
export const callsTo = (calls: FakeCall[], method: string, path: string) => calls.filter(c => c.method === method && c.path === path);
