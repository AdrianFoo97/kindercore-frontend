import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, cleanup, fireEvent, render, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { BoardPhoto } from '../../api/points.js';
import { staffAvatarColor } from '../../utils/avatarColor.js';
import StaffAvatar from '../../components/common/StaffAvatar.js';

// Someone's round avatar on the Leaderboard (FB-102; UI-CONVENTIONS §5) and the colour it — and Home's own avatar — is
// drawn in: the colour picked for the person, or, when theirs is the unpicked grey default (#94a3b8), a stable colour from
// their id, so the same person looks the same on Home and on the Leaderboard. Over it, their profile photo once it has
// loaded (BR-PTS-57; ADR 0038) — only the server's answer is faked.

// The hashed colours these ids have always had on Home (the palette and hash moved here unchanged).
const HASHED = { 't-me': '#6366f1', 't-1': '#7c3aed', 't-2': '#f59e0b', 't-9': '#0ea5e9' };

describe('Avatar colour', () => {
  it('uses the colour picked for the person', () => {
    expect(staffAvatarColor('t-me', '#ef4444')).toBe('#ef4444');
    expect(staffAvatarColor('t-me', '#7c3aed')).toBe('#7c3aed');
  });

  it('replaces the unpicked grey default — in any letter case — and a missing colour with the person’s own stable colour', () => {
    for (const color of ['#94a3b8', '#94A3B8', '', null, undefined]) expect(staffAvatarColor('t-me', color), String(color)).toBe(HASHED['t-me']);
  });

  it('gives each id the same colour every time, the one Home has always shown for it', () => {
    for (const [id, color] of Object.entries(HASHED)) {
      expect(staffAvatarColor(id, '#94a3b8')).toBe(color);
      expect(staffAvatarColor(id, null)).toBe(color);
    }
  });
});

describe('StaffAvatar', () => {
  const draw = (props: Partial<Parameters<typeof StaffAvatar>[0]> = {}) => {
    const { container } = render(<StaffAvatar teacherId="t-2" name="  amelia" color="#ef4444" size={48} {...props} />);
    return container.firstElementChild as HTMLElement;
  };

  it('shows the first letter of the name, in capitals, in a circle of the size asked for — hidden from screen readers', () => {
    const a = draw();
    expect(a.textContent).toBe('A');
    expect(a.getAttribute('aria-hidden')).toBe('true');
    expect([a.style.width, a.style.height, a.style.borderRadius, a.style.fontSize]).toEqual(['48px', '48px', '999px', '20px']);
    expect(a.style.background).toBe('rgb(239, 68, 68)');
  });

  it('draws someone with the unpicked grey in their stable colour instead', () => {
    expect(draw({ color: '#94a3b8' }).style.background).toBe('rgb(245, 158, 11)'); // t-2's #f59e0b
  });

  it('adds a ring and lifts the letter clear of a badge only when asked', () => {
    const plain = draw();
    expect([plain.style.boxShadow, plain.style.paddingBottom]).toEqual(['', '']);
    const podium = draw({ ring: '0 0 0 2px #fff, 0 0 0 4px #fcd34d', initialLift: 8 });
    expect(podium.style.boxShadow).toBe('0 0 0 2px #fff, 0 0 0 4px #fcd34d');
    expect([podium.style.paddingBottom, podium.style.boxSizing]).toEqual(['8px', 'border-box']);
  });
});

describe('StaffAvatar — with a photo', () => {
  const RED = 'rgb(239, 68, 68)';
  const PHOTO: BoardPhoto = { id: 'photo-1', url: '/api/points/board-photos/t-2/photo-1/1800000000/abc' };
  const server = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>();
  const jpeg = () => new Response(new Blob(['jpeg'], { type: 'image/jpeg' }));
  const revoked: string[] = [];
  const real = { create: URL.createObjectURL, revoke: URL.revokeObjectURL };

  beforeEach(() => {
    let n = 0;
    revoked.length = 0;
    server.mockReset().mockImplementation(async () => jpeg());
    vi.stubGlobal('fetch', server);
    URL.createObjectURL = () => `blob:photo-${++n}`; // jsdom has none
    URL.revokeObjectURL = url => { revoked.push(url); };
  });
  // Off the screen first: leaving it lets go of the blob address, which needs the stand-in.
  afterEach(() => { cleanup(); vi.unstubAllGlobals(); URL.createObjectURL = real.create; URL.revokeObjectURL = real.revoke; });

  const show = (photo: BoardPhoto | null) => {
    const client = new QueryClient({ defaultOptions: { queries: { retryDelay: 0 } } }); // a second try would come at once
    const ui = (p: BoardPhoto | null) => (
      <QueryClientProvider client={client}><StaffAvatar teacherId="t-2" name="amelia" color="#ef4444" size={48} photo={p} /></QueryClientProvider>
    );
    const view = render(ui(photo));
    const avatar = () => view.container.firstElementChild as HTMLElement;
    return { ...view, avatar, img: () => avatar().querySelector('img'), change: (p: BoardPhoto | null) => view.rerender(ui(p)) };
  };
  const arrived = async (v: ReturnType<typeof show>) => { await waitFor(() => expect(v.img()).not.toBeNull()); return v.img()!; };
  /** Long enough for a request that shouldn't happen to happen. */
  const settle = () => act(async () => { await new Promise(done => setTimeout(done, 30)); });
  /** The board's next link to the same photo. */
  const NEW_LINK: BoardPhoto = { ...PHOTO, url: '/api/points/board-photos/t-2/photo-1/1800003600/def' };
  const refused = () => new Response('{"message":"This link has expired or isn’t valid."}', { status: 403 });
  /** The links asked for, in order: the old one, the new one. */
  const asked = () => server.mock.calls.map(([url]) => (url.endsWith(PHOTO.url) ? 'old' : url.endsWith(NEW_LINK.url) ? 'new' : url));
  const look = (v: ReturnType<typeof show>) => [v.avatar().textContent, v.avatar().style.background, !!v.img()];

  it('shows the initial on their colour while the photo loads — the colour stays until the picture is drawn, then goes, so no ring of it shows round the edge', async () => {
    let answer!: (r: Response) => void;
    server.mockImplementation(() => new Promise(done => { answer = done; }));
    const v = show(PHOTO);
    expect(look(v)).toEqual(['A', RED, false]);
    await waitFor(() => expect(server).toHaveBeenCalled());
    await act(async () => answer(jpeg()));
    const img = await arrived(v);
    expect(look(v)).toEqual(['A', RED, true]); // downloaded, not drawn yet
    fireEvent.load(img);
    expect(v.avatar().style.background).toBe('transparent');
  });

  it('covers the whole circle with the photo, in the same size as the initial, so nothing moves', async () => {
    const v = show(PHOTO);
    const img = await arrived(v);
    expect([v.avatar().style.width, v.avatar().style.height, v.avatar().style.overflow, v.avatar().style.position]).toEqual(['48px', '48px', 'hidden', 'relative']);
    expect([img.style.position, img.style.width, img.style.height, img.style.objectFit, img.alt]).toEqual(['absolute', '100%', '100%', 'cover', '']);
  });

  it('asks for the photo by the link the board gave, signed in', async () => {
    await arrived(show(PHOTO));
    expect(server).toHaveBeenCalledTimes(1);
    const [url, init] = server.mock.calls[0];
    expect(url.endsWith(PHOTO.url)).toBe(true);
    expect(init?.credentials).toBe('include');
  });

  it('keeps the initial on their colour when the photo is refused or gone, and asks only once', async () => {
    for (const status of [403, 404, 500]) {
      server.mockReset().mockImplementation(async () => new Response('{"message":"No photo"}', { status }));
      const v = show(PHOTO);
      await waitFor(() => expect(server).toHaveBeenCalledTimes(1));
      await act(async () => { await new Promise(done => setTimeout(done, 20)); });
      expect(look(v), String(status)).toEqual(['A', RED, false]);
      expect(server, String(status)).toHaveBeenCalledTimes(1);
      v.unmount();
    }
  });

  it('goes back to the initial on their colour when the file isn’t a picture the browser can draw', async () => {
    const v = show(PHOTO);
    fireEvent.error(await arrived(v));
    expect(look(v)).toEqual(['A', RED, false]);
    // …and tries again with the next photo they choose.
    v.change({ id: 'photo-2', url: '/new' });
    expect((await arrived(v)).getAttribute('src')).toBe('blob:photo-2');
  });

  it('keeps the photo when the board gives a new link to it, without downloading it again', async () => {
    const v = show(PHOTO);
    fireEvent.load(await arrived(v));
    v.change(NEW_LINK);
    await settle();
    expect(v.img()?.getAttribute('src')).toBe('blob:photo-1');
    expect(v.avatar().style.background).toBe('transparent');
    expect(server).toHaveBeenCalledTimes(1);
  });

  it('asks again when a link was refused and the board then gives a new one — once, and the photo shows', async () => {
    server.mockImplementation(async url => (url.endsWith(PHOTO.url) ? refused() : jpeg()));
    const v = show(PHOTO);
    await waitFor(() => expect(server).toHaveBeenCalledTimes(1));
    await settle();
    expect(look(v)).toEqual(['A', RED, false]);
    v.change(NEW_LINK);
    fireEvent.load(await arrived(v));
    expect(v.avatar().style.background).toBe('transparent');
    await settle();
    expect(asked()).toEqual(['old', 'new']);
  });

  it('asks by the new link when it came while the old one was still being tried, and the old one then failed', async () => {
    let answerOld!: (r: Response) => void;
    server.mockImplementation(url => (url.endsWith(PHOTO.url) ? new Promise(done => { answerOld = done; }) : Promise.resolve(jpeg())));
    const v = show(PHOTO);
    await waitFor(() => expect(asked()).toEqual(['old']));
    v.change(NEW_LINK);
    await settle();
    expect(asked()).toEqual(['old']); // still waiting for the first answer
    await act(async () => answerOld(refused()));
    await arrived(v);
    await settle();
    expect(asked()).toEqual(['old', 'new']);
  });

  it('stops at the initial when the new link is refused too — one try per link, never a loop, even for someone shown twice', async () => {
    server.mockImplementation(async () => refused());
    const client = new QueryClient();
    const twice = (p: BoardPhoto) => (
      <QueryClientProvider client={client}>
        {['podium', 'climbers'].map(place => <StaffAvatar key={place} teacherId="t-2" name="amelia" color="#ef4444" size={48} photo={p} />)}
      </QueryClientProvider>
    );
    const view = render(twice(PHOTO));
    await settle();
    expect(asked()).toEqual(['old']);
    view.rerender(twice(NEW_LINK));
    await settle();
    expect(asked()).toEqual(['old', 'new']);
    view.rerender(twice({ ...NEW_LINK })); // the board again, with the same link
    await settle();
    expect(asked()).toEqual(['old', 'new']);
    expect(view.container.textContent).toBe('AA');
    expect(view.container.querySelector('img')).toBeNull();
  });

  it('loads a changed photo in place of the old one, with their colour back until it is drawn, and the initial when it is removed', async () => {
    const v = show(PHOTO);
    fireEvent.load(await arrived(v));
    v.change({ id: 'photo-2', url: '/new' });
    expect(look(v)).toEqual(['A', RED, false]);
    const img = await arrived(v);
    expect(img.getAttribute('src')).toBe('blob:photo-2');
    expect(v.avatar().style.background).toBe(RED);
    fireEvent.load(img);
    expect(v.avatar().style.background).toBe('transparent');
    v.change(null);
    expect(look(v)).toEqual(['A', RED, false]);
  });

  it('lets the browser’s copy of the photo go when the avatar leaves the screen', async () => {
    const v = show(PHOTO);
    await arrived(v);
    expect(revoked).toEqual([]);
    v.unmount();
    expect(revoked).toEqual(['blob:photo-1']);
  });
});

describe('StaffAvatar — lazy, for a long list (Nominate’s Find a colleague)', () => {
  const PHOTO: BoardPhoto = { id: 'photo-1', url: '/api/points/board-photos/t-2/photo-1/1800000000/abc' };
  const server = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>();
  const real = { create: URL.createObjectURL, revoke: URL.revokeObjectURL };
  /** The browser's in-view watcher, faked: `appear()` brings every watched circle into view. */
  const watched: { el: Element; tell: (e: { isIntersecting: boolean; target: Element }[]) => void }[] = [];
  const appear = (inView = true) => act(() => { for (const w of [...watched]) w.tell([{ isIntersecting: inView, target: w.el }]); });

  beforeEach(() => {
    watched.length = 0;
    server.mockReset().mockImplementation(async () => new Response(new Blob(['jpeg'], { type: 'image/jpeg' })));
    vi.stubGlobal('fetch', server);
    vi.stubGlobal('IntersectionObserver', class {
      constructor(private tell: (e: { isIntersecting: boolean; target: Element }[]) => void) {}
      observe(el: Element) { watched.push({ el, tell: this.tell }); }
      disconnect() { for (let i = watched.length - 1; i >= 0; i--) if (watched[i].tell === this.tell) watched.splice(i, 1); }
      unobserve() {}
    });
    URL.createObjectURL = () => 'blob:photo-1';
    URL.revokeObjectURL = () => {};
  });
  afterEach(() => { cleanup(); vi.unstubAllGlobals(); URL.createObjectURL = real.create; URL.revokeObjectURL = real.revoke; });

  const show = (photo: BoardPhoto | null, lazy: boolean) => {
    const view = render(
      <QueryClientProvider client={new QueryClient()}><StaffAvatar teacherId="t-2" name="amelia" color="#ef4444" size={36} photo={photo} lazy={lazy} /></QueryClientProvider>,
    );
    return { ...view, img: () => view.container.querySelector('img') };
  };
  const settle = () => act(async () => { await new Promise(done => setTimeout(done, 30)); });

  it('asks for the photo only once the circle comes into view — the initial on their colour until then — and keeps it after', async () => {
    const v = show(PHOTO, true);
    await settle();
    expect(server).not.toHaveBeenCalled();
    expect(v.container.textContent).toBe('A');
    appear(false); // seen at the edge, not in view yet
    await settle();
    expect(server).not.toHaveBeenCalled();
    appear();
    await waitFor(() => expect(v.img()).not.toBeNull());
    expect(server).toHaveBeenCalledTimes(1);
    expect(watched).toEqual([]); // it stops watching once seen
  });

  it('watches nothing for someone with no photo, and a circle that isn’t lazy asks at once', async () => {
    show(null, true);
    expect(watched).toEqual([]);
    cleanup();
    const v = show(PHOTO, false);
    expect(watched).toEqual([]);
    await waitFor(() => expect(v.img()).not.toBeNull());
  });

  it('asks at once on a browser without the in-view watcher', async () => {
    vi.stubGlobal('IntersectionObserver', undefined);
    const v = show(PHOTO, true);
    await waitFor(() => expect(v.img()).not.toBeNull());
    expect(server).toHaveBeenCalledTimes(1);
  });
});
