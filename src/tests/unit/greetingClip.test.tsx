import { describe, it, expect, vi, beforeAll, afterAll, beforeEach } from 'vitest';
import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import type { ReactNode } from 'react';
import type { Student } from '../../types/index.js';
import { ApiError } from '../../api/client.js';

// A child's attendance greeting ("Good morning, Mia!") is a private file: the page fetches it with the login and plays
// it from a blob (GreetingClip, over usePrivateFileUrl). Each state is checked on screen: playing, loading (only after
// 250 ms), a file that is gone (no Retry — what to do next depends on who you are), and any other failure (Retry, which
// reads "Retrying…" while it works). Then the Student page itself: only an admin can make a greeting.
// The server side: the backend's students.greetingClips.test.ts.

const api = vi.hoisted(() => ({
  audio: vi.fn<(id: string) => Promise<Blob>>(),
  isAdmin: true,
  clip: { id: 'clip-1', text: 'Good morning, Mia!', createdAt: '2026-12-01T00:00:00.000Z' } as { id: string; text: string; createdAt: string } | null,
}));
vi.mock('../../api/tts.js', () => ({
  fetchStudentSpeechAudio: (id: string) => api.audio(id),
  fetchStudentSpeech: async () => ({ clip: api.clip }),
  generateStudentSpeech: vi.fn(),
}));
vi.mock('../../api/me.js', () => ({ fetchMyPermissions: async () => ({ isAdmin: api.isAdmin, modules: ['STUDENTS'], views: [] }) }));
const STUDENT = {
  id: 'stu-1', leadId: 'lead-1', enrolmentYear: 2026, enrolmentMonth: 1, packageId: 'pkg-2026', enrolledAt: '2026-01-05T00:00:00.000Z',
  startDate: '2026-01-05T00:00:00.000Z', notes: null, monthlyFee: 800, feeOverridden: false, ageOffset: 0, onboardingProgress: null,
  onboardingCompleted: true, withdrawnAt: null, withdrawReason: null, rfid: 'CARD-1', status: 'active', createdAt: '2026-01-05T00:00:00.000Z', siblings: [],
  lead: { childName: 'Mia', childDob: '2021-01-01', parentPhone: '0123456789', submittedAt: '2026-01-01T00:00:00.000Z' },
  package: { name: 'Full Day 5', programme: 'Full Day', age: 5, year: 2026 },
} as Student;
vi.mock('../../api/students.js', async orig => ({
  ...(await orig<typeof import('../../api/students.js')>()),
  fetchStudents: async () => ({ items: [STUDENT], total: 1 }), fetchEnrollments: async () => [],
}));
vi.mock('../../api/packages.js', async orig => ({
  ...(await orig<typeof import('../../api/packages.js')>()),
  fetchPackageYears: async () => [2026],
  fetchPackages: async () => [{ id: 'pkg-2026', year: 2026, programme: 'Full Day', age: 5, name: 'Full Day 5', price: 800 }],
}));
vi.mock('../../api/attendance.js', async orig => ({
  ...(await orig<typeof import('../../api/attendance.js')>()),
  fetchStudentAttendance: async () => [],
}));
// Everything else the page asks for never answers — no test reaches a real server.
vi.stubGlobal('fetch', () => new Promise(() => {}));
const { default: GreetingClip } = await import('../../components/students/GreetingClip.js');
const { usePrivateFileUrl } = await import('../../components/common/PrivateAttachments.js');
const { default: EditStudentPage } = await import('../../pages/EditStudentPage.js');

// jsdom has no blob URLs: a stand-in, put back afterwards.
const realCreate = URL.createObjectURL;
const realRevoke = URL.revokeObjectURL;
beforeAll(() => {
  URL.createObjectURL = vi.fn(() => 'blob:greeting');
  URL.revokeObjectURL = vi.fn();
});
afterAll(() => { URL.createObjectURL = realCreate; URL.revokeObjectURL = realRevoke; });

const GONE = new ApiError('This file is no longer on the server.', 404, 'FILE_MISSING');
const wav = () => new Blob(['RIFF'], { type: 'audio/wav' });
/** A load that answers only when told to. */
function deferred() {
  let resolve!: (b: Blob) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<Blob>((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}
const client = () => new QueryClient({ defaultOptions: { queries: { retry: false } } });
const showClip = (canRegenerate: boolean) => render(
  <QueryClientProvider client={client()}><GreetingClip studentId="stu-1" clipId="clip-1" canRegenerate={canRegenerate} /></QueryClientProvider>,
);

beforeEach(() => {
  api.audio.mockReset();
  api.isAdmin = true;
  api.clip = { id: 'clip-1', text: 'Good morning, Mia!', createdAt: '2026-12-01T00:00:00.000Z' };
});

describe('Greeting clip — on the Student page', () => {
  it('plays the greeting from the private file, fetched for this child', async () => {
    api.audio.mockResolvedValue(wav());
    showClip(true);
    const player = await screen.findByLabelText('Play the greeting');
    expect(player.tagName).toBe('AUDIO');
    expect(player.getAttribute('src')).toBe('blob:greeting');
    expect(api.audio).toHaveBeenCalledWith('stu-1');
  });

  it('shows “Loading greeting…” only once loading has taken a moment, so a quick load never flashes', async () => {
    api.audio.mockReturnValue(new Promise(() => {}));
    vi.useFakeTimers();
    try {
      showClip(true);
      expect(screen.queryByText('Loading greeting…')).toBeNull();
      act(() => { vi.advanceTimersByTime(240); });
      expect(screen.queryByText('Loading greeting…')).toBeNull();
      act(() => { vi.advanceTimersByTime(20); });
      expect(screen.getByRole('status').textContent).toContain('Loading greeting…');
    } finally {
      vi.useRealTimers();
    }
  });

  it('tells an admin a lost file is gone and to regenerate it — with no Retry, since trying again won’t help', async () => {
    api.audio.mockRejectedValue(GONE);
    showClip(true);
    expect(await screen.findByText('This file is no longer on the server. Regenerate to make a new one.')).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('tells anyone else to ask an admin for a new one', async () => {
    api.audio.mockRejectedValue(GONE);
    showClip(false);
    expect(await screen.findByText('This file is no longer on the server. Ask an admin to make a new one.')).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('offers Retry on any other failure, shows “Retrying…” while it works, then plays', async () => {
    api.audio.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    const second = deferred();
    api.audio.mockReturnValueOnce(second.promise);
    showClip(true);
    expect(await screen.findByText('Couldn’t load the greeting.')).toBeTruthy();
    expect(screen.queryByText(/Failed to fetch/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    const busy = await screen.findByRole('button', { name: 'Retrying…' });
    expect((busy as HTMLButtonElement).disabled).toBe(true);
    await act(async () => { second.resolve(wav()); });
    expect(await screen.findByLabelText('Play the greeting')).toBeTruthy();
    expect(api.audio).toHaveBeenCalledTimes(2);
  });

  it('shows the general message, not the server’s, for a server error that isn’t a lost file', async () => {
    api.audio.mockRejectedValue(new ApiError('Couldn’t send this file.', 500, 'FILE_SEND_FAILED'));
    showClip(true);
    expect(await screen.findByText('Couldn’t load the greeting.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Retry' })).toBeTruthy();
  });
});

describe('Private files — loading one by its id', () => {
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client()}>{children}</QueryClientProvider>;
  const hook = (load: (id: string) => Promise<Blob>) =>
    renderHook(() => usePrivateFileUrl({ file: { id: 'f-1' }, cacheKey: ['test-file'], load }), { wrapper });

  it('gives a playable address for the file, asked for by its id alone', async () => {
    const load = vi.fn(async () => wav());
    const { result } = hook(load);
    await waitFor(() => expect(result.current.url).toBe('blob:greeting'));
    expect(load).toHaveBeenCalledWith('f-1');
    expect(result.current.isError).toBe(false);
  });

  it('passes on the server’s reason and code, so a lost file can be told apart', async () => {
    const { result } = hook(async () => { throw GONE; });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.reason).toBe('This file is no longer on the server.');
    expect(result.current.code).toBe('FILE_MISSING');
  });

  it('never shows a browser’s own error text — a dropped connection gets the plain message and no code', async () => {
    const { result } = hook(async () => { throw new TypeError('Failed to fetch'); });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.reason).toBe('Couldn’t load this file.');
    expect(result.current.code).toBeUndefined();
  });

  it('tries again on retry, and says it is busy while it does', async () => {
    const again = deferred();
    const load = vi.fn<(id: string) => Promise<Blob>>().mockRejectedValueOnce(new TypeError('Failed to fetch')).mockReturnValueOnce(again.promise);
    const { result } = hook(load);
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.isFetching).toBe(false);
    act(() => result.current.retry());
    await waitFor(() => expect(result.current.isFetching).toBe(true));
    await act(async () => { again.resolve(wav()); });
    await waitFor(() => expect(result.current.url).toBe('blob:greeting'));
    expect(result.current.isFetching).toBe(false);
    expect(load).toHaveBeenCalledTimes(2);
  });
});

describe('Greeting clip — who can make one', () => {
  const openAttendance = async () => {
    render(
      <QueryClientProvider client={client()}>
        <MemoryRouter initialEntries={['/students/stu-1']}><Routes><Route path="/students/:id" element={<EditStudentPage />} /></Routes></MemoryRouter>
      </QueryClientProvider>,
    );
    await screen.findByText('Child Name');
    fireEvent.click(screen.getByRole('button', { name: 'Attendance' }));
    return screen.findByText('Attendance greeting');
  };
  const greetingBox = () => screen.getByPlaceholderText('Good morning, Mia!') as HTMLInputElement;

  it('lets an admin edit the suggested greeting and make it — but not with the box left empty', async () => {
    api.clip = null;
    await openAttendance();
    const make = await screen.findByRole('button', { name: 'Generate greeting' }) as HTMLButtonElement;
    await waitFor(() => expect(greetingBox().readOnly).toBe(false));
    expect(greetingBox().value).toBe('Good morning, Mia!');
    expect(make.disabled).toBe(false);
    expect(screen.queryByText('Only an admin can make a greeting.')).toBeNull();
    fireEvent.change(greetingBox(), { target: { value: '   ' } });
    expect(make.disabled).toBe(true);
    fireEvent.change(greetingBox(), { target: { value: 'Selamat pagi, Mia!' } });
    expect(make.disabled).toBe(false);
  });

  it('shows everyone else why they can’t make one — the button is off, the box read-only, the reason on screen', async () => {
    api.isAdmin = false;
    api.audio.mockResolvedValue(wav());
    await openAttendance();
    expect(await screen.findByText('Only an admin can make a greeting.')).toBeTruthy();
    const make = screen.getByRole('button', { name: 'Regenerate' }) as HTMLButtonElement;
    expect(make.disabled).toBe(true);
    expect(greetingBox().readOnly).toBe(true);
    fireEvent.change(greetingBox(), { target: { value: 'Hi' } });
    expect(make.disabled).toBe(true);
    // They can still play the greeting.
    expect(await screen.findByLabelText('Play the greeting')).toBeTruthy();
  });
});
