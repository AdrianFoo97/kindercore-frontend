import { useRef, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCircleInfo, faImage, faSpinner } from '@fortawesome/free-solid-svg-icons';
import { VisionBannerImg, useVisionBannerPhoto } from '../../components/common/VisionBannerPhoto.js';
import { useBlobUrl } from '../../hooks/useBlobUrl.js';
import { useDelayedFlag } from '../../hooks/useDelayedFlag.js';
import { MAX_PHOTO_SIDE, PHOTO_ACCEPT, pickedPhotoProblem } from '../operations/guidePhotos/guidePhotoRules.js';
import { shrinkPhoto } from '../../utils/shrinkPhoto.js';
import { INDIGO, fieldLabel, secondaryButton } from './companyParts.js';

// Edit vision → "Banner photo" (UI-CONVENTIONS §5 "Settings → Company" → The photo field; ADR 0077): optional; one crop
// everywhere, 2 : 1 centred, so the preview is what staff see on Our culture. Picked photos are shrunk on the device;
// nothing is uploaded or removed until the pop-up's Save, so Cancel undoes it (no confirm).

/** The photo as it will be saved: the current one kept, none, or a new one picked (shrunk, ready to upload). */
export type BannerPhotoChoice = { kind: 'kept' } | { kind: 'none' } | { kind: 'new'; blob: Blob; small: boolean };

/** Narrower than this before shrinking, a photo may look blurry across the banner. */
const SMALL_WIDTH = 1000;
const PREVIEW_WIDTH = 296;

const CSS = `
  .banner-photo-add:focus-visible, .banner-photo-btn:focus-visible { outline: 2px solid ${INDIGO}; outline-offset: 2px; }
  @media (hover: hover) { .banner-photo-add:hover, .banner-photo-btn:hover { background: #f8fafc !important; } }
`;

export default function BannerPhotoField({ imageId, choice, onChoice, preparing, onPreparing, phone }: {
  /** The saved photo's id (null with none). */
  imageId: string | null;
  choice: BannerPhotoChoice;
  onChoice: (c: BannerPhotoChoice) => void;
  /** A pick is being shrunk — the pop-up's Save waits for it. */
  preparing: boolean;
  onPreparing: (busy: boolean) => void;
  phone: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const saved = useVisionBannerPhoto(choice.kind === 'kept' ? imageId : null);
  const picked = useBlobUrl(choice.kind === 'new' ? choice.blob : null);
  const url = choice.kind === 'new' ? picked : saved.url;
  const spinner = useDelayedFlag(preparing);
  const has = preparing || choice.kind === 'new' || (choice.kind === 'kept' && !!imageId);

  const pick = async (file: File | undefined) => {
    if (!file) return;
    setProblem(null);
    const refused = pickedPhotoProblem(file);
    if (refused) { setProblem(refused); return; }
    onPreparing(true);
    try {
      const bitmap = await createImageBitmap(file);
      const small = bitmap.width < SMALL_WIDTH;
      bitmap.close();
      onChoice({ kind: 'new', blob: await shrinkPhoto(file, MAX_PHOTO_SIDE), small });
    } catch {
      setProblem(`“${file.name}” isn’t a photo we can take (JPG, PNG or WebP).`);
    } finally {
      onPreparing(false);
    }
  };
  const choose = () => input.current?.click();
  const box: React.CSSProperties = {
    width: phone ? '100%' : PREVIEW_WIDTH, aspectRatio: '2 / 1', borderRadius: 10, boxSizing: 'border-box', flexShrink: 0,
  };

  return (
    <div style={{ marginTop: 16 }}>
      <style>{CSS}</style>
      <span id="banner-photo-label" style={fieldLabel}>Banner photo</span>
      <input ref={input} type="file" accept={PHOTO_ACCEPT} hidden aria-labelledby="banner-photo-label"
        onChange={e => { void pick(e.target.files?.[0]); e.target.value = ''; }} />
      {!has ? (
        <button type="button" className="banner-photo-add" onClick={choose} aria-describedby="banner-photo-label" style={{
          ...box, border: '1px dashed #cbd5e1', background: '#fff', cursor: 'pointer', fontFamily: 'inherit',
          display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 6,
        }}>
          <FontAwesomeIcon icon={faImage} aria-hidden style={{ fontSize: 20, color: INDIGO }} />
          <span style={{ fontSize: 13, fontWeight: 600, color: INDIGO }}>Add photo</span>
        </button>
      ) : (
        <div style={{ display: 'flex', flexDirection: phone ? 'column' : 'row', alignItems: phone ? 'stretch' : 'flex-start', gap: phone ? 8 : 12 }}>
          <div style={{ ...box, position: 'relative', overflow: 'hidden', border: '1px solid #e2e8f0', background: '#f1f5f9' }}>
            {preparing ? (
              spinner && (
                <span style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <FontAwesomeIcon icon={faSpinner} spin aria-label="Preparing the photo" style={{ fontSize: 16, color: '#64748b' }} />
                </span>
              )
            ) : url && <VisionBannerImg url={url} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }} />}
          </div>
          <div style={{ display: 'flex', flexDirection: phone ? 'row' : 'column', alignItems: 'flex-start', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" className="banner-photo-btn" onClick={choose} disabled={preparing} style={secondaryButton(phone, preparing)}>
              <FontAwesomeIcon icon={faImage} aria-hidden style={{ fontSize: 11 }} />Replace photo
            </button>
            <button type="button" className="banner-photo-btn" onClick={() => { setProblem(null); onChoice({ kind: 'none' }); }} disabled={preparing} style={{
              minHeight: phone ? 44 : 32, padding: '0 4px', border: 'none', background: 'none', fontFamily: 'inherit',
              fontSize: 13, fontWeight: 600, color: '#475569', cursor: preparing ? 'default' : 'pointer',
            }}>Remove photo</button>
          </div>
        </div>
      )}
      {problem && <p role="alert" style={{ margin: '8px 0 0', fontSize: 13, fontWeight: 600, color: '#b91c1c', overflowWrap: 'anywhere' }}>{problem}</p>}
      {!problem && choice.kind === 'new' && choice.small && (
        <p style={{ margin: '8px 0 0', fontSize: 13, color: '#64748b', display: 'flex', alignItems: 'baseline', gap: 6 }}>
          <FontAwesomeIcon icon={faCircleInfo} aria-hidden style={{ fontSize: 12 }} />This photo is small, so it may look blurry.
        </p>
      )}
    </div>
  );
}
