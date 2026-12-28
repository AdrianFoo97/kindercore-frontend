import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  STAFF_APP_SIGNED_OUT_EVENT, VIEW_ONLY_REFUSED_EVENT, appTeacherId, isOthersStaffApp, staffAppWindowName, viewAsHeaders, viewedStaffId,
} from '../../utils/staffAppWindow';

// View Staff App (ADR 0067): HRMS → Staff → ⋯ opens a person's staff app in a window named `kc-staff-app-<id>`. That
// name is how the app knows whose app it shows: every API call says so (X-View-As), so the server answers as the
// person, read-only; and the window never touches the admin's own sign-in, which the main window shares.

const ME = { id: 'u-me', email: 'me@kindertech.test', name: 'Mei', role: 'USER', teacherId: 't-me' };
const signInAs = (user: object | null) => {
  if (user) localStorage.setItem('user', JSON.stringify(user));
  else localStorage.removeItem('user');
};

afterEach(() => {
  window.name = '';
  localStorage.clear();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.resetModules();
});

describe('View Staff App — whose app a window shows', () => {
  it('names the window after the person, and reads the person back from that name — an ordinary window shows nobody else', () => {
    expect(staffAppWindowName('t-amy')).toBe('kc-staff-app-t-amy');
    window.name = staffAppWindowName('t-amy');
    expect(viewedStaffId()).toBe('t-amy');
    for (const name of ['', 'kc-staff-app-', 'something-else', 'staff-app-t-amy']) {
      window.name = name;
      expect(viewedStaffId(), name).toBeNull();
    }
  });

  it('works out whose app it is: the person in a View Staff App window, otherwise the signed-in person', () => {
    signInAs(ME);
    expect(appTeacherId()).toBe('t-me');
    window.name = 'kc-staff-app-t-amy';
    expect(appTeacherId()).toBe('t-amy');
    window.name = '';
    signInAs(null);
    expect(appTeacherId()).toBeNull();
  });

  it('calls a page someone else’s app when its staff id isn’t the signed-in person’s — but an unknown signed-in person counts as their own', () => {
    expect(isOthersStaffApp('t-amy', 't-me')).toBe(true);
    expect(isOthersStaffApp('t-me', 't-me')).toBe(false);
    // An older sign-in that never saved its staff id: never locked out of their own app.
    expect(isOthersStaffApp('t-me', null)).toBe(false);
    expect(isOthersStaffApp('t-me', undefined)).toBe(false);
    // A page with no staff id in its address (Guides, an appraisal) in an ordinary window: their own.
    expect(isOthersStaffApp(undefined, 't-me')).toBe(false);
  });

  it('treats every page in a View Staff App window as someone else’s app — unless the admin is looking at their own', () => {
    window.name = 'kc-staff-app-t-amy';
    expect(isOthersStaffApp('t-amy', 't-me')).toBe(true);
    expect(isOthersStaffApp(undefined, 't-me')).toBe(true);
    // An admin with no staff record of their own.
    expect(isOthersStaffApp('t-amy', null)).toBe(true);
    window.name = 'kc-staff-app-t-me';
    expect(isOthersStaffApp('t-me', 't-me')).toBe(false);
  });

  it('sends the X-View-As header only from a View Staff App window', () => {
    expect(viewAsHeaders()).toEqual({});
    window.name = 'kc-staff-app-t-amy';
    expect(viewAsHeaders()).toEqual({ 'X-View-As': 't-amy' });
  });
});

describe('View Staff App — every call from the window', () => {
  /** The API client as a window with this name loads it (its headers are fixed when the page loads). */
  async function clientIn(name: string) {
    window.name = name;
    vi.resetModules();
    return import('../../api/client');
  }
  function answer(status: number, body: unknown) {
    const fetchSpy = vi.fn(async () => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }));
    vi.stubGlobal('fetch', fetchSpy);
    return fetchSpy;
  }

  it('carries the person’s id on every call from the window — reads, file links and uploads alike — and never from an ordinary window', async () => {
    const plain = await clientIn('');
    expect(plain.APP_REQUEST_HEADERS).toEqual({ 'X-Requested-With': 'KinderCore' });
    const win = await clientIn('kc-staff-app-t-amy');
    expect(win.APP_REQUEST_HEADERS).toEqual({ 'X-Requested-With': 'KinderCore', 'X-View-As': 't-amy' });
    expect(win.withSession().headers).toMatchObject({ 'X-View-As': 't-amy' });
    const fetchSpy = answer(200, { ok: true });
    await win.apiFetch('/api/notifications');
    const [, init] = fetchSpy.mock.calls[0] as unknown as [string, RequestInit];
    expect(init.headers).toMatchObject({ 'X-View-As': 't-amy', 'X-Requested-With': 'KinderCore' });
  });

  it('when the admin’s session has ended, the window says “Signed out — close this window” and never clears the admin’s saved sign-in or goes to the login page', async () => {
    signInAs({ ...ME, role: 'ADMIN' });
    const win = await clientIn('kc-staff-app-t-amy');
    answer(401, { message: 'Not signed in' });
    const signedOut = vi.fn();
    window.addEventListener(STAFF_APP_SIGNED_OUT_EVENT, signedOut);
    const before = window.location.href;
    try {
      await expect(win.apiFetch('/api/notifications')).rejects.toMatchObject({ status: 401, message: 'Signed out — close this window.' });
    } finally {
      window.removeEventListener(STAFF_APP_SIGNED_OUT_EVENT, signedOut);
    }
    expect(signedOut).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem('user')).not.toBeNull();
    expect(window.location.href).toBe(before);
  });

  it('when the server refuses a change from the window as view only, tells the window why — and still fails the call with the server’s words', async () => {
    const win = await clientIn('kc-staff-app-t-amy');
    answer(403, { message: 'View only — nothing can be changed here.', code: 'VIEW_AS_READ_ONLY' });
    const refused = vi.fn();
    window.addEventListener(VIEW_ONLY_REFUSED_EVENT, refused);
    try {
      await expect(win.apiFetch('/api/bug-reports', { method: 'POST', body: '{}' }))
        .rejects.toMatchObject({ status: 403, code: 'VIEW_AS_READ_ONLY', message: 'View only — nothing can be changed here.' });
      // Any other refusal says nothing extra.
      answer(403, { message: 'Not allowed' });
      await expect(win.apiFetch('/api/salary/teachers')).rejects.toMatchObject({ status: 403 });
    } finally {
      window.removeEventListener(VIEW_ONLY_REFUSED_EVENT, refused);
    }
    expect(refused).toHaveBeenCalledTimes(1);
  });

  it('sends an upload from the window with the person’s id, and tells the window when it was refused as view only', async () => {
    const sent: Record<string, string> = {};
    class FakeXhr {
      status = 403;
      responseText = JSON.stringify({ message: 'View only — nothing can be changed here.', code: 'VIEW_AS_READ_ONLY' });
      withCredentials = false;
      upload = { onprogress: null as unknown };
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      open() {}
      setRequestHeader(k: string, v: string) { sent[k] = v; }
      send() { this.onload?.(); }
    }
    vi.stubGlobal('XMLHttpRequest', FakeXhr);
    const win = await clientIn('kc-staff-app-t-amy');
    const refused = vi.fn();
    window.addEventListener(VIEW_ONLY_REFUSED_EVENT, refused);
    try {
      await expect(win.sendForm('POST', '/api/points/requests', {}, [], { field: 'files', fallback: 'Couldn’t send.' }))
        .rejects.toMatchObject({ status: 403, code: 'VIEW_AS_READ_ONLY' });
    } finally {
      window.removeEventListener(VIEW_ONLY_REFUSED_EVENT, refused);
    }
    expect(sent['X-View-As']).toBe('t-amy');
    expect(refused).toHaveBeenCalledTimes(1);
  });
});

describe('View Staff App — signing out from the window', () => {
  it('only closes the window: the admin stays signed in in the main window, and the server session isn’t ended', async () => {
    window.name = 'kc-staff-app-t-amy';
    const close = vi.spyOn(window, 'close').mockImplementation(() => undefined);
    const { signOut } = await import('../../utils/signOut');
    const removed: string[] = [];
    let went = '';
    let ended = false;
    await signOut(undefined, { removeItem: k => { removed.push(k); } }, url => { went = url; }, async () => { ended = true; });
    expect(close).toHaveBeenCalledTimes(1);
    expect(ended).toBe(false);
    expect(removed).toEqual([]);
    expect(went).toBe('');
  });
});
