import { describe, it, expect } from 'vitest';
import { LOGIN_PATH, signOut } from '../../utils/signOut';

// Signing out on a shared tablet or office computer must leave nothing of the
// last person behind — not their session, and not the data already loaded.

describe('Signing out', () => {
  it('ends the session on the server, forgets who was signed in and fully reloads the app, so nothing loaded stays for the next person', async () => {
    const removed: string[] = [];
    let went = '';
    let ended = false;
    await signOut(undefined, { removeItem: k => { removed.push(k); } }, url => { went = url; }, async () => { ended = true; });
    expect(ended).toBe(true);
    expect(removed).toContain('user');
    // A full page load (not an in-app navigation) is what wipes the in-memory data.
    expect(went).toBe(LOGIN_PATH);
  });

  it('forgets every “kc-career-seen-…” count on this device when signing out — whoever’s it was — so the next person learns nothing of them', async () => {
    localStorage.clear();
    localStorage.setItem('user', JSON.stringify({ id: 'u-mei' }));
    localStorage.setItem('kc-career-seen-t-mei', '3');
    localStorage.setItem('kc-career-seen-t-ali', '5');
    await signOut(undefined, undefined, () => {}, async () => {});
    const left = Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i));
    expect(left.filter(k => k?.startsWith('kc-career-seen-'))).toEqual([]);
    expect(localStorage.getItem('user')).toBeNull();
    localStorage.clear();
  });

  it('forgets every “kc-career-seen-…” count too when the session runs out and the app signs them out by itself (a 401) — not only on Sign out', async () => {
    localStorage.clear();
    localStorage.setItem('user', JSON.stringify({ id: 'u-mei' }));
    localStorage.setItem('kc-career-seen-t-mei', '3');
    localStorage.setItem('kc-career-seen-t-ali', '5');
    const realFetch = globalThis.fetch;
    globalThis.fetch = (async () => new Response(JSON.stringify({ message: 'Unauthorized' }), { status: 401, headers: { 'Content-Type': 'application/json' } })) as typeof fetch;
    try {
      const { apiFetch } = await import('../../api/client');
      await expect(apiFetch('/teachers/t-mei/career-page')).rejects.toMatchObject({ status: 401, code: 'SESSION_EXPIRED' });
    } finally {
      globalThis.fetch = realFetch;
    }
    const left = Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i));
    expect(left.filter(k => k?.startsWith('kc-career-seen-'))).toEqual([]);
    expect(localStorage.getItem('user')).toBeNull();
    localStorage.clear();
  });

  it('still signs out on this device when the server can\'t be reached', async () => {
    let went = '';
    await signOut(undefined, { removeItem: () => undefined }, url => { went = url; }, async () => { throw new Error('offline'); });
    expect(went).toBe(LOGIN_PATH);
  });
});
