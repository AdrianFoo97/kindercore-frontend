import { useQuery } from '@tanstack/react-query';
import { fetchMyIcon, fetchMyPhoto } from '../../api/profilePhoto.js';
import { useBlobUrl } from '../../hooks/useBlobUrl.js';

// The signed-in person's round avatar: their profile photo when they've set
// one (My Profile), otherwise the first letter of their name.

export const MY_PHOTO_KEY = ['my-photo'];
/** Your favourite icon's key (ADR 0078) — saving puts the answer in (setQueryData). */
export const MY_ICON_KEY = ['my-icon'];
/** The photo rarely changes — reloaded after an upload (invalidate MY_PHOTO_KEY). The icon, the same. */
const PHOTO_STALE_MS = 30 * 60_000;

/**
 * Your favourite icon's key, read from the server (never the saved sign-in: right on a second device and in View Staff
 * App). `enabled`: only where your photo shows. Undefined while loading; the seedling if it can't be read.
 */
export function useMyIcon(enabled = true) {
  return useQuery({ queryKey: MY_ICON_KEY, queryFn: fetchMyIcon, staleTime: PHOTO_STALE_MS, retry: false, enabled });
}

/** A blob URL for your photo, or null (none set, or still loading). */
export function useMyPhotoUrl(): string | null {
  const { data: blob } = useQuery({ queryKey: MY_PHOTO_KEY, queryFn: fetchMyPhoto, staleTime: PHOTO_STALE_MS, retry: false });
  return useBlobUrl(blob);
}

interface Props {
  name: string;
  size: number;
  /** The letter avatar's look (colour, border…) — also the frame around the photo. */
  style?: React.CSSProperties;
}

export default function MyAvatar({ name, size, style }: Props) {
  const url = useMyPhotoUrl();
  return (
    <div style={{
      width: size, height: size, borderRadius: '50%', flexShrink: 0, overflow: 'hidden', boxSizing: 'border-box',
      display: 'flex', alignItems: 'center', justifyContent: 'center', ...style,
    }}>
      {url
        ? <img src={url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
        : (name || '?').charAt(0).toUpperCase()}
    </div>
  );
}
