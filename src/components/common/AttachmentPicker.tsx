import { useEffect, useId, useRef, useState, type Ref } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCamera, faFilePdf, faPaperclip, faPlay, faSpinner, faTrashCan, faXmark } from '@fortawesome/free-solid-svg-icons';
import { fileSizeLabel } from '../../pages/facilities/facilityDisplay.js';
import { useBlobUrl } from '../../hooks/useBlobUrl.js';
import { useDelayedFlag } from '../../hooks/useDelayedFlag.js';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import { PrivateFileViewer } from './PrivateFileViewer.js';
import type { PrivateFile } from './privateFiles.js';

// A form's "Photos" field: one tap opens the phone's own chooser (camera, library, files); each
// picked file shows as a tile — tap it to see it, ⊗ to take it off. Each file is checked here
// against the caller's rules, so nothing doomed gets uploaded: a pick keeps its good files and
// says why each bad one wasn't added. Used by Facilities → Report, the purchase request form,
// the staff notice form and the points request form (UI-CONVENTIONS §4). `layout="rows"` (Nominate's Evidence): one row
// per file in a card — thumbnail, name, bin — and a text button under them.

const TILE = 84;
const PDF_TYPE = 'application/pdf';
/** Refusals listed one per line, then "and 2 more weren't added." */
const MAX_PROBLEM_LINES = 3;
/** A quick `prepare` shows a plain tile; a slow one gets its spinner after this. */
const SPINNER_DELAY_MS = 250;

/** What this field takes — the caller's own limits and wording. */
export interface AttachmentRules {
  max: number;
  /** For the file input's `accept` — phones then offer the camera and the gallery. */
  accept: string;
  /** Why this file can't be added, given the ones already kept (count, one video, type, size), or null. */
  problemOf: (file: File, kept: readonly File[]) => string | null;
  /** Optional async step per kept file: shrink a photo, read a video's length. Return the file to keep, or a problem. */
  prepare?: (file: File) => Promise<{ file: File; seconds?: number } | { problem: string }>;
}

export interface AttachmentPickerTheme {
  accent: string;
  muted: string;
  border: string;
  inputBg?: string;
}

interface Props {
  files: File[];
  onChange: (files: File[]) => void;
  rules: AttachmentRules;
  theme: AttachmentPickerTheme;
  disabled?: boolean;
  /** The Add tile's name for screen readers — what this field takes (default from `rules.accept`). */
  addLabel?: string;
  /** The first photo's number in "Remove photo 1", when photos already saved come before these. */
  numberFrom?: number;
  /** The picked files still in `prepare` (not yet in `files`) — an empty list once all are ready. */
  onBusyChange?: (preparing: readonly File[]) => void;
  /** 'tiles' (default): 84 tiles and a dashed Add tile. 'rows': rows in a card, then "Add …" / "Add another" as text. */
  layout?: 'tiles' | 'rows';
}

interface Preparing { key: number; file: File }
type PrepareResult = Awaited<ReturnType<NonNullable<AttachmentRules['prepare']>>>;

export default function AttachmentPicker({
  files, onChange, rules, theme: t, disabled, addLabel, numberFrom = 1, onBusyChange, layout = 'tiles',
}: Props) {
  const input = useRef<HTMLInputElement>(null);
  const addRef = useRef<HTMLButtonElement>(null);
  const removeRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const [problems, setProblems] = useState<string[]>([]);
  const [preparing, setPreparing] = useState<Preparing[]>([]);
  /** Video lengths `prepare` worked out. */
  const [seconds, setSeconds] = useState<ReadonlyMap<File, number>>(() => new Map());
  const [viewing, setViewing] = useState<number | null>(null);
  const [focusAt, setFocusAt] = useState<number | null>(null);
  const viewerKey = useId();
  const takesDocuments = rules.accept.split(',').includes(PDF_TYPE);
  // A `prepare` ends after the render that started it: it adds to the files and calls the caller as they are by then.
  const latest = useRef({ files, onChange, onBusyChange });
  useEffect(() => { latest.current = { files, onChange, onBusyChange }; });
  const live = useRef(new Set<number>());
  const nextKey = useRef(0);
  const fileIds = useRef(new WeakMap<File, string>());
  const nextId = useRef(0);

  useEffect(() => () => live.current.clear(), []);
  useEffect(() => { latest.current.onBusyChange?.(preparing.map(p => p.file)); }, [preparing]);

  const tiles = [...files.map(file => ({ file, key: null as number | null })), ...preparing.map(p => ({ file: p.file, key: p.key as number | null }))];
  const names = tileNames(tiles.map(x => x.file), numberFrom);

  // After a ⊗: focus the next ⊗ (now in the same place), or Add.
  useEffect(() => {
    if (focusAt === null) return;
    const next = focusAt < tiles.length ? removeRefs.current[focusAt] : null;
    (next ?? addRef.current)?.focus();
    setFocusAt(null);
  }, [focusAt, tiles.length]);

  const add = (picked: FileList | null) => {
    const list = Array.from(picked ?? []);
    if (input.current) input.current.value = ''; // so picking the same file again still fires
    if (!list.length) return;
    const refused: string[] = [];
    const accepted: File[] = [];
    const taken = [...files, ...preparing.map(p => p.file)];
    for (const f of list) {
      const problem = rules.problemOf(f, [...taken, ...accepted]);
      if (problem) refused.push(problem); else accepted.push(f);
    }
    setProblems(refused);
    if (!accepted.length) return;
    const { prepare } = rules;
    if (!prepare) { onChange([...files, ...accepted]); return; }
    const jobs = accepted.map(file => ({ key: nextKey.current++, file }));
    jobs.forEach(j => live.current.add(j.key));
    setPreparing(p => [...p, ...jobs]);
    jobs.forEach(j => void runPrepare(j, prepare));
  };

  const runPrepare = async (job: Preparing, prepare: NonNullable<AttachmentRules['prepare']>) => {
    let result: PrepareResult;
    try {
      result = await prepare(job.file);
    } catch {
      result = { problem: `Couldn’t add “${job.file.name}”. Try again.` };
    }
    if (!live.current.delete(job.key)) return; // its ⊗ was pressed meanwhile
    setPreparing(p => p.filter(x => x.key !== job.key));
    if ('problem' in result) { setProblems(ps => [...ps, result.problem]); return; }
    const { file, seconds: length } = result;
    if (length != null) setSeconds(m => new Map(m).set(file, length));
    const next = [...latest.current.files, file];
    latest.current.files = next;
    latest.current.onChange(next);
  };

  const removeAt = (at: number) => {
    setProblems([]);
    setFocusAt(at);
    if (at < files.length) { onChange(files.filter((_, j) => j !== at)); return; }
    const key = preparing[at - files.length]?.key;
    if (key === undefined) return;
    live.current.delete(key);
    setPreparing(p => p.filter(x => x.key !== key));
  };

  // The viewer shows the kept files from the device's own copy.
  // A picked file has no id of its own; it gets one the first time it's shown and keeps it.
  const idOf = (f: File) => {
    let id = fileIds.current.get(f);
    if (!id) { id = `local-${nextId.current++}`; fileIds.current.set(f, id); }
    return id;
  };
  const viewable = files.filter(f => mediaKind(f.type) !== null);
  const shown: PrivateFile[] = viewable.map(f => ({ id: idOf(f), kind: mediaKind(f.type) ?? 'image', size: f.size, name: f.name }));
  const loadLocal = async (id: string) => {
    const f = viewable.find(v => idOf(v) === id);
    if (!f) throw new Error('This file was removed.');
    return f;
  };

  const distinct = [...new Set(problems)].slice(0, MAX_PROBLEM_LINES);
  const notListed = problems.filter(p => !distinct.includes(p)).length;
  const room = files.length + preparing.length < rules.max;

  const addText = addLabel ?? (takesDocuments ? 'Add photos, a video or a document' : 'Add photos or a video');
  const tileAt = (tile: (typeof tiles)[number], i: number) => {
    const at = viewable.indexOf(tile.file);
    return {
      key: tile.key === null ? `f-${idOf(tile.file)}` : `p-${tile.key}`, file: tile.file, name: names[i], preparing: tile.key !== null,
      seconds: seconds.get(tile.file), disabled, removeRef: (el: HTMLButtonElement | null) => { removeRefs.current[i] = el; },
      onRemove: () => removeAt(i), onOpen: tile.key === null && at >= 0 ? () => setViewing(at) : undefined,
    };
  };

  return (
    <div>
      {layout === 'rows' ? (
        <>
          {tiles.length > 0 && (
            <ul style={{ listStyle: 'none', margin: 0, padding: '0 12px', background: '#fff', border: '1px solid #eceef2', borderRadius: 16 }}>
              {tiles.map((tile, i) => { const { key, ...p } = tileAt(tile, i); return <PickedRow key={key} {...p} first={i === 0} />; })}
            </ul>
          )}
          {room && (
            <button ref={addRef} type="button" disabled={disabled} onClick={() => input.current?.click()} style={{
              display: 'inline-flex', alignItems: 'center', gap: 8, minHeight: 44, padding: '0 8px', margin: tiles.length ? '4px -8px 0' : '0 -8px',
              border: 'none', background: 'none', color: disabled ? t.muted : t.accent, fontSize: 15, fontWeight: 700, fontFamily: 'inherit',
              cursor: disabled ? 'default' : 'pointer',
            }}>
              <FontAwesomeIcon icon={takesDocuments ? faPaperclip : faCamera} /> {tiles.length ? 'Add another' : addText}
            </button>
          )}
        </>
      ) : (
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        {tiles.map((tile, i) => {
          const at = viewable.indexOf(tile.file);
          return (
            <PickedTile key={tile.key === null ? `f-${idOf(tile.file)}` : `p-${tile.key}`} file={tile.file} name={names[i]}
              preparing={tile.key !== null} seconds={seconds.get(tile.file)} disabled={disabled}
              removeRef={el => { removeRefs.current[i] = el; }} onRemove={() => removeAt(i)}
              onOpen={tile.key === null && at >= 0 ? () => setViewing(at) : undefined} />
          );
        })}
        {room && (
          <button ref={addRef} type="button" disabled={disabled} aria-label={addLabel ?? (takesDocuments ? 'Add photos, a video or a document' : 'Add photos or a video')} onClick={() => input.current?.click()} style={{
            width: TILE, height: TILE, borderRadius: 12, border: '1px dashed #cbd5e1', background: t.inputBg ?? '#fff',
            color: t.muted, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 4,
            fontSize: 12, fontWeight: 700, fontFamily: 'inherit', cursor: disabled ? 'default' : 'pointer', WebkitTapHighlightColor: 'transparent',
          }}>
            <FontAwesomeIcon icon={takesDocuments ? faPaperclip : faCamera} style={{ fontSize: 18, color: t.accent }} />
            Add
          </button>
        )}
      </div>
      )}
      <input ref={input} type="file" accept={rules.accept} multiple={rules.max > 1} hidden onChange={e => add(e.target.files)} />
      {distinct.length > 0 && (
        <div role="alert" style={{ marginTop: 8, display: 'flex', flexDirection: 'column', gap: 4, fontSize: 13, fontWeight: 600, color: '#b91c1c', lineHeight: 1.4 }}>
          {distinct.map(p => <div key={p}>{p}</div>)}
          {notListed > 0 && <div>and {notListed} more {notListed === 1 ? 'wasn’t' : 'weren’t'} added.</div>}
        </div>
      )}
      {viewing !== null && shown.length > 0 && (
        <PrivateFileViewer files={shown} index={viewing} cacheKey={['attachment-picker', viewerKey]} load={loadLocal}
          allowDownload={false} onClose={() => setViewing(null)} />
      )}
    </div>
  );
}

function PickedTile({ file, name, preparing, seconds, disabled, removeRef, onRemove, onOpen }: {
  file: File; name: string; preparing: boolean; seconds?: number; disabled?: boolean;
  removeRef: Ref<HTMLButtonElement>; onRemove: () => void; onOpen?: () => void;
}) {
  const url = useBlobUrl(preparing ? null : file);
  const showSpinner = useDelayedFlag(preparing, SPINNER_DELAY_MS);
  const [readLength, setReadLength] = useState<number | null>(null);
  const kind = mediaKind(file.type);
  const length = seconds ?? readLength;

  const media = kind === 'pdf' ? (
    // A document has no picture — its icon over its name. Grey: red means a problem.
    <span style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, padding: '14px 6px 0', color: '#334155', textAlign: 'center' }}>
      <FontAwesomeIcon icon={faFilePdf} style={{ fontSize: 22, color: '#475569' }} />
      <span style={{ fontSize: 11, fontWeight: 600, lineHeight: 1.2, maxWidth: '100%', overflow: 'hidden', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', wordBreak: 'break-word' }}>{file.name}</span>
    </span>
  ) : kind === 'video'
    ? url && <video src={url} muted playsInline preload="metadata" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
        onLoadedMetadata={e => { const d = e.currentTarget.duration; if (Number.isFinite(d)) setReadLength(d); }} />
    : url && <img src={url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />;

  return (
    <div title={`${file.name} · ${fileSizeLabel(file.size)}`} style={{
      // No overflow: hidden here — it would clip the ⊗'s focus ring; the media is clipped by its own box.
      position: 'relative', width: TILE, height: TILE, borderRadius: 12, flexShrink: 0,
      background: preparing || kind === 'pdf' ? '#f1f5f9' : '#0f172a',
    }}>
      {preparing ? (
        showSpinner && <span style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <FontAwesomeIcon icon={faSpinner} spin style={{ fontSize: 16, color: '#64748b' }} />
        </span>
      ) : onOpen ? (
        <button type="button" aria-label={kind === 'pdf' ? `Open “${file.name}”` : `Open ${name}`} onClick={onOpen} style={{
          position: 'absolute', inset: 0, padding: 0, border: 'none', borderRadius: 12, overflow: 'hidden', background: 'transparent', cursor: 'pointer',
        }}>
          {media}
        </button>
      ) : <span style={{ position: 'absolute', inset: 0, borderRadius: 12, overflow: 'hidden' }}>{media}</span>}
      {!preparing && kind === 'video' && (
        <span aria-hidden style={{ position: 'absolute', left: 6, bottom: 6, display: 'inline-flex', alignItems: 'center', gap: 4, padding: '2px 6px', borderRadius: 6, background: 'rgba(15,23,42,0.7)', color: '#fff', fontSize: 11, fontWeight: 700, pointerEvents: 'none', fontVariantNumeric: 'tabular-nums' }}>
          <FontAwesomeIcon icon={faPlay} style={{ fontSize: 8 }} /> {length != null ? clockLength(length) : fileSizeLabel(file.size)}
        </span>
      )}
      {!disabled && <RemoveTileButton buttonRef={removeRef} label={`Remove ${name}`} onClick={onRemove} />}
    </div>
  );
}

/** "Art setup at the very long name.jpg" → "Art setup at th….jpg": the middle goes, the ending stays. */
function middleEllipsis(name: string, max = 32): string {
  if (name.length <= max) return name;
  const dot = name.lastIndexOf('.');
  const ext = dot > 0 && name.length - dot <= 6 ? name.slice(dot) : '';
  const keep = max - ext.length - 1;
  const head = Math.ceil(keep * 0.7);
  const stem = name.slice(0, name.length - ext.length);
  return `${stem.slice(0, head)}…${stem.slice(stem.length - (keep - head))}${ext}`;
}

/** `layout="rows"`: a 56 thumbnail (tap to see it), the file's name, a bin. Getting ready: a spinner after 250 ms. */
function PickedRow({ file, name, preparing, seconds, disabled, removeRef, onRemove, onOpen, first }: {
  file: File; name: string; preparing: boolean; seconds?: number; disabled?: boolean;
  removeRef: Ref<HTMLButtonElement>; onRemove: () => void; onOpen?: () => void; first: boolean;
}) {
  const url = useBlobUrl(preparing ? null : file);
  const showSpinner = useDelayedFlag(preparing, SPINNER_DELAY_MS);
  const [readLength, setReadLength] = useState<number | null>(null);
  const kind = mediaKind(file.type);
  const length = seconds ?? readLength;
  const thumb = preparing ? (showSpinner && <FontAwesomeIcon icon={faSpinner} spin style={{ fontSize: 16, color: '#64748b' }} />)
    : kind === 'pdf' ? <FontAwesomeIcon icon={faFilePdf} style={{ fontSize: 22, color: '#475569' }} />
    : kind === 'video' ? url && <video src={url} muted playsInline preload="metadata" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
        onLoadedMetadata={e => { const d = e.currentTarget.duration; if (Number.isFinite(d)) setReadLength(d); }} />
    : url && <img src={url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />;
  const box = { position: 'relative' as const, width: 56, height: 56, borderRadius: 10, overflow: 'hidden', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center',
    background: preparing || kind === 'pdf' ? '#f1f5f9' : '#0f172a', padding: 0, border: 'none' };
  return (
    <li title={`${file.name} · ${fileSizeLabel(file.size)}`} style={{ display: 'flex', alignItems: 'center', gap: 12, minHeight: 72, borderTop: first ? 'none' : '1px solid #eef0f3' }}>
      {onOpen ? (
        <button type="button" aria-label={kind === 'pdf' ? `Open “${file.name}”` : `Open ${name}`} onClick={onOpen} style={{ ...box, cursor: 'pointer' }}>{thumb}
          {kind === 'video' && <VideoChip text={length != null ? clockLength(length) : fileSizeLabel(file.size)} />}
        </button>
      ) : <span style={box}>{thumb}</span>}
      <span style={{ flex: 1, minWidth: 0, fontSize: 15, fontWeight: 600, color: '#0f172a', whiteSpace: 'nowrap', overflow: 'hidden' }}>{middleEllipsis(file.name)}</span>
      {!disabled && (
        <button ref={removeRef} type="button" aria-label={`Remove ${name}`} onClick={onRemove} style={{
          width: 44, height: 44, marginRight: -6, border: 'none', background: 'none', color: '#64748b', fontSize: 17, cursor: 'pointer',
          display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
        }}>
          <FontAwesomeIcon icon={faTrashCan} />
        </button>
      )}
    </li>
  );
}

function VideoChip({ text }: { text: string }) {
  return (
    <span aria-hidden style={{ position: 'absolute', left: 4, bottom: 4, display: 'inline-flex', alignItems: 'center', gap: 3, padding: '1px 5px', borderRadius: 6, background: 'rgba(15,23,42,0.7)', color: '#fff', fontSize: 10, fontWeight: 700, pointerEvents: 'none', fontVariantNumeric: 'tabular-nums' }}>
      <FontAwesomeIcon icon={faPlay} style={{ fontSize: 7 }} /> {text}
    </span>
  );
}

/**
 * A tile's ⊗: a 24 px circle centred in its own 44 × 44 box (28 on a desktop) inside the tile's top-right corner, so it
 * never takes the next tile's taps. Also the purchase form's saved photos.
 */
export function RemoveTileButton({ label, onClick, buttonRef }: { label: string; onClick: () => void; buttonRef?: Ref<HTMLButtonElement> }) {
  const { isMobile } = useIsMobile();
  const box = isMobile ? 44 : 28;
  return (
    <button ref={buttonRef} type="button" aria-label={label} onClick={onClick} style={{
      position: 'absolute', top: 0, right: 0, width: box, height: box, padding: 0, border: 'none', background: 'transparent',
      display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer',
    }}>
      <span aria-hidden style={{
        width: 24, height: 24, borderRadius: '50%', background: 'rgba(15,23,42,0.7)', color: '#fff', fontSize: 11,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
      }}>
        <FontAwesomeIcon icon={faXmark} />
      </span>
    </button>
  );
}

function mediaKind(mime: string): 'image' | 'video' | 'pdf' | null {
  if (mime.startsWith('image/')) return 'image';
  if (mime.startsWith('video/')) return 'video';
  return mime === PDF_TYPE ? 'pdf' : null;
}

/** Each tile's name in "Remove photo 1" / "Remove the video" / "Remove document 1" — numbered within its kind, never the phone's file name. */
function tileNames(files: readonly File[], numberFrom: number): string[] {
  const videos = files.filter(f => mediaKind(f.type) === 'video').length;
  const counts = { image: 0, video: 0, pdf: 0, other: 0 };
  return files.map(f => {
    const kind = mediaKind(f.type) ?? 'other';
    counts[kind] += 1;
    if (kind === 'video') return videos === 1 ? 'the video' : `video ${counts.video}`;
    if (kind === 'pdf') return `document ${counts.pdf}`;
    if (kind === 'other') return `file ${counts.other}`;
    return `photo ${numberFrom + counts.image - 1}`;
  });
}

/** 24 → "0:24", 75 → "1:15". */
function clockLength(seconds: number): string {
  const whole = Math.max(0, Math.round(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}
