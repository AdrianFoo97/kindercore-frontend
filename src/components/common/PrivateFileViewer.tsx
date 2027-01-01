import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode, type Ref } from 'react';
import { createPortal } from 'react-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import type { IconDefinition } from '@fortawesome/fontawesome-svg-core';
import {
  faChevronLeft, faChevronRight, faCircleExclamation, faFilePdf, faImage, faSpinner, faTrashCan, faVideo, faXmark,
} from '@fortawesome/free-solid-svg-icons';
import ConfirmDialog from './ConfirmDialog.js';
import { useToast } from './Toast.js';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import { useDelayedFlag } from '../../hooks/useDelayedFlag.js';
import { fileSizeLabel } from '../../pages/facilities/facilityDisplay.js';
import { POPUP_BLOCKED_TEXT, isGone, kindNoun, openPrivatePdf, usePrivateFileUrl, type PrivateFile, type ShownFile } from './privateFiles.js';

// Opening a record's private photos / videos / documents: full screen on a phone, a lightbox on a desktop. A PDF
// shows in the browser's own reader inline on a desktop; a phone can't draw one inline reliably (Android Chrome shows
// nothing, iOS only page 1), so there it's a card whose button opens the reader in a new tab.
// ‹ › (and a swipe, and ← →) move between the files; a gone one keeps its place. With
// `onRemove` the viewer offers the take-down — only here, so HR always looks before removing
// (UI-CONVENTIONS §5 "Taking a file down"); its ConfirmDialog sits inside the viewer, above it.

/** Above FormModal (1000 / 1001), so a file opened from a pop-up covers it. */
const VIEWER_Z = 1100;
/** How far a finger must travel sideways for a swipe to move to the next file. */
const SWIPE_MIN_PX = 50;
/** Room left round a photo on a desktop for the arrows and the caption. */
const DESKTOP_MEDIA_INSET_PX = 176;
/** A fast load shows nothing; a slow one shows "Loading photo…" after this. */
const LOADING_DELAY_MS = 250;
const OFF_OPACITY = 0.35;
const GLASS = 'rgba(255,255,255,0.15)';

export interface FileCaption { title: string; sub?: string }

export interface PrivateFileViewerProps {
  files: ShownFile[];
  /** The file to open first. */
  index: number;
  cacheKey: readonly unknown[];
  load: (fileId: string) => Promise<Blob>;
  caption?: FileCaption;
  /** Off for points files (ADR 0054 D): no Download, no browser "save" menu on the media. Default true. */
  allowDownload?: boolean;
  /** Shows the take-down. Resolve when removed (or already gone); throw when refused or unanswered. */
  onRemove?: (fileId: string) => Promise<void>;
  /** The take-down dialog's last sentence, e.g. "The request stays." */
  removeNote?: string;
  onClose: () => void;
}

export function PrivateFileViewer({
  files, index: startIndex, cacheKey, load, caption, allowDownload = true, onRemove, removeNote, onClose,
}: PrivateFileViewerProps) {
  const { isMobile } = useIsMobile();
  const { showToast } = useToast();
  const [index, setIndex] = useState(startIndex);
  /** Taken down here — shown as gone at once, before the caller's refresh lands. */
  const [removed, setRemoved] = useState<ReadonlySet<string>>(() => new Set());
  const [confirm, setConfirm] = useState<{ busy: boolean; failed: boolean } | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const removeRef = useRef<HTMLButtonElement>(null);
  /** Set when the take-down dialog is cancelled: focus goes back to the button that opened it. */
  const backToRemove = useRef(false);
  const touchStart = useRef<{ x: number; y: number } | null>(null);

  const total = files.length;
  const at = Math.max(0, Math.min(index, total - 1));
  const raw = files[at] as ShownFile | undefined;
  const current: ShownFile | undefined = raw && removed.has(raw.id) ? { id: raw.id, kind: raw.kind, gone: true } : raw;
  const noun = kindNoun(current?.kind ?? 'image');
  const many = total > 1;
  const counter = many ? `${at + 1} of ${total}` : null;
  const label = `${noun[0].toUpperCase()}${noun.slice(1)}${counter ? ` ${counter}` : ''}`;

  const move = useCallback((step: -1 | 1) => setIndex(i => Math.max(0, Math.min(total - 1, i + step))), [total]);

  // Every file dropped by a refresh: nothing left to show.
  useEffect(() => { if (total === 0) onClose(); }, [total, onClose]);

  // Focus × on open; hand it back (the thumbnail) on close.
  useEffect(() => {
    const before = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    closeRef.current?.focus();
    return () => { before?.focus(); };
  }, []);

  // The page behind doesn't scroll while the viewer is open.
  useEffect(() => {
    const before = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = before; };
  }, []);

  const cancelConfirm = useCallback(() => {
    backToRemove.current = true;
    setConfirm(null);
  }, []);
  useEffect(() => {
    if (confirm || !backToRemove.current) return;
    backToRemove.current = false;
    removeRef.current?.focus();
  }, [confirm]);

  // Every key is caught on the way down (capture) and goes no further: a FormModal under the viewer never sees Escape
  // (it would close) or Return (its main action). The browser's own key actions still happen — Return presses a focused
  // button, arrows seek a focused video — so the viewer's controls, and its dialog's, work as usual.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      e.stopPropagation();
      const target = e.target instanceof HTMLElement ? e.target : null;
      if (e.key === 'Escape') {
        e.preventDefault();
        if (!confirm) onClose();
        else if (!confirm.busy) cancelConfirm();
        return;
      }
      if (e.key === 'Enter') {
        // Only a press on one of the viewer's own controls does anything; a held Return never repeats a press.
        const ownControl = !!target && !!rootRef.current?.contains(target) && !!target.closest('button, a[href], video');
        if (!ownControl || e.repeat) e.preventDefault();
        return;
      }
      if (e.key === 'Tab') { trapFocus(e, confirm ? rootRef.current?.querySelector<HTMLElement>('[role="alertdialog"]') : rootRef.current); return; }
      if (confirm || target?.tagName === 'VIDEO') return; // a focused video's arrows seek
      if (e.key === 'ArrowLeft') { e.preventDefault(); move(-1); }
      if (e.key === 'ArrowRight') { e.preventDefault(); move(1); }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [confirm, move, onClose, cancelConfirm]);

  const remove = async () => {
    if (!current || isGone(current) || !onRemove) return;
    setConfirm({ busy: true, failed: false });
    try {
      await onRemove(current.id);
    } catch {
      setConfirm({ busy: false, failed: true });
      return;
    }
    setRemoved(s => new Set(s).add(current.id));
    setConfirm(null);
    showToast(`${noun[0].toUpperCase()}${noun.slice(1)} removed`);
    closeRef.current?.focus();
  };

  const onTouchStart = (e: React.TouchEvent) => { touchStart.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }; };
  const onTouchEnd = (e: React.TouchEvent) => {
    const start = touchStart.current;
    touchStart.current = null;
    if (!start || !many) return;
    const dx = e.changedTouches[0].clientX - start.x;
    const dy = e.changedTouches[0].clientY - start.y;
    if (Math.abs(dx) >= SWIPE_MIN_PX && Math.abs(dx) > Math.abs(dy)) move(dx < 0 ? 1 : -1);
  };

  const gone = !current || isGone(current);
  const media = !current ? null : isGone(current)
    ? <GoneState kind={current.kind} />
    : current.kind === 'pdf' && isMobile ? <PdfCard key={current.id} file={current} load={load} />
    : <FileMedia key={current.id} file={current} cacheKey={cacheKey} load={load} allowDownload={allowDownload} isMobile={isMobile} alt={label} />;
  const arrows = many && {
    prev: <ArrowButton dir={-1} off={at === 0} onClick={() => move(-1)} />,
    next: <ArrowButton dir={1} off={at === total - 1} onClick={() => move(1)} />,
  };
  const dialog = confirm && (
    <ConfirmDialog
      title={`Remove this ${noun}?`}
      message={<>
        It’s deleted for everyone and can’t be undone.{removeNote ? ` ${removeNote}` : ''}
        {confirm.failed && <span role="alert" style={{ display: 'block', marginTop: 8, color: '#b91c1c', fontWeight: 600 }}>Couldn’t remove the {noun}. Try again.</span>}
      </>}
      confirmLabel="Remove" destructive loading={confirm.busy} loadingLabel="Removing…"
      onConfirm={() => void remove()} onCancel={cancelConfirm}
    />
  );
  const askRemove = () => { if (!gone) setConfirm({ busy: false, failed: false }); };

  const view = isMobile ? (
    <div ref={rootRef} role="dialog" aria-modal="true" aria-label={caption?.title ?? label} style={{
      position: 'fixed', inset: 0, zIndex: VIEWER_Z, background: '#000', color: '#fff', display: 'flex', flexDirection: 'column',
    }}>
      <div style={{ paddingTop: 'env(safe-area-inset-top)', flexShrink: 0 }}>
        <div style={{ height: 44, display: 'grid', gridTemplateColumns: '44px minmax(0, 1fr) 44px', alignItems: 'center', padding: '0 8px' }}>
          <IconButton buttonRef={closeRef} icon={faXmark} label="Close" onClick={onClose} />
          <span style={{ textAlign: 'center', fontSize: 15, fontWeight: 600 }}>{counter}</span>
          {onRemove ? <IconButton buttonRef={removeRef} icon={faTrashCan} label={`Remove this ${noun}`} off={gone} onClick={askRemove} /> : <span />}
        </div>
      </div>
      <div onTouchStart={onTouchStart} onTouchEnd={onTouchEnd} style={{
        flex: 1, minHeight: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden',
      }}>
        {media}
      </div>
      {(caption || arrows) && (
        <div style={{
          display: 'grid', gridTemplateColumns: arrows ? '44px minmax(0, 1fr) 44px' : 'minmax(0, 1fr)', alignItems: 'center', gap: 8,
          padding: '8px 8px calc(env(safe-area-inset-bottom) + 16px)', flexShrink: 0,
        }}>
          {arrows && arrows.prev}
          <CaptionText caption={caption} centred titleSize={15} />
          {arrows && arrows.next}
        </div>
      )}
      {dialog}
    </div>
  ) : (
    <div ref={rootRef} role="dialog" aria-modal="true" aria-label={caption?.title ?? label}
      onClick={e => { if (e.target === e.currentTarget) onClose(); }} style={{
        position: 'fixed', inset: 0, zIndex: VIEWER_Z, background: 'rgba(2,6,23,0.9)', color: '#fff',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
      }}>
      {(caption || counter) && (
        <div style={{ position: 'absolute', top: 16, left: 24, maxWidth: 'calc(100vw - 320px)' }}>
          <CaptionText caption={caption} counter={counter} titleSize={14} />
        </div>
      )}
      <div style={{ position: 'absolute', top: 16, right: 24, display: 'flex', alignItems: 'center', gap: 8 }}>
        {onRemove && (
          <button ref={removeRef} type="button" disabled={gone} onClick={askRemove} style={{
            height: 36, padding: '0 16px', display: 'inline-flex', alignItems: 'center', gap: 8, border: 'none', borderRadius: 999,
            background: GLASS, color: '#fff', fontSize: 13, fontWeight: 600, fontFamily: 'inherit',
            opacity: gone ? OFF_OPACITY : 1, cursor: gone ? 'default' : 'pointer',
          }}>
            <FontAwesomeIcon icon={faTrashCan} style={{ fontSize: 12 }} /> Remove…
          </button>
        )}
        <IconButton buttonRef={closeRef} icon={faXmark} label="Close" onClick={onClose} glass />
      </div>
      {arrows && <div style={{ position: 'absolute', left: 24, top: '50%', transform: 'translateY(-50%)' }}>{arrows.prev}</div>}
      {media}
      {arrows && <div style={{ position: 'absolute', right: 24, top: '50%', transform: 'translateY(-50%)' }}>{arrows.next}</div>}
      {dialog}
    </div>
  );
  return createPortal(view, document.body);
}

/** One file, loaded when shown: loading → failed (Retry) → the photo or video (or "can't play here"). */
function FileMedia({ file, cacheKey, load, allowDownload, isMobile, alt }: {
  file: PrivateFile; cacheKey: readonly unknown[]; load: (fileId: string) => Promise<Blob>;
  allowDownload: boolean; isMobile: boolean; alt: string;
}) {
  const { url, failed, isFetching, code, retry } = usePrivateFileUrl({ file, cacheKey, load });
  const [cantPlay, setCantPlay] = useState(false);
  const showLoading = useDelayedFlag(!url && !failed, LOADING_DELAY_MS);
  const noun = kindNoun(file.kind);

  // The server no longer has it: the same as a file that has ended — Retry wouldn't help.
  if (failed && code === 'FILE_MISSING') return <GoneState kind={file.kind} />;
  if (failed) {
    return (
      <MiddleState icon={faCircleExclamation} text={`Couldn’t load this ${noun}.`}>
        <button type="button" onClick={retry} disabled={isFetching} style={{ ...OUTLINE_BUTTON, cursor: isFetching ? 'default' : 'pointer' }}>
          {isFetching ? 'Retrying…' : 'Retry'}
        </button>
      </MiddleState>
    );
  }
  if (!url) {
    if (!showLoading) return null;
    return <MiddleState icon={faSpinner} spin text={file.kind === 'image' ? 'Loading photo…' : `Loading ${noun}${file.size === undefined ? '' : ` (${fileSizeLabel(file.size)})`}…`} />;
  }

  const fit: CSSProperties = isMobile
    ? { maxWidth: '100%', maxHeight: '100%', display: 'block' }
    : { maxWidth: `calc(100vw - ${DESKTOP_MEDIA_INSET_PX}px)`, maxHeight: `calc(100vh - ${DESKTOP_MEDIA_INSET_PX}px)`, borderRadius: 8, display: 'block' };
  // Without Download, the browser's own "Save…" menu goes too. A determined person can still screenshot (ADR 0054 D).
  const noSave = allowDownload ? undefined : (e: React.MouseEvent) => e.preventDefault();

  if (file.kind === 'pdf') {
    // The browser's reader keeps its own save button — accepted (BR-PTS-229 promises nothing about downloading).
    return (
      <iframe src={url} title={alt} style={{
        width: `calc(100vw - ${DESKTOP_MEDIA_INSET_PX}px)`, height: `calc(100vh - ${DESKTOP_MEDIA_INSET_PX}px)`,
        border: 'none', borderRadius: 8, background: '#fff', display: 'block',
      }} />
    );
  }
  if (file.kind === 'video') {
    if (cantPlay) {
      return (
        <MiddleState icon={faVideo} text="This video can’t play in this browser. Try it on your phone.">
          {allowDownload && <a href={url} download={file.name} style={{ ...OUTLINE_BUTTON, display: 'inline-flex', alignItems: 'center', textDecoration: 'none' }}>Download</a>}
        </MiddleState>
      );
    }
    return (
      <video src={url} controls autoPlay playsInline aria-label={alt} onError={() => setCantPlay(true)} onContextMenu={noSave}
        controlsList={allowDownload ? undefined : 'nodownload'} disablePictureInPicture={!allowDownload} style={fit} />
    );
  }
  return <img src={url} alt={alt} draggable={allowDownload} onContextMenu={noSave} style={{ ...fit, objectFit: 'contain' }} />;
}

/** A document on a phone: its name and size, and a button that loads it and opens the browser's reader (a new tab). */
function PdfCard({ file, load }: { file: PrivateFile; load: (fileId: string) => Promise<Blob> }) {
  const [opening, setOpening] = useState(false);
  const [failed, setFailed] = useState(false);
  const { showToast } = useToast();
  const open = async () => {
    setFailed(false);
    setOpening(true);
    const result = await openPrivatePdf(() => load(file.id));
    setOpening(false);
    if (result.outcome === 'opened') return;
    if (result.outcome === 'blocked') showToast(POPUP_BLOCKED_TEXT, 'error');
    else setFailed(true);
  };
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', maxWidth: 320, padding: '0 24px', textAlign: 'center' }}>
      <FontAwesomeIcon icon={faFilePdf} style={{ fontSize: 40, color: '#e2e8f0' }} />
      <div style={{ marginTop: 16, fontSize: 15, fontWeight: 600, color: '#fff', lineHeight: 1.35, overflowWrap: 'anywhere' }}>{file.name}</div>
      <div style={{ marginTop: 4, fontSize: 13, color: '#cbd5e1' }}>{file.size === undefined ? 'PDF' : `PDF · ${fileSizeLabel(file.size)}`}</div>
      <button type="button" onClick={() => void open()} disabled={opening} style={{
        ...OUTLINE_BUTTON, height: 44, marginTop: 16, cursor: opening ? 'default' : 'pointer',
      }}>
        {opening ? 'Opening…' : 'Open document'}
      </button>
      {failed && <div role="alert" style={{ marginTop: 8, fontSize: 14, color: '#e2e8f0' }}>Couldn’t load this document.</div>}
    </div>
  );
}

const GONE_ICONS: Record<ShownFile['kind'], IconDefinition> = { image: faImage, video: faVideo, pdf: faFilePdf };

function GoneState({ kind }: { kind: ShownFile['kind'] }) {
  return (
    <MiddleState icon={GONE_ICONS[kind]} iconStyle={{ fontSize: 32, color: '#94a3b8' }} textSize={15}
      text={`This ${kindNoun(kind)} is no longer available.`} />
  );
}

const OUTLINE_BUTTON: CSSProperties = {
  height: 36, padding: '0 16px', marginTop: 8, border: '1px solid #fff', borderRadius: 8, background: 'transparent',
  color: '#fff', fontSize: 14, fontWeight: 600, fontFamily: 'inherit',
};

function MiddleState({ icon, spin, text, textSize = 14, iconStyle, children }: {
  icon: IconDefinition; spin?: boolean; text: string; textSize?: number; iconStyle?: CSSProperties; children?: ReactNode;
}) {
  return (
    <div role="status" style={{
      display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, maxWidth: 360, padding: '0 24px',
      color: '#e2e8f0', fontSize: textSize, lineHeight: 1.4, textAlign: 'center',
    }}>
      <FontAwesomeIcon icon={icon} spin={spin} style={{ fontSize: 20, ...iconStyle }} />
      <span>{text}</span>
      {children}
    </div>
  );
}

function CaptionText({ caption, counter, titleSize, centred }: { caption?: FileCaption; counter?: string | null; titleSize: number; centred?: boolean }) {
  const sub = [caption?.sub, counter].filter(Boolean).join(' · ');
  return (
    <div style={{ minWidth: 0, textAlign: centred ? 'center' : 'left', lineHeight: 1.35 }}>
      {caption && <div style={{ fontSize: titleSize, fontWeight: 600, color: '#fff', overflowWrap: 'anywhere' }}>{caption.title}</div>}
      {sub && <div style={{ fontSize: 13, color: '#cbd5e1', marginTop: 2 }}>{sub}</div>}
    </div>
  );
}

function IconButton({ icon, label, onClick, off, glass, buttonRef }: {
  icon: IconDefinition; label: string; onClick: () => void; off?: boolean; glass?: boolean; buttonRef?: Ref<HTMLButtonElement>;
}) {
  return (
    <button ref={buttonRef} type="button" aria-label={label} title={label} disabled={off} onClick={onClick} style={{
      width: 44, height: 44, padding: 0, border: 'none', borderRadius: '50%', background: glass ? GLASS : 'transparent',
      color: '#fff', fontSize: 18, display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
      opacity: off ? OFF_OPACITY : 1, cursor: off ? 'default' : 'pointer',
    }}>
      <FontAwesomeIcon icon={icon} />
    </button>
  );
}

function ArrowButton({ dir, off, onClick }: { dir: -1 | 1; off: boolean; onClick: () => void }) {
  const label = dir < 0 ? 'Previous' : 'Next';
  return (
    <button type="button" aria-label={label} title={label} disabled={off} onClick={onClick} style={{
      width: 44, height: 44, padding: 0, border: 'none', borderRadius: '50%', background: GLASS, color: '#fff', fontSize: 16,
      display: 'inline-flex', alignItems: 'center', justifyContent: 'center', opacity: off ? OFF_OPACITY : 1, cursor: off ? 'default' : 'pointer',
    }}>
      <FontAwesomeIcon icon={dir < 0 ? faChevronLeft : faChevronRight} />
    </button>
  );
}

/** Tab and Shift+Tab go round the open layer only (the viewer, or its dialog). */
function trapFocus(e: KeyboardEvent, container: HTMLElement | null | undefined) {
  if (!container) return;
  const items = Array.from(container.querySelectorAll<HTMLElement>('button:not([disabled]), a[href], video[controls]'));
  if (!items.length) return;
  const first = items[0];
  const last = items[items.length - 1];
  const active = document.activeElement;
  const outside = !container.contains(active);
  if (e.shiftKey && (active === first || outside)) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && (active === last || outside)) { e.preventDefault(); first.focus(); }
}
