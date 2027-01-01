import { useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCircleExclamation, faFilePdf, faPlay } from '@fortawesome/free-solid-svg-icons';
import { fileSizeLabel } from '../../pages/facilities/facilityDisplay.js';
import { PrivateFileViewer, type FileCaption } from './PrivateFileViewer.js';
import { isGone, usePrivateFileUrl, type FileProps, type ShownFile } from './privateFiles.js';

// A record's photos, videos and PDFs: a row of thumbnails, tap one to open it in the viewer. The
// files are private, so each is fetched with the login (by the caller's `load`) and shown from a
// blob URL. Photos load straight away; a video or a PDF only when opened. A file that's gone keeps
// its place.
// Used by facility reports, purchase requests, staff notices, points requests / moments and reward receipts.

export { PrivateFileViewer, type FileCaption, type PrivateFileViewerProps } from './PrivateFileViewer.js';
export { isGone, usePrivateFileUrl, type FileProps, type GoneFile, type PrivateFile, type ShownFile } from './privateFiles.js';

const THUMB = 64;

interface Props {
  files: ShownFile[];
  /** Cache key prefix for the downloads, e.g. ['facility-attachment', issueId]. */
  cacheKey: readonly unknown[];
  load: (fileId: string) => Promise<Blob>;
  /** Thumbnail size, px. */
  size?: number;
  /** Off for points files (ADR 0054 D). Default true. */
  allowDownload?: boolean;
  caption?: FileCaption;
  /** Shows the take-down in the viewer. */
  onRemove?: (fileId: string) => Promise<void>;
  /** The take-down dialog's last sentence, e.g. "The request stays." */
  removeNote?: string;
  /** At most this many thumbnails, then a "+N" that opens the next one (a table cell). Default: all. */
  max?: number;
  /** The row's own gap above it; default 8. */
  marginTop?: number;
}

export default function PrivateAttachments({ files, cacheKey, load, size = THUMB, allowDownload = true, caption, onRemove, removeNote, max, marginTop = 8 }: Props) {
  const [open, setOpen] = useState<number | null>(null);
  const shown = max === undefined ? files : files.slice(0, max);
  const more = files.length - shown.length;
  return (
    <>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop }}>
        {shown.map((f, i) => (isGone(f) ? <GoneThumb key={f.id} size={size} /> : (
          <button key={f.id} type="button" onClick={() => setOpen(i)} aria-label={f.kind === 'pdf' ? `Open the document “${f.name}”` : `Open ${f.kind} ${f.name}`} title={f.name} style={{
            position: 'relative', width: size, height: size, padding: 0, borderRadius: 10, overflow: 'hidden', border: '1px solid #e2e8f0',
            background: f.kind === 'video' ? '#0f172a' : '#f1f5f9', cursor: 'pointer', flexShrink: 0,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}>
            {f.kind === 'image' ? <ImageThumb file={f} cacheKey={cacheKey} load={load} /> : f.kind === 'pdf' ? <PdfThumb name={f.name} /> : (
              <span style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 4, color: '#fff' }}>
                <FontAwesomeIcon icon={faPlay} style={{ fontSize: 16 }} />
                {f.size !== undefined && <span style={{ fontSize: 10, fontWeight: 700, opacity: 0.85 }}>{fileSizeLabel(f.size)}</span>}
              </span>
            )}
          </button>
        )))}
        {more > 0 && (
          <button type="button" onClick={() => setOpen(shown.length)} aria-label={`Open ${more} more ${more === 1 ? 'file' : 'files'}`} style={{
            width: size, height: size, padding: 0, borderRadius: 10, border: '1px solid #e2e8f0', background: '#f1f5f9', color: '#475569',
            fontSize: 12, fontWeight: 700, fontFamily: 'inherit', cursor: 'pointer', flexShrink: 0, fontVariantNumeric: 'tabular-nums',
          }}>
            +{more}
          </button>
        )}
      </div>
      {open !== null && (
        <PrivateFileViewer files={files} index={open} cacheKey={cacheKey} load={load} caption={caption}
          allowDownload={allowDownload} onRemove={onRemove} removeNote={removeNote} onClose={() => setOpen(null)} />
      )}
    </>
  );
}

function ImageThumb(props: FileProps) {
  const { url, isError } = usePrivateFileUrl(props);
  if (isError) return <FontAwesomeIcon icon={faCircleExclamation} style={{ color: '#64748b', fontSize: 16 }} />;
  return url ? <img src={url} alt={props.file.name} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} /> : null;
}

/** A document has no picture: its icon and name on one line, without ".pdf" (the tile's label and title keep it whole). Grey, not red — red means a problem here. */
function PdfThumb({ name }: { name: string }) {
  return (
    <span style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 4, padding: 4, color: '#475569' }}>
      <FontAwesomeIcon icon={faFilePdf} style={{ fontSize: 18, color: '#475569' }} />
      <span style={{
        fontSize: 11, fontWeight: 600, lineHeight: 1.2, maxWidth: '100%', padding: '0 6px', boxSizing: 'border-box',
        whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
      }}>{name.replace(/\.pdf$/i, '')}</span>
    </span>
  );
}

/** A file that has ended or was taken down: its place stays, not a button — never who removed it or why. */
function GoneThumb({ size }: { size: number }) {
  return (
    <div style={{
      width: size, height: size, borderRadius: 10, border: '1px dashed #cbd5e1', background: '#f8fafc', boxSizing: 'border-box', flexShrink: 0,
      display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 4, textAlign: 'center',
      fontSize: 11, fontWeight: 600, lineHeight: 1.25, color: '#64748b',
    }}>
      No longer available
    </div>
  );
}
