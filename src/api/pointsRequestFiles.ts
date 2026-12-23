import type { QueryClient } from '@tanstack/react-query';
import { ApiError, apiFetch, fetchPrivateFile, fileStem } from './client.js';
import { waitingRequestsKey } from './points.js';

// A points request's photos, videos and documents (ADR 0054). Private: each is fetched with the sign-in, by id and
// without an extension (a CDN answers addresses ending in .jpg itself). The request owns them while it waits; once
// approved, the grant does, and they open from its moment.

const BASE_URL = import.meta.env.VITE_API_BASE_URL ?? '';

const MB = 1024 * 1024;

/**
 * The server's limits (backend `services/pointsRequestFiles.logic.ts`), mirrored so a file is refused before it's sent;
 * a parity test keeps the two in step. Every limit and type is here only: the checks, the words and the picker's
 * `accept` are built from it. `videoSeconds` and `photoSide` are the browser's own: the server can't read a video's
 * length, and photos reach it already shrunk.
 */
export const REQUEST_FILE_LIMITS = {
  /** MAX_REQUEST_FILES — every kind counts towards it. */
  maxFiles: 3,
  /** MAX_REQUEST_VIDEOS */
  maxVideos: 1,
  /** MAX_REQUEST_PHOTO_BYTES */
  photoBytes: 10 * MB,
  /** MAX_REQUEST_VIDEO_BYTES */
  videoBytes: 50 * MB,
  /** REQUEST_PHOTO_TYPES */
  photoTypes: ['image/jpeg', 'image/png', 'image/webp', 'image/gif'] as readonly string[],
  /** REQUEST_VIDEO_TYPES */
  videoTypes: ['video/mp4', 'video/quicktime', 'video/webm'] as readonly string[],
  /** Documents (the user, 2026-12-23: "allow attach document as well"): PDF only; Word and Excel are refused. */
  documentTypes: ['application/pdf'] as readonly string[],
  /** MAX_REQUEST_DOCUMENT_BYTES */
  documentBytes: 10 * MB,
  /** A clip, not a recording (BR-PTS-229): checked here only, as the server can't read a length. */
  videoSeconds: 30,
  /** Photos are shrunk to this long side, as JPEGs, before sending (a GIF is sent as it is, so it keeps moving). */
  photoSide: 2048,
} as const;

/** A file's kind: a photo, a video, or a PDF document. */
export type RequestFileKind = 'image' | 'video' | 'pdf';

/** A file as the replies send it (the backend's SentFile): still there, or gone with only its kind. */
export type SentFile =
  | { id: string; kind: RequestFileKind; size: number; name: string }
  | { id: string; kind: RequestFileKind; gone: true };

/** The cached downloads of a request's files, and of a moment's (UI-CONVENTIONS §5). */
export const requestFileKey = (requestId: string) => ['points-request-file', requestId] as const;
export const momentFileKey = (teacherId: string, momentId: string) => ['strength-moment-file', teacherId, momentId] as const;

export const fetchRequestFile = (requestId: string, fileId: string) =>
  fetchPrivateFile(`${BASE_URL}/api/points/requests/${encodeURIComponent(requestId)}/files/${encodeURIComponent(fileStem(fileId))}`, 'Couldn’t load this file.');

export const fetchMomentFile = (teacherId: string, momentId: string, fileId: string) =>
  fetchPrivateFile(
    `${BASE_URL}/api/teachers/${encodeURIComponent(teacherId)}/strengths/moments/${encodeURIComponent(momentId)}/files/${encodeURIComponent(fileStem(fileId))}`,
    'Couldn’t load this file.',
  );

/**
 * HR takes a file down (BR-PTS-237). Resolves once it's removed, or was already (404: gone, nothing left to do); throws
 * on a refusal or no answer, so the viewer's dialog stays. Then every list that shows it loads fresh: the moments, My
 * requests and To approve. Its cached download is left alone: a gone file is never loaded again, and taking the cache
 * away under the open viewer would fetch it again (a 404).
 */
export async function takeDownRequestFile(qc: QueryClient, fileId: string): Promise<void> {
  try {
    await apiFetch<{ ok: true }>(`/api/points/request-files/${encodeURIComponent(fileStem(fileId))}/remove`, { method: 'POST' });
  } catch (e) {
    if (!(e instanceof ApiError && e.status === 404)) throw e;
  }
  void qc.invalidateQueries({ predicate: q => q.queryKey[0] === 'points-strengths' && q.queryKey[2] === 'moments' });
  void qc.invalidateQueries({ queryKey: ['points-requests'] });
  void qc.invalidateQueries({ queryKey: waitingRequestsKey });
}
