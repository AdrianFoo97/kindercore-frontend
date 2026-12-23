import { useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCircleExclamation, faFilePdf, faPlay } from '@fortawesome/free-solid-svg-icons';
import { PrivateFileViewer, usePrivateFileUrl } from '../../components/common/PrivateAttachments.js';
import { fetchMomentFile, momentFileKey, takeDownRequestFile, type SentFile } from '../../api/pointsRequestFiles.js';
import { momentWhen, momentWho, type StrengthMoment } from '../../api/strengths.js';
import { filesNoun, filesThere } from '../rewards/requestFileWords.js';
import { malaysiaDay } from '../../utils/malaysiaDate.js';

// A moment's photos and videos (BR-PTS-241, 242; ADR 0054; UI-CONVENTIONS §5 "My strengths" → "Its files"): one
// thumbnail — the first file still there, "+2" when there are more — that opens the viewer at it. Shared by the moment row
// (My strengths, Moments) and the staff record's Strengths section. A file never offers Download (BR-PTS-234).

/** Starts loading a thumbnail this far before it scrolls into view: each photo is the full file (~1 MB). */
const LOAD_AHEAD = '200px';

/** Its size where it lives: 48 on a moment row, 40 in the staff record's table, 44 on its phone rows. */
export interface MomentThumbLook { size: number; radius: number }

/**
 * The moment's thumbnail button and its viewer; nothing when it has no files, or none left (the row then says so with
 * `goneText`). The viewer's caption is the rule's name over "21 Dec, 3:45 PM · Nominated by Mei"; HR may take a file
 * down there.
 */
export default function MomentFiles({ teacherId, moment, look, isOwner = false, withYear = true }: {
  teacherId: string; moment: StrengthMoment; look: MomentThumbLook;
  /** The person themselves: their own nomination reads "Your nomination", else "Self-nominated". */
  isOwner?: boolean;
  /** "21 Dec 2025" for another year, as the row shows it (the Moments page leaves the year to its month heading). */
  withYear?: boolean;
}) {
  const qc = useQueryClient();
  const [open, setOpen] = useState<number | null>(null);
  const files = moment.files ?? [];
  const first = filesThere(files)[0];
  if (!first) return null;

  // The time tells two moments of the same day apart.
  const when = momentWhen(moment, malaysiaDay(new Date()), withYear);
  const cacheKey = momentFileKey(teacherId, moment.id);
  const load = (fileId: string) => fetchMomentFile(teacherId, moment.id, fileId);
  // "+2" counts gone files too, so it matches the viewer's "1 of 3".
  const more = files.length - 1;
  const remove = moment.canRemoveFiles
    ? { onRemove: (fileId: string) => takeDownRequestFile(qc, fileId), removeNote: 'The moment stays.' }
    : {};

  return (
    <>
      <button type="button" onClick={() => setOpen(files.indexOf(first))}
        aria-label={`Open the ${filesNoun(files)} from “${moment.rule}”, ${when}`}
        className="kc-moment-thumb"
        style={{
          position: 'relative', flexShrink: 0, width: look.size, height: look.size, padding: 0, border: 'none',
          borderRadius: look.radius, overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center', background: first.kind === 'video' ? '#0f172a' : '#f1f5f9', cursor: 'pointer',
        }}>
        {first.kind === 'video' ? <FontAwesomeIcon icon={faPlay} aria-hidden style={{ fontSize: 14, color: '#fff' }} />
          : first.kind === 'pdf' ? <FontAwesomeIcon icon={faFilePdf} aria-hidden style={{ fontSize: 16, color: '#475569' }} />
          : <PhotoCover file={first} cacheKey={cacheKey} load={load} />}
        {more > 0 && (
          <span aria-hidden style={{
            position: 'absolute', right: 3, bottom: 3, minWidth: 18, height: 18, padding: '0 5px', boxSizing: 'border-box',
            borderRadius: 999, background: 'rgba(15,23,42,.75)', color: '#fff', fontSize: 11, fontWeight: 700, lineHeight: '18px',
          }}>+{more}</span>
        )}
      </button>
      {open !== null && (
        <PrivateFileViewer files={files} index={open} cacheKey={cacheKey} load={load} allowDownload={false}
          caption={{ title: moment.rule, sub: [when, momentWho(moment, isOwner)].filter(Boolean).join(' · ') }} onClose={() => setOpen(null)} {...remove} />
      )}
    </>
  );
}

/** The photo, loaded only once the thumbnail is (nearly) on screen; plain grey while loading, an icon if it failed. */
function PhotoCover(props: { file: Exclude<SentFile, { gone: true }>; cacheKey: readonly unknown[]; load: (fileId: string) => Promise<Blob> }) {
  const spot = useRef<HTMLSpanElement>(null);
  const [seen, setSeen] = useState(typeof IntersectionObserver === 'undefined');
  useEffect(() => {
    const el = spot.current;
    if (seen || !el) return;
    const io = new IntersectionObserver(entries => { if (entries.some(e => e.isIntersecting)) setSeen(true); }, { rootMargin: LOAD_AHEAD });
    io.observe(el);
    return () => io.disconnect();
  }, [seen]);
  return <span ref={spot} style={{ position: 'absolute', inset: 0 }}>{seen && <LoadedPhoto {...props} />}</span>;
}

function LoadedPhoto(props: { file: Exclude<SentFile, { gone: true }>; cacheKey: readonly unknown[]; load: (fileId: string) => Promise<Blob> }) {
  const { url, failed } = usePrivateFileUrl(props);
  if (failed) {
    return (
      <span style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <FontAwesomeIcon icon={faCircleExclamation} aria-hidden style={{ fontSize: 14, color: '#64748b' }} />
      </span>
    );
  }
  return url ? <img src={url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} /> : null;
}
