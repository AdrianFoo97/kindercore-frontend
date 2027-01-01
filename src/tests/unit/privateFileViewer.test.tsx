import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ApiError } from '../../api/client.js';

// The shared viewer for a record's private photos, videos and PDFs (components/common/PrivateFileViewer.tsx, ADR 0054 D;
// UI-CONVENTIONS §4), now used by Facilities, Purchases, staff notices and nominations — and openPrivatePdf, how a PDF
// opens on a phone (privateFiles.ts). Rendered for real; only the screen width and the toast are faked, and each file's
// download is a fake `load`. jsdom has no blob addresses or window.open: both are faked and watched.

const fake = vi.hoisted(() => ({ mobile: false, toasts: [] as [string, string | undefined][] }));
vi.mock('../../hooks/useIsMobile.js', () => ({ useIsMobile: () => ({ isMobile: fake.mobile, isTablet: false, width: fake.mobile ? 390 : 1280 }) }));
vi.mock('../../components/common/Toast.js', () => ({ useToast: () => ({ showToast: (m: string, t?: string) => { fake.toasts.push([m, t]); } }) }));
const { PrivateFileViewer } = await import('../../components/common/PrivateFileViewer.js');
const { default: PrivateAttachments } = await import('../../components/common/PrivateAttachments.js');
const { openPrivatePdf, POPUP_BLOCKED_TEXT } = await import('../../components/common/privateFiles.js');
type ShownFile = import('../../components/common/privateFiles.js').ShownFile;

const PHOTO_A: ShownFile = { id: 'f-a', kind: 'image', size: 1200, name: 'a.jpg' };
const PHOTO_B: ShownFile = { id: 'f-b', kind: 'image', size: 1200, name: 'b.jpg' };
const GONE: ShownFile = { id: 'f-gone', kind: 'image', gone: true };
const PLAN: ShownFile = { id: 'f-pdf', kind: 'pdf', size: 48_000, name: 'plan.pdf' };
const load = vi.fn(async (_id: string) => new Blob(['x'], { type: 'image/jpeg' }));

function show(files: ShownFile[], props: { index?: number; allowDownload?: boolean; onClose?: () => void } = {}) {
  const onClose = props.onClose ?? vi.fn();
  const view = render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <button type="button">Thumbnail</button>
      <PrivateFileViewer files={files} index={props.index ?? 0} cacheKey={['viewer-test']} load={load}
        allowDownload={props.allowDownload} onClose={onClose} />
    </QueryClientProvider>,
  );
  return { view, onClose };
}

beforeEach(() => {
  fake.mobile = false;
  fake.toasts = [];
  load.mockClear();
  URL.createObjectURL = vi.fn(() => 'blob:file');
  URL.revokeObjectURL = vi.fn();
});

describe('Private files — the viewer’s keys and focus', () => {
  it('puts the focus on Close when it opens, and Escape closes it without reaching a pop-up underneath', () => {
    const below = vi.fn();
    window.addEventListener('keydown', below);
    const { onClose } = show([PHOTO_A]);
    expect(screen.getByRole('dialog', { name: 'Photo' })).toBeInTheDocument();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Close' }));
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(below).not.toHaveBeenCalled();
    window.removeEventListener('keydown', below);
  });

  it('lets Return press only its own buttons — never a pop-up’s main action underneath — and never repeats on a held key', () => {
    show([PHOTO_A]);
    const close = screen.getByRole('button', { name: 'Close' });
    // fireEvent returns false when the key's own action was stopped.
    expect(fireEvent.keyDown(close, { key: 'Enter' })).toBe(true);
    expect(fireEvent.keyDown(close, { key: 'Enter', repeat: true })).toBe(false);
    expect(fireEvent.keyDown(screen.getByRole('button', { name: 'Thumbnail' }), { key: 'Enter' })).toBe(false);
  });

  it('moves between the files with the arrow keys and ‹ ›, keeping a file that is gone in its place, and stops at the ends', async () => {
    show([PHOTO_A, GONE, PHOTO_B]);
    expect(screen.getByRole('dialog', { name: 'Photo 1 of 3' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Previous' })).toBeDisabled();
    fireEvent.keyDown(document.body, { key: 'ArrowRight' });
    expect(screen.getByRole('dialog', { name: 'Photo 2 of 3' })).toBeInTheDocument();
    expect(screen.getByText('This photo is no longer available.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByRole('dialog', { name: 'Photo 3 of 3' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();
    fireEvent.keyDown(document.body, { key: 'ArrowRight' });
    expect(screen.getByRole('dialog', { name: 'Photo 3 of 3' })).toBeInTheDocument();
    fireEvent.keyDown(document.body, { key: 'ArrowLeft' });
    expect(screen.getByRole('dialog', { name: 'Photo 2 of 3' })).toBeInTheDocument();
  });

  it('keeps Tab inside the viewer, going round its own buttons', () => {
    show([PHOTO_A, PHOTO_B]);
    const close = screen.getByRole('button', { name: 'Close' });
    const next = screen.getByRole('button', { name: 'Next' });
    next.focus();
    // From the last one, Tab goes back to the first; Shift+Tab from the first goes to the last.
    expect(fireEvent.keyDown(next, { key: 'Tab' })).toBe(false);
    expect(document.activeElement).toBe(close);
    fireEvent.keyDown(close, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(next);
  });

  it('without Download, the photo can’t be dragged out or saved from the browser’s menu (ADR 0054 D)', async () => {
    show([PHOTO_A], { allowDownload: false });
    const img = await screen.findByRole('img', { name: 'Photo' });
    expect(img).toHaveAttribute('draggable', 'false');
    expect(fireEvent.contextMenu(img)).toBe(false);
    expect(screen.queryByRole('link', { name: 'Download' })).toBeNull();
  });
});

describe('Private files — a PDF (ADR 0054 amendment; the user: “Allow saving PDFs”)', () => {
  it('shows a PDF in the browser’s own reader inside the viewer on a desktop, named as a document', async () => {
    show([PLAN]);
    expect(screen.getByRole('dialog', { name: 'Document' })).toBeInTheDocument();
    await waitFor(() => expect(document.querySelector('iframe')).toHaveAttribute('src', 'blob:file'));
    expect(document.querySelector('iframe')).toHaveAttribute('title', 'Document');
  });

  it('on a phone, shows the document’s name and size with Open document, which opens it in a new tab — never a download link', async () => {
    fake.mobile = true;
    const tab = { location: { href: '' }, close: vi.fn() };
    const opened = vi.spyOn(window, 'open').mockReturnValue(tab as unknown as Window);
    load.mockResolvedValueOnce(new Blob(['%PDF'], { type: 'application/pdf' }));
    show([PLAN]);
    expect(screen.getByText('plan.pdf')).toBeInTheDocument();
    expect(screen.getByText(/^PDF · /)).toBeInTheDocument();
    expect(document.querySelector('iframe')).toBeNull();
    expect(document.querySelector('a[download]')).toBeNull();
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Open document' })); });
    expect(opened).toHaveBeenCalledWith('', '_blank');
    expect(load).toHaveBeenCalledWith('f-pdf');
    expect(tab.location.href).toBe('blob:file');
    expect(fake.toasts).toEqual([]);
    opened.mockRestore();
  });

  it('on a phone, says to allow pop-ups when the new tab is blocked, and that it couldn’t load when the download fails', async () => {
    fake.mobile = true;
    const opened = vi.spyOn(window, 'open').mockReturnValue(null);
    show([PLAN]);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Open document' })); });
    expect(fake.toasts).toEqual([[POPUP_BLOCKED_TEXT, 'error']]);
    expect(load).not.toHaveBeenCalled();
    const tab = { location: { href: '' }, close: vi.fn() };
    opened.mockReturnValue(tab as unknown as Window);
    load.mockRejectedValueOnce(new Error('offline'));
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Open document' })); });
    expect(screen.getByRole('alert')).toHaveTextContent('Couldn’t load this document.');
    expect(tab.close).toHaveBeenCalled();
    opened.mockRestore();
  });
});

describe('Private files — opening a PDF in a new tab (openPrivatePdf)', () => {
  it('opens the tab at the tap, then points it at the file, always typed as a PDF so it can never run as a page', async () => {
    const tab = { location: { href: '' }, close: vi.fn() };
    const opened = vi.spyOn(window, 'open').mockReturnValue(tab as unknown as Window);
    const made = URL.createObjectURL as unknown as ReturnType<typeof vi.fn>;
    expect(await openPrivatePdf(async () => new Blob(['<html>'], { type: 'text/html' }))).toEqual({ outcome: 'opened' });
    expect((made.mock.calls[0][0] as Blob).type).toBe('application/pdf');
    expect(tab.location.href).toBe('blob:file');
    opened.mockRestore();
  });

  it('says it was blocked — without downloading anything — when the browser refuses the tab', async () => {
    const opened = vi.spyOn(window, 'open').mockReturnValue(null);
    const fetchIt = vi.fn(async () => new Blob());
    expect(await openPrivatePdf(fetchIt)).toEqual({ outcome: 'blocked' });
    expect(fetchIt).not.toHaveBeenCalled();
    opened.mockRestore();
  });

  it('closes the empty tab and gives the server’s reason, or a plain one, when the file can’t be loaded', async () => {
    const tab = { location: { href: '' }, close: vi.fn() };
    const opened = vi.spyOn(window, 'open').mockReturnValue(tab as unknown as Window);
    expect(await openPrivatePdf(async () => { throw new ApiError('This file is no longer available.', 404); }))
      .toEqual({ outcome: 'failed', reason: 'This file is no longer available.' });
    expect(await openPrivatePdf(async () => { throw new Error('offline'); }))
      .toEqual({ outcome: 'failed', reason: 'Couldn’t open this document.' });
    expect(tab.close).toHaveBeenCalledTimes(2);
    opened.mockRestore();
  });
});

// The thumbnails (PrivateAttachments): a PDF's tile names it without ".pdf", on one line cut with "…"; its button keeps the
// full name for screen readers and as a hover title (HR design review, 2027-01-01).
describe('Private files — a PDF’s thumbnail', () => {
  it('names a PDF without “.pdf” on one line cut with “…”, and keeps the full name in its label and title', () => {
    const certificate: ShownFile = { id: 'f-cert', kind: 'pdf', size: 48_000, name: 'First aid certificate 2026.pdf' };
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <PrivateAttachments files={[certificate]} cacheKey={['thumb-test']} load={load} />
      </QueryClientProvider>,
    );
    const tile = screen.getByRole('button', { name: 'Open the document “First aid certificate 2026.pdf”' });
    expect(tile).toHaveAttribute('title', 'First aid certificate 2026.pdf');
    const shown = within(tile).getByText('First aid certificate 2026');
    expect(tile).not.toHaveTextContent('.pdf');
    expect(shown.style.whiteSpace).toBe('nowrap');
    expect(shown.style.overflow).toBe('hidden');
    expect(shown.style.textOverflow).toBe('ellipsis');
  });
});

// A file whose size isn't known (the staff's own training reads never send one): no size anywhere, never "1 KB" made up
// from a 0 (frontend code review, 2027-01-01). A known size shows as before (the PDF tests above).
describe('Private files — a file whose size isn’t known', () => {
  const SIZE = /(\d|NaN)\s?(KB|MB)/;
  const UNSIZED_PDF = { id: 'f-nosize', kind: 'pdf', name: 'certificate.pdf' } as unknown as ShownFile;
  const UNSIZED_VIDEO = { id: 'f-clip', kind: 'video', name: 'clip.mp4' } as unknown as ShownFile;

  it('on a phone names the PDF with no size — “PDF” alone — and Open document', () => {
    fake.mobile = true;
    show([UNSIZED_PDF]);
    expect(screen.getByText('certificate.pdf')).toBeInTheDocument();
    expect(screen.getByText('PDF')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Open document' })).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(SIZE);
  });

  it('on a desktop says “Loading document…” with no size while it loads', async () => {
    load.mockImplementationOnce(() => new Promise<Blob>(() => {}));
    show([UNSIZED_PDF]);
    expect(await screen.findByText('Loading document…', {}, { timeout: 3000 })).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(SIZE);
  });

  it('shows a video’s tile with no size', () => {
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <PrivateAttachments files={[UNSIZED_VIDEO]} cacheKey={['thumb-test']} load={load} />
      </QueryClientProvider>,
    );
    expect(screen.getByRole('button', { name: /clip\.mp4/ }).textContent).not.toMatch(SIZE);
  });
});
