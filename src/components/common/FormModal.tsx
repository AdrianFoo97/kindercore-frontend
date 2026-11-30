import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useIsMobile } from '../../hooks/useIsMobile.js';

// A small form pop-up, laid out per the design guide:
//  - Phone (iOS): a bottom sheet — grabber, Cancel top-leading, the main
//    action top-trailing, swipe down on the grabber to dismiss, safe-area aware.
//  - Desktop (macOS): a centred dialog — Cancel leading, main action trailing
//    in the footer; Return = main action, Escape = Cancel.
// Clicking / tapping the dimmed background does nothing — a stray click must
// never close a half-filled form. Closing is always deliberate (Cancel,
// Escape, swipe down on the grabber), so it closes straight away — no
// "Discard changes?" pop-up on top of the pop-up.

export interface FormModalPrimary {
  label: string;
  onClick: () => void;
  busy?: boolean;
  /** Off until the form is valid (app rule: never press-then-error). */
  disabled?: boolean;
  /** When disabled: what's still missing, shown as the button's tooltip. */
  hint?: string;
  /** Button colour — defaults to the admin indigo. */
  tone?: string;
}

interface Props {
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
  /** The main action. Omit for a read-only sheet (then only "Close"). */
  primary?: FormModalPrimary;
  /** Defaults to "Cancel" (or "Close" when there's no main action). */
  cancelLabel?: string;
  /**
   * A step back in a multi-step pop-up (e.g. "Back"). Desktop: beside the main
   * action. Phone: takes the top-leading spot (swipe down still dismisses).
   */
  secondary?: { label: string; onClick: () => void };
  /** A destructive action (e.g. "Delete") — desktop: red text at the far left of the footer; phone: at the end of the sheet. Confirm it with DeleteDialog. */
  destructive?: { label: string; onClick: () => void };
  /** Desktop: replaces the visible title (e.g. a picker that IS the title). `title` still names the dialog for screen readers and the phone sheet. */
  header?: React.ReactNode;
  width?: number;
}

const SWIPE_CLOSE_PX = 90;
const INDIGO = '#5a67d8';
const DANGER = '#b91c1c';

export default function FormModal({ title, subtitle, onClose, children, primary, cancelLabel, secondary, destructive, header, width = 520 }: Props) {
  const { isMobile } = useIsMobile();
  const [dragY, setDragY] = useState(0);
  const dragStart = useRef<number | null>(null);
  const cancelText = cancelLabel ?? (primary ? 'Cancel' : 'Close');
  const canSubmit = !!primary && !primary.busy && !primary.disabled;

  const requestClose = onClose;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); requestClose(); }
      // Return = the main action, except inside a multi-line field, on a focused button,
      // or in a field that already used Return itself (e.g. "add the next point").
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (e.key === 'Enter' && !e.shiftKey && !e.defaultPrevented && tag !== 'TEXTAREA' && tag !== 'BUTTON' && canSubmit) { e.preventDefault(); primary!.onClick(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const primaryButton = primary && (
    <button type="button" onClick={primary.onClick} disabled={!canSubmit} title={primary.disabled ? primary.hint : undefined} style={isMobile
      ? { ...sheetTextBtn, fontWeight: 700, color: canSubmit ? (primary.tone ?? INDIGO) : '#94a3b8', cursor: canSubmit ? 'pointer' : 'default' }
      : modalBtn.primary(!canSubmit, primary.tone)}>
      {primary.label}
    </button>
  );

  if (isMobile) {
    // Swipe down on the grabber / header to dismiss.
    const onTouchStart = (e: React.TouchEvent) => { dragStart.current = e.touches[0].clientY; };
    const onTouchMove = (e: React.TouchEvent) => {
      if (dragStart.current == null) return;
      setDragY(Math.max(0, e.touches[0].clientY - dragStart.current));
    };
    const onTouchEnd = () => {
      if (dragY > SWIPE_CLOSE_PX) requestClose();
      setDragY(0);
      dragStart.current = null;
    };
    return createPortal(
      <>
        <div role="presentation" style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.4)', zIndex: 1000, animation: 'kcFade 180ms ease-out' }} />
        <div role="dialog" aria-modal="true" aria-label={title} style={{
          position: 'fixed', left: 0, right: 0, bottom: 0, zIndex: 1001, background: '#fff',
          borderRadius: '16px 16px 0 0', maxHeight: 'calc(100dvh - 40px)', display: 'flex', flexDirection: 'column',
          boxShadow: '0 -8px 30px rgba(15,23,42,0.18)', paddingBottom: 'env(safe-area-inset-bottom)',
          transform: `translateY(${dragY}px)`, transition: dragY ? 'none' : 'transform 200ms ease-out',
          animation: 'kcSheetUp 240ms cubic-bezier(0.2,0.8,0.2,1)',
        }}>
          <style>{'@keyframes kcSheetUp{from{transform:translateY(100%)}to{transform:none}}@keyframes kcFade{from{opacity:0}to{opacity:1}}'}</style>
          <div onTouchStart={onTouchStart} onTouchMove={onTouchMove} onTouchEnd={onTouchEnd} style={{ touchAction: 'none' }}>
            <div style={{ display: 'flex', justifyContent: 'center', padding: '8px 0 2px' }}>
              <span aria-hidden style={{ width: 36, height: 5, borderRadius: 999, background: '#cbd5e1' }} />
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr auto 1fr', alignItems: 'center', gap: 8, padding: '2px 8px 8px', borderBottom: '1px solid #f1f5f9' }}>
              <div>{secondary
                ? <button type="button" onClick={secondary.onClick} style={sheetTextBtn}>{secondary.label}</button>
                : <button type="button" onClick={requestClose} style={sheetTextBtn}>{cancelText}</button>}</div>
              <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: '#0f172a', textAlign: 'center', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '55vw' }}>{title}</h2>
              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>{primaryButton}</div>
            </div>
          </div>
          <div style={{ padding: '16px 16px 24px', overflowY: 'auto', WebkitOverflowScrolling: 'touch' }}>
            {subtitle && <div style={{ fontSize: 13, color: '#64748b', marginBottom: 16 }}>{subtitle}</div>}
            {children}
            {destructive && <button type="button" onClick={destructive.onClick} style={{ ...sheetTextBtn, display: 'block', margin: '24px auto 0', color: DANGER }}>{destructive.label}</button>}
          </div>
        </div>
      </>,
      document.body,
    );
  }

  return (
    <div role="presentation" style={{
      position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.45)', zIndex: 1000,
      display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16,
    }}>
      <div role="dialog" aria-modal="true" aria-label={title} style={{
        background: '#fff', borderRadius: 14, width: `min(${width}px, 100%)`, maxHeight: 'calc(100vh - 32px)',
        display: 'flex', flexDirection: 'column', boxShadow: '0 24px 60px rgba(15,23,42,0.25)', overflow: 'hidden',
      }}>
        <div style={{ padding: '16px 24px', borderBottom: '1px solid #f1f5f9' }}>
          {header ?? <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: '#0f172a' }}>{title}</h2>}
          {subtitle && <div style={{ fontSize: 12.5, color: '#64748b', marginTop: 4 }}>{subtitle}</div>}
        </div>
        <div style={{ padding: 24, overflowY: 'auto' }}>{children}</div>
        {/* macOS: Cancel leading, main action trailing (the Return-key default). */}
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, padding: '16px 24px', borderTop: '1px solid #e2e8f0', background: '#fafbfc' }}>
          {destructive && <button type="button" onClick={destructive.onClick} style={{ ...modalBtn.cancel, border: 'none', background: 'none', color: DANGER, padding: '8px 8px', marginRight: 'auto' }}>{destructive.label}</button>}
          <button type="button" onClick={requestClose} style={modalBtn.cancel}>{cancelText}</button>
          {secondary && <button type="button" onClick={secondary.onClick} style={{ ...modalBtn.cancel, ...(destructive ? {} : { marginLeft: 'auto' }) }}>{secondary.label}</button>}
          {primaryButton}
        </div>
      </div>
    </div>
  );
}

const sheetTextBtn: React.CSSProperties = {
  minHeight: 44, minWidth: 44, padding: '0 8px', border: 'none', background: 'none', color: INDIGO,
  fontSize: 16, fontWeight: 500, fontFamily: 'inherit', cursor: 'pointer', WebkitTapHighlightColor: 'transparent',
};

export const modalBtn = {
  cancel: {
    minHeight: 32, padding: '8px 16px', borderRadius: 8, border: '1px solid #e2e8f0', background: '#fff', color: '#334155',
    fontSize: 13, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit',
  } as React.CSSProperties,
  primary: (busy: boolean, color = INDIGO): React.CSSProperties => ({
    minHeight: 32, padding: '8px 20px', borderRadius: 8, border: 'none', background: color, color: '#fff',
    fontSize: 13, fontWeight: 700, fontFamily: 'inherit', cursor: busy ? 'default' : 'pointer', opacity: busy ? 0.6 : 1,
  }),
};
