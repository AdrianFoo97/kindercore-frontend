import { ApiError, apiFetch, fetchPrivateFile, withSession } from './client.js';

// The vision banner's photo, set in Settings → Company and shown there and on the staff app's Our culture (ADR 0077).
// The setting holds the stored image's id, which is also its version: a new photo is a new id, so a cached copy is never
// stale. Upload and remove are for whoever may change the vision (admins today).

const BASE_URL = import.meta.env.VITE_API_BASE_URL ?? '';
const PATH = '/api/settings/vision-banner';

/** The `['settings']` key holding the photo's id; missing when there's no photo. Only the upload route sets it. */
export const VISION_BANNER_SETTING = 'company_vision_banner';

/** The photo's bytes are cached under this key plus the id — Settings' preview and Our culture share one download. */
export const visionBannerKey = (imageId: string) => ['vision-banner', imageId] as const;

/** The photo's id from the loaded settings, or null when there's none. */
export function visionBannerIdOf(settings: Record<string, unknown> | undefined): string | null {
  const id = settings?.[VISION_BANNER_SETTING];
  return typeof id === 'string' && id ? id : null;
}

/** The photo itself — 404 unless `imageId` is the current one (an old version included). */
export const fetchVisionBanner = (imageId: string) =>
  fetchPrivateFile(`${BASE_URL}${PATH}/${encodeURIComponent(imageId)}`, 'Couldn’t load the banner photo.');

/** Upload a (shrunk) photo as the banner; the old one is deleted. Replies with the new id. */
export async function uploadVisionBanner(photo: Blob): Promise<{ imageId: string }> {
  const form = new FormData();
  form.append('photo', photo, 'banner.jpg');
  let res: Response;
  try {
    res = await fetch(`${BASE_URL}${PATH}`, withSession({ method: 'PUT', body: form }));
  } catch {
    throw new ApiError('Unable to connect to server.', 0, 'NETWORK_ERROR');
  }
  const body = await res.json().catch(() => ({})) as { imageId?: string; message?: string; code?: string };
  if (!res.ok || !body.imageId) throw new ApiError(body.message ?? 'Couldn’t save the photo.', res.status, body.code);
  return { imageId: body.imageId };
}

/** Take the banner photo away (200 when there was none). */
export const removeVisionBanner = () => apiFetch<unknown>(PATH, { method: 'DELETE' });
