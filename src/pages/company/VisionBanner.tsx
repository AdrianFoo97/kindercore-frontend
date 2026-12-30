import { useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faEye, faPen } from '@fortawesome/free-solid-svg-icons';
import { patchSetting } from '../../api/settings.js';
import { removeVisionBanner, uploadVisionBanner } from '../../api/visionBanner.js';
import FormModal from '../../components/common/FormModal.js';
import { useToast } from '../../components/common/Toast.js';
import { VisionBannerImg, useVisionBannerPhoto } from '../../components/common/VisionBannerPhoto.js';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import { VISION_MAX, lengthProblem, visionOf, type Vision } from '../../utils/companyProfile.js';
import BannerPhotoField, { type BannerPhotoChoice } from './BannerPhotoField.js';
import { FieldPair, INDIGO, TextField, secondaryButton } from './companyParts.js';
import VisionArt from './VisionArt.js';

// The Vision banner (UI-CONVENTIONS §5 "Settings → Company" → Vision banner): the vision with its Chinese under it, the
// picture at the right — the banner photo when one is set (ADR 0077), else the drawn art; left out under 760 wide — and
// "Edit vision", which opens its pop-up. Saved at once.

const CSS = `
  .vision-banner { container-type: inline-size; }
  .vision-art { display: none; }
  /* The text stops short of the picture, which sits at the right. */
  @container (min-width: 760px) { .vision-art { display: block; } .vision-text { max-width: min(640px, calc(100cqw - 328px)) !important; } }
  .vision-edit:focus-visible { outline: 2px solid ${INDIGO}; outline-offset: 2px; }
  @media (hover: hover) { .vision-edit:hover { background: #f8fafc !important; } }
`;

export default function VisionBanner({ vision, imageId, canEdit, onSaved, onPhoto }: {
  vision: Vision; canEdit: boolean; onSaved: (v: Vision) => void;
  /** The banner photo's id, or null with none. */
  imageId: string | null;
  /** The photo was replaced (its new id) or removed (null). */
  onPhoto: (imageId: string | null) => void;
}) {
  const { isMobile } = useIsMobile();
  const [editing, setEditing] = useState(false);
  // Loading or failed → the art, nothing said.
  const photo = useVisionBannerPhoto(isMobile ? null : imageId);
  const has = vision.text.trim() !== '';
  const editLabel = has ? 'Edit vision' : 'Add vision';

  return (
    <section className="vision-banner" aria-label="Vision" style={{
      position: 'relative', overflow: 'hidden', borderRadius: 14, minHeight: 180, boxSizing: 'border-box',
      background: 'linear-gradient(135deg, #eef2ff, #e0f2fe)', padding: isMobile ? 20 : 32,
    }}>
      <style>{CSS}</style>
      {!isMobile && (photo.url ? (
        // The photo takes the art's place: the right 280, full height, its left edge faded into the gradient.
        <div className="vision-art" style={{
          position: 'absolute', top: 0, right: 0, bottom: 0, width: 280,
          maskImage: 'linear-gradient(to right, transparent, #000 40%)', WebkitMaskImage: 'linear-gradient(to right, transparent, #000 40%)',
        }}>
          <VisionBannerImg url={photo.url} style={{ width: '100%', height: '100%' }} />
        </div>
      ) : <VisionArt className="vision-art" style={{ position: 'absolute', right: 0, bottom: 0 }} />)}
      <div style={{ position: 'relative', display: 'flex', alignItems: 'flex-start', gap: 16 }}>
        <div className="vision-text" style={{ flex: 1, minWidth: 0, maxWidth: 640 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 700, color: '#4338ca' }}>
            <FontAwesomeIcon icon={faEye} aria-hidden style={{ fontSize: 12 }} />Vision
          </div>
          <p style={{
            margin: '12px 0 0', fontSize: isMobile ? 18 : 22, fontWeight: 700, lineHeight: 1.35,
            color: has ? '#0f172a' : '#64748b', overflowWrap: 'anywhere', whiteSpace: 'pre-line',
          }}>{has ? vision.text : 'No vision yet.'}</p>
          {has && vision.zh && (
            <p lang="zh" style={{ margin: '4px 0 0', fontSize: 15, color: '#475569', lineHeight: 1.5, overflowWrap: 'anywhere', whiteSpace: 'pre-line' }}>
              {vision.zh}
            </p>
          )}
        </div>
        {canEdit && (isMobile && has ? (
          <button type="button" className="vision-edit" onClick={() => setEditing(true)} aria-label={editLabel} title={editLabel}
            style={{ ...secondaryButton(true), width: 44, padding: 0, justifyContent: 'center', marginLeft: 'auto' }}>
            <FontAwesomeIcon icon={faPen} aria-hidden style={{ fontSize: 13 }} />
          </button>
        ) : (
          <button type="button" className="vision-edit" onClick={() => setEditing(true)} style={{ ...secondaryButton(isMobile), marginLeft: 'auto' }}>
            <FontAwesomeIcon icon={faPen} aria-hidden style={{ fontSize: 11 }} />{editLabel}
          </button>
        ))}
      </div>
      {editing && <VisionModal vision={vision} imageId={imageId} onClose={() => setEditing(false)} onSaved={onSaved} onPhoto={onPhoto} />}
    </section>
  );
}

function VisionModal({ vision, imageId, onClose, onSaved, onPhoto }: {
  vision: Vision; imageId: string | null; onClose: () => void; onSaved: (v: Vision) => void; onPhoto: (imageId: string | null) => void;
}) {
  const { isMobile } = useIsMobile();
  const { showToast } = useToast();
  const [text, setText] = useState(vision.text);
  const [zh, setZh] = useState(vision.zh ?? '');
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const [photo, setPhoto] = useState<BannerPhotoChoice>({ kind: imageId ? 'kept' : 'none' });
  const [preparing, setPreparing] = useState(false);
  const textTooLong = lengthProblem(text, VISION_MAX);
  const zhTooLong = lengthProblem(zh, VISION_MAX);
  const problem = !text.trim() ? 'Enter the vision.' : textTooLong ?? zhTooLong ?? (preparing ? 'Preparing the photo…' : null);

  // The words first, then the photo: a photo never shows without the vision. A photo that fails keeps the pop-up open
  // (the words are saved by then; Save again sends both).
  const save = async () => {
    setSaving(true); setFailed(null);
    try {
      const res = await patchSetting('company_vision', { text, zh });
      onSaved(visionOf(res.value));
    } catch (e) {
      setFailed(e instanceof Error && e.message ? e.message : 'Couldn’t save the vision.');
      setSaving(false);
      return;
    }
    try {
      if (photo.kind === 'new') {
        const { imageId: saved } = await uploadVisionBanner(photo.blob);
        onPhoto(saved);
        setPhoto({ kind: 'kept' });
      } else if (photo.kind === 'none' && imageId) {
        await removeVisionBanner();
        onPhoto(null);
      }
    } catch {
      setFailed('Couldn’t save the photo. Try again.');
      setSaving(false);
      return;
    }
    showToast('Vision saved');
    onClose();
  };

  return (
    <FormModal title={vision.text.trim() ? 'Edit vision' : 'Add vision'} width={640} phone="popup" onClose={onClose}
      primary={{ label: saving ? 'Saving…' : 'Save', onClick: () => void save(), busy: saving, disabled: !!problem }}
      problemText={failed ?? problem ?? undefined} problemTone={failed || textTooLong || zhTooLong ? 'error' : 'info'}>
      <FieldPair phone={isMobile}>
        <TextField id="vision-text" label="Vision" rows={3} value={text} onChange={v => { setText(v); setFailed(null); }} problem={textTooLong} phone={isMobile} />
        <TextField id="vision-zh" label="Vision in Chinese" rows={3} zh value={zh} onChange={v => { setZh(v); setFailed(null); }} problem={zhTooLong} phone={isMobile} />
      </FieldPair>
      <BannerPhotoField imageId={imageId} choice={photo} onChoice={c => { setPhoto(c); setFailed(null); }}
        preparing={preparing} onPreparing={setPreparing} phone={isMobile} />
    </FormModal>
  );
}
