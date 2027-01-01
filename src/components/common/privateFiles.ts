import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ApiError } from '../../api/client.js';

// A record's private photos, videos and PDFs — the shapes `PrivateAttachments` and `PrivateFileViewer`
// show, and the download behind each one. The files are private, so each is fetched with the
// login (by the caller's `load`) and shown from a blob URL.

export interface PrivateFile {
  id: string;
  kind: 'image' | 'video' | 'pdf';
  /** Bytes. Left out where the read doesn't send it: then no size is shown (never a made-up one). */
  size?: number;
  name: string;
}

/** A file that has ended or was taken down: it keeps its place ("1 of 3") but can't be opened. */
export interface GoneFile {
  id: string;
  kind: 'image' | 'video' | 'pdf';
  gone: true;
}

export type ShownFile = PrivateFile | GoneFile;

export const isGone = (f: ShownFile): f is GoneFile => 'gone' in f;

export interface FileProps { file: PrivateFile; cacheKey: readonly unknown[]; load: (fileId: string) => Promise<Blob> }

const PDF_TYPE = 'application/pdf';

/** A document's blob, always typed as a PDF — so a stored type that ever drifts can't make the browser run it as a page. */
const asPdf = (blob: Blob): Blob => (blob.type === PDF_TYPE ? blob : new Blob([blob], { type: PDF_TYPE }));

const NOUNS: Record<ShownFile['kind'], string> = { image: 'photo', video: 'video', pdf: 'document' };

/** "photo" / "video" / "document" — the word the screens use for a file's kind. */
export const kindNoun = (kind: ShownFile['kind']) => NOUNS[kind];

/** How long an opened PDF's address stays valid — long enough for the new tab to load it. */
const PDF_URL_LIFETIME_MS = 60_000;

/** What came of opening a PDF: the server's reason (or a plain one) when it couldn't be loaded. */
export type PdfOpenResult = { outcome: 'opened' } | { outcome: 'blocked' } | { outcome: 'failed'; reason: string };

/** The words for a blocked tab — the person can fix it in the browser. */
export const POPUP_BLOCKED_TEXT = 'Allow pop-ups to open the document.';

/**
 * Open a private PDF to read: the browser's own PDF view in a new tab (on a phone, its full-screen reader). The tab is
 * opened at the tap, while the browser still counts it as one — a pop-up blocker allows that — and pointed at the file
 * once it's loaded. Never an <a download> link. A blocked tab is never replaced by leaving the app (what's typed would go).
 */
export async function openPrivatePdf(load: () => Promise<Blob>): Promise<PdfOpenResult> {
  const tab = window.open('', '_blank');
  if (!tab) return { outcome: 'blocked' };
  try {
    const blob = await load();
    const url = URL.createObjectURL(asPdf(blob));
    tab.location.href = url;
    setTimeout(() => URL.revokeObjectURL(url), PDF_URL_LIFETIME_MS);
    return { outcome: 'opened' };
  } catch (e) {
    tab.close();
    return { outcome: 'failed', reason: e instanceof ApiError ? e.message : 'Couldn’t open this document.' };
  }
}

/** The blob for one file — cached, so a thumbnail and the full view share one download. Only the id is needed (also audio). */
export function usePrivateFileUrl({ file, cacheKey, load }: Omit<FileProps, 'file'> & { file: Pick<PrivateFile, 'id'> & Partial<PrivateFile> }) {
  const { data: blob, isError, isFetching, error, errorUpdateCount, refetch } = useQuery({
    queryKey: [...cacheKey, file.id],
    queryFn: () => load(file.id),
    staleTime: Infinity,
    retry: false,
  });
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!blob) return;
    const u = URL.createObjectURL(file.kind === 'pdf' ? asPdf(blob) : blob);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [blob, file.kind]);
  // Only the server's reason is for people to read — a network drop's "Failed to fetch" isn't.
  return {
    url, isError, isFetching,
    /** Failed, and still failed while a retry runs — a refetch clears the error, but the failure (and its Retry) should stay up until it ends. */
    failed: isError || (errorUpdateCount > 0 && isFetching && !blob),
    reason: error instanceof ApiError ? error.message : 'Couldn’t load this file.',
    /** e.g. 'FILE_MISSING' — the file is gone, so retrying won't help. */
    code: error instanceof ApiError ? error.code : undefined,
    retry: () => { void refetch(); },
  };
}

/** The send button of a form that sends files (a report, a notice, a nomination): "Uploading 42%…" when files are on their way. */
export function sendingLabel(sending: boolean, progress: number | null, idle = 'Send Report'): string {
  if (!sending) return idle;
  if (progress == null) return 'Sending…';
  return progress >= 1 ? 'Saving…' : `Uploading ${Math.floor(progress * 100)}%…`;
}
