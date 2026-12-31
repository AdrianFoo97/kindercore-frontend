import { fetchPurchasePhoto, type PurchasePhoto } from '../../api/purchaseRequests.js';
import AttachmentPicker, { RemoveTileButton, type AttachmentRules } from '../../components/common/AttachmentPicker.js';
import { usePrivateFileUrl } from '../../components/common/PrivateAttachments.js';
import { MAX_PURCHASE_PHOTOS, PURCHASE_PHOTO_RULES, purchasePhotoProblem } from './purchaseDisplay.js';
import { STAFF_RADIUS } from '../../components/common/staffTheme.js';

// Request an Item → "Photos": on a new request, just the picker; while editing,
// the photos already sent (each can be removed) and room to add more — up to
// MAX_PURCHASE_PHOTOS in all. Nothing changes until the request is saved.

const TILE = 84;
/** A kept photo's corners (the staff block radius). */
const KEPT_RADIUS = STAFF_RADIUS.block;

interface Props {
  /** Editing: the request, and the photos it has that are still kept. */
  requestId?: string;
  kept: PurchasePhoto[];
  onRemoveKept: (id: string) => void;
  added: File[];
  onAdded: (files: File[]) => void;
  theme: { accent: string; muted: string; border: string };
  disabled?: boolean;
}

export default function RequestPhotosField({ requestId, kept, onRemoveKept, added, onAdded, theme, disabled }: Props) {
  const room = MAX_PURCHASE_PHOTOS - kept.length;
  const rules: AttachmentRules = {
    ...PURCHASE_PHOTO_RULES,
    max: room,
    problemOf: (file, picked) => (picked.length >= room ? `You can add up to ${MAX_PURCHASE_PHOTOS} photos in all.` : purchasePhotoProblem([...picked, file])),
  };
  return (
    <div>
      {requestId && kept.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 8 }}>
          {kept.map((p, i) => <KeptPhoto key={p.id} requestId={requestId} photo={p} number={i + 1} disabled={disabled} onRemove={() => onRemoveKept(p.id)} />)}
        </div>
      )}
      {room > 0 || added.length > 0
        ? <AttachmentPicker files={added} onChange={onAdded} rules={rules} theme={theme} disabled={disabled} addLabel="Add photos" numberFrom={kept.length + 1} />
        : <div style={{ fontSize: 13, color: theme.muted }}>{MAX_PURCHASE_PHOTOS} photos is the most — remove one to add another.</div>}
    </div>
  );
}

function KeptPhoto({ requestId, photo, number, onRemove, disabled }: { requestId: string; photo: PurchasePhoto; number: number; onRemove: () => void; disabled?: boolean }) {
  const { url } = usePrivateFileUrl({
    file: { id: photo.id, kind: 'image', size: photo.size, name: photo.name },
    cacheKey: ['purchase-photo', requestId],
    load: fileId => fetchPurchasePhoto(requestId, fileId),
  });
  return (
    <div title={photo.name} style={{ position: 'relative', width: TILE, height: TILE, borderRadius: KEPT_RADIUS, background: '#0f172a', flexShrink: 0 }}>
      {url && <img src={url} alt={photo.name} style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: KEPT_RADIUS, display: 'block' }} />}
      {!disabled && <RemoveTileButton label={`Remove photo ${number}`} onClick={onRemove} />}
    </div>
  );
}
