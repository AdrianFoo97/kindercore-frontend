import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { fetchVisionBanner, visionBannerKey } from '../../api/visionBanner.js';
import { useBlobUrl } from '../../hooks/useBlobUrl.js';

// The vision banner's photo (ADR 0077), shared by Settings → Company (the banner and its Edit vision pop-up) and the staff
// app's Our culture. It's decoration: while it loads, if it fails, or with none, each banner shows its own picture-less
// look — never a spinner or an error.

/** The photo's address once loaded (null before, with none, or when it failed), and whether it failed. */
export function useVisionBannerPhoto(imageId: string | null): { url: string | null; failed: boolean } {
  const q = useQuery({
    queryKey: visionBannerKey(imageId ?? ''),
    queryFn: () => fetchVisionBanner(imageId ?? ''),
    enabled: !!imageId,
    // The id is the version: these bytes never change.
    staleTime: Infinity,
    retry: false,
  });
  const url = useBlobUrl(imageId ? q.data : null);
  return { url, failed: !!imageId && q.isError };
}

const CSS = `
  .vision-photo { transition: opacity 200ms ease-out; }
  @media (prefers-reduced-motion: reduce) { .vision-photo { transition: none; } }
`;

/** The photo, `alt=""` (the vision's words carry the meaning), faded in over 200 ms once drawn. */
export function VisionBannerImg({ url, style, className }: { url: string; style?: React.CSSProperties; className?: string }) {
  const [shown, setShown] = useState<string | null>(null);
  return (
    <>
      <style>{CSS}</style>
      <img src={url} alt="" onLoad={() => setShown(url)} className={`vision-photo${className ? ` ${className}` : ''}`}
        style={{ display: 'block', objectFit: 'cover', opacity: shown === url ? 1 : 0, ...style }} />
    </>
  );
}
