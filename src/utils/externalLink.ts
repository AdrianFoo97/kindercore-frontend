/**
 * Opens a link someone outside the school gave us (e.g. an applicant's resume
 * link) — but only an https:// one. A stored `javascript:` or `data:` link
 * would otherwise run inside the app when HR clicks it.
 */
export function isSafeExternalUrl(url: string): boolean {
  try {
    return new URL(url).protocol === 'https:';
  } catch {
    return false;
  }
}

/**
 * Whether a typed link is a whole https link — it starts with https:// and reads as a web address: the server's
 * isFullWebLink (validators/webLink.ts). Stricter than isSafeExternalUrl, which also takes a typo like "https:/youtu.be".
 */
export function isFullWebLink(url: string): boolean {
  return /^https:\/\//i.test(url) && isSafeExternalUrl(url);
}

/** Why a typed link can't be saved — the server's words for an http or broken one. */
export const HTTPS_LINK_PROBLEM = 'Use a link that starts with https://';

/**
 * The reason a link typed into a form can't be kept, or null (blank is fine): only https links are drawn, so only those
 * are saved — the server refuses the rest with the same reason. Shown under the field, with Save off until it's fixed.
 */
export function linkProblem(link: string, reason = HTTPS_LINK_PROBLEM): string | null {
  const typed = link.trim();
  return typed && !isFullWebLink(typed) ? reason : null;
}

/** The longest guide video link kept — the server's MAX_VIDEO_URL (guideVideo.logic.ts). */
export const MAX_VIDEO_URL = 500;

/**
 * Why a guide's video link can't be saved, or null: the stored one may be sent back unchanged (spaces around either
 * ignored), even an http one saved before links had to be https; a new or changed one must be a whole https link of at
 * most MAX_VIDEO_URL characters. The server's videoUrlProblem (guideVideo.logic.ts).
 */
export function videoLinkProblem(next: string, current: string | null | undefined, reason = HTTPS_LINK_PROBLEM): string | null {
  const typed = next.trim();
  if (typed && typed === (current ?? '').trim()) return null;
  return typed.length > MAX_VIDEO_URL ? reason : linkProblem(typed, reason);
}

/** Opens the link in a new tab; returns false (and opens nothing) when it isn't a safe https link. */
export function openExternalUrl(url: string): boolean {
  if (!isSafeExternalUrl(url)) return false;
  window.open(url, '_blank', 'noopener,noreferrer');
  return true;
}
