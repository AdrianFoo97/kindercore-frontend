import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCircleExclamation } from '@fortawesome/free-solid-svg-icons';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import { C } from './plannerStyle.js';

// One quiet amber flag (FB-126 lunch; UI-CONVENTIONS §5 "Flags as built — rulings"), shared by the teacher chip and the
// By teacher lane. Desktop: the icon with its reason as tooltip and aria-label (the chip's own breakdown lists the
// lines too). Phone: the icon is its own button — the full height of the row it sits in, never nested in the row's
// select button, no negative margins — and a tap opens a small card with the lines; any tap or scroll closes it.
// Never hover-only.

export const QUIET_FLAG = '#b45309';

export default function QuietFlag({ lines, tooltip = true }: {
  lines: string[];
  /** Desktop: give the icon its own tooltip. Off where a breakdown on hover already lists the lines (the chip). */
  tooltip?: boolean;
}) {
  const { isMobile } = useIsMobile();
  const [at, setAt] = useState<{ x: number; y: number } | null>(null);
  // Room the card needs: a line or two of 13 px per reason, plus padding.
  const CARD_ROOM = 24 + lines.length * 40;
  useEffect(() => {
    if (!at) return;
    const close = () => setAt(null);
    // Next tick, so the tap that opened it doesn't close it.
    const id = setTimeout(() => { document.addEventListener('pointerdown', close); window.addEventListener('scroll', close, true); }, 0);
    return () => { clearTimeout(id); document.removeEventListener('pointerdown', close); window.removeEventListener('scroll', close, true); };
  }, [at]);
  const text = lines.join(' ');
  if (!lines.length) return null;
  if (!isMobile) {
    return (
      <span role="img" aria-label={text} title={tooltip ? text : undefined} style={{ display: 'inline-flex', alignItems: 'center', flexShrink: 0, color: QUIET_FLAG }}>
        <FontAwesomeIcon icon={faCircleExclamation} aria-hidden style={{ fontSize: 11 }} />
      </span>
    );
  }
  return (
    <>
      <button type="button" aria-label={text} aria-expanded={!!at} draggable={false}
        onPointerDown={e => e.stopPropagation()}
        onClick={e => {
          e.stopPropagation();
          const b = e.currentTarget.getBoundingClientRect();
          // Below the icon, or above it when there isn't room for the card below.
          setAt(cur => (cur ? null : { x: b.left, y: b.bottom + 4 + CARD_ROOM > window.innerHeight ? Math.max(8, b.top - 4 - CARD_ROOM) : b.bottom + 4 }));
        }}
        style={{
          alignSelf: 'stretch', minWidth: 44, minHeight: 32, flexShrink: 0, border: 'none', background: 'none', padding: 0,
          color: QUIET_FLAG, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer',
          WebkitTapHighlightColor: 'transparent',
        }}>
        <FontAwesomeIcon icon={faCircleExclamation} aria-hidden style={{ fontSize: 11 }} />
      </button>
      {/* In a portal: the lane's sticky name cells make their own stacking layers, which would cover the card. */}
      {at && createPortal(
        <span role="tooltip" style={{
          position: 'fixed', left: Math.max(8, Math.min(at.x, window.innerWidth - 268)), top: at.y, zIndex: 60, width: 260,
          display: 'flex', flexDirection: 'column', gap: 4, padding: '8px 12px', background: '#fff', border: `1px solid ${C.border}`,
          borderRadius: 8, boxShadow: '0 4px 14px rgba(15,23,42,0.12)', fontSize: 12, fontWeight: 400, color: C.text,
          whiteSpace: 'normal', lineHeight: 1.4, textAlign: 'left',
        }}>
          {lines.map(line => <span key={line}>{line}</span>)}
        </span>,
        document.body,
      )}
    </>
  );
}
