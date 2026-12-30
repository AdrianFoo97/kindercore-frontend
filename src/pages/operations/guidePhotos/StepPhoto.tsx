import { useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCircleExclamation, faExpand, faImage, faSpinner } from '@fortawesome/free-solid-svg-icons';
import { fetchGuideImage } from '../../../api/guideImages.js';
import { PrivateFileViewer, usePrivateFileUrl, type FileProps } from '../../../components/common/PrivateAttachments.js';
import { useDelayedFlag } from '../../../hooks/useDelayedFlag.js';

// A How-To Guide step's photo: shown under the step, tap to see it full
// screen. Private (signed-in staff only), so it's fetched with the login and
// shown from a blob URL — one download shared by every place that shows it.

/** Shared cache key for step photos (the poster reads the same downloads). */
export const GUIDE_IMAGE_KEY = ['guide-image'] as const;

export function guideImageFile(imageId: string, name: string): FileProps {
  return { file: { id: imageId, kind: 'image', size: 0, name }, cacheKey: GUIDE_IMAGE_KEY, load: fetchGuideImage };
}

/** The photo's blob URL (null while loading), for anything drawing it itself — e.g. the poster. */
export function useGuideImageUrl(imageId: string, name = 'Step photo') {
  return usePrivateFileUrl(guideImageFile(imageId, name));
}

interface Props {
  imageId: string;
  /** The step title — used as the photo's description. */
  alt: string;
  /** Height of the shown photo, px. */
  height?: number;
}

export default function StepPhoto({ imageId, alt, height = 160 }: Props) {
  const [open, setOpen] = useState(false);
  const { url, isError, reason } = useGuideImageUrl(imageId, alt);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-label={`Open photo: ${alt}`} title="Open photo" style={{
        display: 'block', height, maxWidth: '100%', minWidth: Math.round(height * 1.2), padding: 0, marginTop: 10,
        border: '1px solid #e2e8f0', borderRadius: 10, overflow: 'hidden', background: '#f1f5f9', cursor: 'pointer',
      }}>
        {url ? (
          <img src={url} alt={alt} style={{ display: 'block', height: '100%', width: 'auto', maxWidth: '100%', objectFit: 'cover' }} />
        ) : (
          <span style={{ display: 'flex', height: '100%', alignItems: 'center', justifyContent: 'center', gap: 6, padding: '0 12px', color: '#64748b', fontSize: 12 }}>
            <FontAwesomeIcon icon={isError ? faCircleExclamation : faImage} />
            {isError ? reason : 'Loading photo…'}
          </span>
        )}
      </button>
      {open && <StepPhotoViewer {...guideImageFile(imageId, alt)} onClose={() => setOpen(false)} />}
    </>
  );
}

function StepPhotoViewer({ file, cacheKey, load, onClose }: FileProps & { onClose: () => void }) {
  return <PrivateFileViewer files={[file]} index={0} cacheKey={cacheKey} load={load} onClose={onClose} />;
}

/**
 * A step's photo on the guide page (UI-CONVENTIONS §5 "How-To Guide page — reading one guide", "Step photo"): the photo at
 * its own shape — never cropped, never upscaled, no panel around it — left-aligned under the text, at most 100% × 220 on
 * a phone (desktop passes 360 × 270). Tap opens it full screen; a small expand badge says so. Loading says so only after
 * 250 ms; a failure says so, with Retry.
 */
export function StepPhotoPanel({ imageId, alt, maxWidth = '100%', maxHeight = 220 }: {
  imageId: string; alt: string; maxWidth?: number | string; maxHeight?: number;
}) {
  const [open, setOpen] = useState(false);
  const { url, failed, retry } = useGuideImageUrl(imageId, alt);
  const slow = useDelayedFlag(!url && !failed);
  const note = { display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, color: '#64748b' } as const;
  if (url) {
    return (
      <>
        <button type="button" onClick={() => setOpen(true)} aria-label={`Open photo: ${alt}`} title="Open photo" style={{
          display: 'block', position: 'relative', width: 'fit-content', maxWidth: '100%', marginTop: 8, padding: 0, border: 'none',
          background: 'none', borderRadius: 10, overflow: 'hidden', cursor: 'zoom-in',
        }}>
          <img src={url} alt={alt} style={{ display: 'block', width: 'auto', height: 'auto', maxWidth, maxHeight, borderRadius: 10 }} />
          {/* A hairline over the photo's edge, so a white photo keeps one. */}
          <span aria-hidden style={{ position: 'absolute', inset: 0, borderRadius: 10, boxShadow: 'inset 0 0 0 1px rgba(15,23,42,0.06)', pointerEvents: 'none' }} />
          <span aria-hidden style={{
            position: 'absolute', right: 8, bottom: 8, width: 28, height: 28, borderRadius: '50%', background: 'rgba(15,23,42,0.55)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff',
          }}>
            <FontAwesomeIcon icon={faExpand} style={{ fontSize: 12 }} />
          </span>
        </button>
        {open && <StepPhotoViewer {...guideImageFile(imageId, alt)} onClose={() => setOpen(false)} />}
      </>
    );
  }
  // Its size isn't known yet: a plain box holds the place.
  return (
    <div style={{
      display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 4, width: '100%', maxWidth,
      height: 160, marginTop: 8, padding: 12, borderRadius: 10, background: '#f8fafc', boxSizing: 'border-box',
    }}>
      {failed ? (
        <>
          <span role="alert" style={note}><FontAwesomeIcon icon={faCircleExclamation} aria-hidden />Couldn’t load the photo.</span>
          <button type="button" onClick={retry} style={{
            minHeight: 44, padding: '0 12px', border: 'none', background: 'none', color: 'var(--sop-accent, #7c3aed)',
            fontSize: 13, fontWeight: 700, fontFamily: 'inherit', cursor: 'pointer',
          }}>Retry</button>
        </>
      ) : slow && (
        <span style={note}><FontAwesomeIcon icon={faSpinner} spin aria-hidden />Loading photo…</span>
      )}
    </div>
  );
}
