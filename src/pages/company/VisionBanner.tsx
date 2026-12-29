import { useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faEye, faPen } from '@fortawesome/free-solid-svg-icons';
import { patchSetting } from '../../api/settings.js';
import FormModal from '../../components/common/FormModal.js';
import { useToast } from '../../components/common/Toast.js';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import { VISION_MAX, lengthProblem, visionOf, type Vision } from '../../utils/companyProfile.js';
import { FieldPair, INDIGO, TextField, secondaryButton } from './companyParts.js';
import VisionArt from './VisionArt.js';

// The Vision banner (UI-CONVENTIONS §5 "Settings → Company" → Vision banner): the vision with its Chinese under it, the
// picture at the right (left out under 760 wide), and "Edit vision", which opens its pop-up. Saved at once.

const CSS = `
  .vision-banner { container-type: inline-size; }
  .vision-art { display: none; }
  /* The text stops short of the picture, which sits at the right. */
  @container (min-width: 760px) { .vision-art { display: block; } .vision-text { max-width: min(640px, calc(100cqw - 328px)) !important; } }
  .vision-edit:focus-visible { outline: 2px solid ${INDIGO}; outline-offset: 2px; }
  @media (hover: hover) { .vision-edit:hover { background: #f8fafc !important; } }
`;

export default function VisionBanner({ vision, canEdit, onSaved }: { vision: Vision; canEdit: boolean; onSaved: (v: Vision) => void }) {
  const { isMobile } = useIsMobile();
  const [editing, setEditing] = useState(false);
  const has = vision.text.trim() !== '';
  const editLabel = has ? 'Edit vision' : 'Add vision';

  return (
    <section className="vision-banner" aria-label="Vision" style={{
      position: 'relative', overflow: 'hidden', borderRadius: 14, minHeight: 180, boxSizing: 'border-box',
      background: 'linear-gradient(135deg, #eef2ff, #e0f2fe)', padding: isMobile ? 20 : 32,
    }}>
      <style>{CSS}</style>
      {!isMobile && <VisionArt className="vision-art" style={{ position: 'absolute', right: 0, bottom: 0 }} />}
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
      {editing && <VisionModal vision={vision} onClose={() => setEditing(false)} onSaved={onSaved} />}
    </section>
  );
}

function VisionModal({ vision, onClose, onSaved }: { vision: Vision; onClose: () => void; onSaved: (v: Vision) => void }) {
  const { isMobile } = useIsMobile();
  const { showToast } = useToast();
  const [text, setText] = useState(vision.text);
  const [zh, setZh] = useState(vision.zh ?? '');
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const textTooLong = lengthProblem(text, VISION_MAX);
  const zhTooLong = lengthProblem(zh, VISION_MAX);
  const problem = !text.trim() ? 'Enter the vision.' : textTooLong ?? zhTooLong;

  const save = async () => {
    setSaving(true); setFailed(null);
    try {
      const res = await patchSetting('company_vision', { text, zh });
      onSaved(visionOf(res.value));
      showToast('Vision saved');
      onClose();
    } catch (e) {
      setFailed(e instanceof Error && e.message ? e.message : 'Couldn’t save the vision.');
      setSaving(false);
    }
  };

  return (
    <FormModal title={vision.text.trim() ? 'Edit vision' : 'Add vision'} width={640} onClose={onClose}
      primary={{ label: saving ? 'Saving…' : 'Save', onClick: () => void save(), busy: saving, disabled: !!problem }}
      problemText={failed ?? problem ?? undefined} problemTone={failed || textTooLong || zhTooLong ? 'error' : 'info'}>
      <FieldPair phone={isMobile}>
        <TextField id="vision-text" label="Vision" rows={3} value={text} onChange={v => { setText(v); setFailed(null); }} problem={textTooLong} phone={isMobile} />
        <TextField id="vision-zh" label="Vision in Chinese" rows={3} zh value={zh} onChange={v => { setZh(v); setFailed(null); }} problem={zhTooLong} phone={isMobile} />
      </FieldPair>
    </FormModal>
  );
}
