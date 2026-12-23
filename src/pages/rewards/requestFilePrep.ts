import type { AttachmentRules } from '../../components/common/AttachmentPicker.js';
import { REQUEST_FILE_LIMITS } from '../../api/pointsRequestFiles.js';
import { shrinkPhotoFile } from '../../utils/shrinkPhoto.js';
import { HEIC_TYPES, photoNotOpenedText, pickedFileKind, requestFileProblemOf, tooBigText, videoLengthProblem } from './requestForm.js';

// Getting a picked file ready to send on the Nominate form (ADR 0054): the browser-only part — reading a video's length,
// shrinking a photo. The checks and their words are plain functions in requestForm.ts; the limits are in
// api/pointsRequestFiles.ts.

/** How long to wait for a video's length before letting it on to the size check. */
const VIDEO_LENGTH_WAIT_MS = 8000;

/** A video's length in seconds, read from its metadata; null when this browser can't read it (in time). */
export function readVideoSeconds(file: File): Promise<number | null> {
  return new Promise(resolve => {
    const url = URL.createObjectURL(file);
    const video = document.createElement('video');
    let settled = false;
    const finish = (seconds: number | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      video.removeAttribute('src');
      URL.revokeObjectURL(url);
      resolve(seconds);
    };
    const timer = setTimeout(() => finish(null), VIDEO_LENGTH_WAIT_MS);
    video.preload = 'metadata';
    video.muted = true;
    video.onloadedmetadata = () => finish(Number.isFinite(video.duration) ? video.duration : null);
    video.onerror = () => finish(null);
    video.src = url;
  });
}

/**
 * Gets a picked file ready to send: a photo shrunk to a JPEG (a HEIC too, where this browser can open it; a GIF or a
 * document as it is); a video's length read and checked. A video whose length can't be read goes on (its size was checked already).
 */
export async function prepareRequestFile(file: File): Promise<{ file: File; seconds?: number } | { problem: string }> {
  if (pickedFileKind(file) === 'video') {
    const seconds = await readVideoSeconds(file);
    const problem = videoLengthProblem(file.name, seconds);
    if (problem) return { problem };
    return seconds == null ? { file } : { file, seconds };
  }
  if (pickedFileKind(file) === 'pdf' || file.type === 'image/gif') return { file };
  try {
    const shrunk = await shrinkPhotoFile(file, REQUEST_FILE_LIMITS.photoSide);
    if (shrunk.size > REQUEST_FILE_LIMITS.photoBytes) return { problem: tooBigText({ name: file.name, size: shrunk.size }, REQUEST_FILE_LIMITS.photoBytes) };
    return { file: shrunk };
  } catch {
    return { problem: photoNotOpenedText(file.name) };
  }
}

/** The form's Photos or video field (UI-CONVENTIONS §4 AttachmentPicker). No hint: a limit shows only when it's broken. */
export const REQUEST_FILE_RULES: AttachmentRules = {
  max: REQUEST_FILE_LIMITS.maxFiles,
  accept: [...REQUEST_FILE_LIMITS.photoTypes, ...HEIC_TYPES, ...REQUEST_FILE_LIMITS.videoTypes, ...REQUEST_FILE_LIMITS.documentTypes].join(','),
  problemOf: requestFileProblemOf,
  prepare: prepareRequestFile,
};
