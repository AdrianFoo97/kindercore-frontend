import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCircleExclamation, faCircleInfo } from '@fortawesome/free-solid-svg-icons';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import { SR_ONLY } from '../../utils/srOnly.js';

// A small form pop-up, laid out per the design guide:
//  - Phone (iOS): a bottom sheet — grabber, Cancel top-leading, the main
//    action top-trailing, swipe down on the grabber to dismiss, safe-area aware.
//    Opt-in `phone="popup"`: a centred card instead (same header row, no grabber), for a short form over a
//    busy screen (the staff Timetable's task form, user 2026-12-28).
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
  /** The form (not used with `tabs` — each tab brings its own pane). */
  children?: React.ReactNode;
  /** The main action. Omit for a read-only sheet (then only "Close"). */
  primary?: FormModalPrimary;
  /** Defaults to "Cancel" (or "Close" when there's no main action). */
  cancelLabel?: string;
  /**
   * A step back in a multi-step pop-up (e.g. "Back"). Desktop: beside the main
   * action. Phone: takes the top-leading spot (swipe down still dismisses).
   */
  secondary?: { label: string; onClick: () => void; /** Shown but off (e.g. view only); the reason is the problemText. */ disabled?: boolean; /** For moving focus to it (e.g. when the main action turns off). */ id?: string };
  /** A destructive action (e.g. "Delete") — desktop: red text at the far left of the footer; phone: at the end of the sheet. Confirm it with DeleteDialog. */
  destructive?: { label: string; onClick: () => void; /** e.g. while "Checking…" where it's used. */ disabled?: boolean };
  /** Desktop: replaces the visible title (e.g. a picker that IS the title). `title` still names the dialog for screen readers and the phone sheet. Phone: a row under the title bar. */
  header?: React.ReactNode;
  width?: number;
  /**
   * A pop-up too long for one view: underline tabs under the title, outside the scroll — one Save for all of them.
   * A tab whose fields hold the problem gets a red mark. Each tab brings its pane (`content`); the panes are stacked in
   * one cell (only the chosen one shown), so the pop-up is as tall as its tallest pane and never changes height — it
   * stays centred without jumping. `children` is not used with tabs.
   */
  tabs?: { items: FormModalTab[]; value: string; onChange: (key: string) => void };
  /** Why the main action is off, in words (a phone has no tooltip): desktop just above the footer, phone under the tabs. Pass it only when the problem isn't already shown beside its field. */
  problemText?: React.ReactNode;
  /** 'info': the next step, not a mistake (e.g. a brand-new form's empty name) — grey with an info icon, not announced. */
  problemTone?: 'error' | 'info';
  /**
   * What the main action will do, beside it (e.g. "3 staff are told now.") — info, not a problem. Desktop: the footer's
   * leading slot, so the buttons never move. Phone: the strip under the header, while no problem takes it.
   */
  notice?: React.ReactNode;
  /**
   * A block-style notice of what Save will cause (the §6 amber box, e.g. "3 Music lessons fall outside 8 AM–10 AM."),
   * full width just above the footer — `notice` keeps the leading slot (e.g. "Saved"). Phone: under the header strip.
   */
  noticeAbove?: React.ReactNode;
  /**
   * A question asked in place of the buttons (e.g. "Unsaved changes to Aisyah. [Keep editing] [Discard] [Save]" — never a
   * second dialog). Desktop: replaces the footer's contents. Phone: the strip under the header, before any problem.
   */
  footer?: React.ReactNode;
  /** Phone only: 'sheet' (default) slides up from the bottom; 'popup' is a centred card with the same header row. Desktop is the same either way. */
  phone?: 'sheet' | 'popup';
  /** The phone's Cancel / Close / Back text colour — defaults to the admin indigo (the staff app passes its violet). */
  accent?: string;
}

export interface FormModalTab { key: string; label: string; problem?: boolean; content: React.ReactNode }

const SWIPE_CLOSE_PX = 90;
/** The phone pop-up's entrance: a fade with a slight scale (transform / opacity only), none with reduced motion. */
const POPUP_CSS = '@keyframes kcPopFade{from{opacity:0}to{opacity:1}}@keyframes kcPopIn{from{opacity:0;transform:scale(0.96)}to{opacity:1;transform:none}}'
  + '.kc-popup-backdrop{animation:kcPopFade 160ms ease-out}.kc-popup{animation:kcPopIn 200ms cubic-bezier(0.2,0.8,0.2,1)}'
  + '@media (prefers-reduced-motion: reduce){.kc-popup-backdrop,.kc-popup{animation:none}}';
const INDIGO = '#5a67d8';
const DANGER = '#b91c1c';

export default function FormModal({ title, subtitle, onClose, children, primary, cancelLabel, secondary, destructive, header, width = 520, tabs, problemText, problemTone = 'error', notice, noticeAbove, footer, phone = 'sheet', accent = INDIGO }: Props) {
  const textBtn: React.CSSProperties = { ...sheetTextBtn, color: accent };
  const { isMobile } = useIsMobile();
  const [dragY, setDragY] = useState(0);
  const dragStart = useRef<number | null>(null);
  const cancelText = cancelLabel ?? (primary ? 'Cancel' : 'Close');
  const canSubmit = !!primary && !primary.busy && !primary.disabled;

  const requestClose = onClose;
  const dialog = useRef<HTMLDivElement>(null);
  const headerSlot = useRef<HTMLDivElement>(null);
  // Focus goes into the pop-up when it opens (its first field, unless something inside already took it) and back to
  // where it was when it closes — a keyboard user is never left behind the overlay. A picker that IS the title (the
  // Planner's `header`) isn't a field to fill in: the dialog itself takes focus, so no box shows round the title on
  // opening, and Tab reaches the picker first.
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    const box = dialog.current;
    if (box && !box.contains(document.activeElement)) {
      const first = isMobile ? null : box.querySelector<HTMLElement>('input:not([disabled]), select:not([disabled]), textarea:not([disabled])')
        ?? box.querySelector<HTMLElement>('button:not([disabled])');
      if (!first || headerSlot.current?.contains(first)) box.focus();
      else first.focus();
    }
    return () => { if (before && document.contains(before)) before.focus(); };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // Escape closes the innermost thing: a popover inside the form that handled it (preventDefault) keeps the form open.
      // Not while the main action is working (as ConfirmDialog) — the answer would land on a closed pop-up.
      if (e.key === 'Escape' && !e.defaultPrevented && !primary?.busy) { e.preventDefault(); requestClose(); }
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
      ? { ...sheetTextBtn, fontWeight: 700, color: canSubmit ? (primary.tone ?? accent) : '#94a3b8', cursor: canSubmit ? 'pointer' : 'default' }
      : modalBtn.primary(!canSubmit, primary.tone)}>
      {primary.label}
    </button>
  );
  const tabBar = tabs && <TabBar {...tabs} label={title} equal={isMobile} />;
  const info = problemTone === 'info';
  const problemContent = problemText && <><FontAwesomeIcon icon={info ? faCircleInfo : faCircleExclamation} style={{ fontSize: 11 }} />{problemText}</>;
  const problemColor = info ? '#64748b' : DANGER;
  const problemRole = info ? undefined : 'alert';
  // Phone, and pop-ups without tabs: a strip under the header (outside the scroll), only while there's a problem.
  const problemLine = isMobile && footer ? (
    <div style={{ padding: '12px 16px 0' }}>{footer}</div>
  ) : problemText ? (
    <div role={problemRole} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: isMobile ? '12px 16px 0' : '8px 24px 0', fontSize: 12, color: problemColor }}>{problemContent}</div>
  ) : isMobile && notice ? (
    <div role="status" style={{ padding: '12px 16px 0', fontSize: 12, lineHeight: 1.4, color: '#475569' }}>{notice}</div>
  ) : null;
  // With tabs: every pane in one grid cell, only the chosen one visible — the body is as tall as the tallest pane.
  const body = tabs ? (
    <div style={{ display: 'grid' }}>
      {tabs.items.map(t => (
        <div key={t.key} {...formTabPanelProps(t.key)} style={{ gridArea: '1 / 1', minWidth: 0, visibility: t.key === tabs.value ? 'visible' : 'hidden' }}>{t.content}</div>
      ))}
    </div>
  ) : children;
  const hairline = tabs ? '1px solid #e2e8f0' : '1px solid #f1f5f9';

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
    const popup = phone === 'popup';
    const headerRow = (
      <div style={{ display: 'grid', gridTemplateColumns: '1fr auto 1fr', alignItems: 'center', gap: 8, padding: popup ? '6px 8px' : '2px 8px 8px', borderBottom: '1px solid #f1f5f9' }}>
        <div>{secondary
          ? <button type="button" id={secondary.id} onClick={secondary.onClick} disabled={secondary.disabled} style={{ ...textBtn, ...(secondary.disabled ? { color: '#64748b', cursor: 'default' } : {}) }}>{secondary.label}</button>
          : <button type="button" onClick={requestClose} style={textBtn}>{cancelText}</button>}</div>
        <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: '#0f172a', textAlign: 'center', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '55vw' }}>{title}</h2>
        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>{primaryButton}</div>
      </div>
    );
    const content = (
      <>
        {(header || tabBar) && (
          <div style={{ padding: '8px 16px 0', borderBottom: tabBar ? hairline : undefined }}>
            {header && <div style={{ marginBottom: tabBar ? 8 : 0 }}>{header}</div>}
            {tabBar}
          </div>
        )}
        {problemLine}
        {noticeAbove && <div role="status" style={{ padding: '12px 16px 0' }}>{noticeAbove}</div>}
        <div style={{ padding: popup ? '16px 16px 20px' : '16px 16px 24px', overflowY: 'auto', WebkitOverflowScrolling: 'touch', overscrollBehavior: 'contain', flex: tabs ? 1 : undefined, minHeight: popup ? 0 : undefined }}>
          {subtitle && <div style={{ fontSize: 13, color: '#64748b', marginBottom: 16 }}>{subtitle}</div>}
          {body}
          {destructive && <button type="button" onClick={destructive.onClick} disabled={destructive.disabled} style={{ ...sheetTextBtn, display: 'block', margin: '24px auto 0', color: DANGER, ...(destructive.disabled ? { opacity: 0.5, cursor: 'default' } : {}) }}>{destructive.label}</button>}
        </div>
      </>
    );
    if (popup) {
      // A centred card, 16 px from the sides; it never grows past the screen — the body scrolls inside, so the header's
      // Cancel / Save stay in view over the time pickers and the keyboard. Fades and scales in (none with reduced motion).
      return createPortal(
        <div role="presentation" className="kc-popup-backdrop" style={{
          position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.4)', zIndex: 1000,
          display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16,
        }}>
          <style>{POPUP_CSS}</style>
          <div ref={dialog} tabIndex={-1} role="dialog" aria-modal="true" aria-label={title} className="kc-popup" style={{ outline: 'none',
            width: '100%', maxWidth: 420, maxHeight: 'calc(100dvh - 32px)', ...(tabs ? { height: 'calc(100dvh - 32px)' } : {}),
            background: '#fff', borderRadius: 20, display: 'flex', flexDirection: 'column', overflow: 'hidden',
            boxShadow: '0 24px 60px rgba(15,23,42,0.25)',
          }}>
            {headerRow}
            {content}
          </div>
        </div>,
        document.body,
      );
    }
    return createPortal(
      <>
        <div role="presentation" style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.4)', zIndex: 1000, animation: 'kcFade 180ms ease-out' }} />
        <div ref={dialog} tabIndex={-1} role="dialog" aria-modal="true" aria-label={title} style={{ outline: 'none',
          position: 'fixed', left: 0, right: 0, bottom: 0, zIndex: 1001, background: '#fff',
          borderRadius: '16px 16px 0 0', maxHeight: 'calc(100dvh - 40px)', ...(tabs ? { height: 'calc(100dvh - 40px)' } : {}), display: 'flex', flexDirection: 'column',
          boxShadow: '0 -8px 30px rgba(15,23,42,0.18)', paddingBottom: 'env(safe-area-inset-bottom)',
          transform: `translateY(${dragY}px)`, transition: dragY ? 'none' : 'transform 200ms ease-out',
          animation: 'kcSheetUp 240ms cubic-bezier(0.2,0.8,0.2,1)',
        }}>
          <style>{'@keyframes kcSheetUp{from{transform:translateY(100%)}to{transform:none}}@keyframes kcFade{from{opacity:0}to{opacity:1}}'}</style>
          <div onTouchStart={onTouchStart} onTouchMove={onTouchMove} onTouchEnd={onTouchEnd} style={{ touchAction: 'none' }}>
            <div style={{ display: 'flex', justifyContent: 'center', padding: '8px 0 2px' }}>
              <span aria-hidden style={{ width: 36, height: 5, borderRadius: 999, background: '#cbd5e1' }} />
            </div>
            {headerRow}
          </div>
          {content}
        </div>
      </>,
      document.body,
    );
  }

  return (
    <div role="presentation" style={{
      position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.45)', zIndex: 1000,
      // Always centred (user, 2026-11-30). With tabs the pop-up keeps one height (stacked panes; the problem line takes
      // no room), so switching tabs never moves it under the pointer.
      display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16,
    }}>
      <div ref={dialog} tabIndex={-1} role="dialog" aria-modal="true" aria-label={title} style={{ outline: 'none',
        background: '#fff', borderRadius: 14, width: `min(${width}px, 100%)`, maxHeight: 'calc(100vh - 32px)',
        display: 'flex', flexDirection: 'column', boxShadow: '0 24px 60px rgba(15,23,42,0.25)', overflow: 'hidden',
      }}>
        <div ref={headerSlot} style={{ padding: tabBar ? '16px 24px 0' : '16px 24px', borderBottom: hairline }}>
          {header ?? <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: '#0f172a' }}>{title}</h2>}
          {subtitle && <div style={{ fontSize: 12.5, color: '#64748b', marginTop: 4 }}>{subtitle}</div>}
          {tabBar && <div style={{ marginTop: 12 }}>{tabBar}</div>}
        </div>
        {!tabs && problemLine}
        {tabs ? (
          // The problem line sits in the body's bottom padding, right above the Save it explains — it takes no room.
          <div style={{ position: 'relative', minHeight: 0, display: 'flex', flexDirection: 'column' }}>
            <div style={{ padding: '24px 24px 40px', overflowY: 'auto', maxHeight: 'min(400px, calc(100vh - 240px))', boxSizing: 'border-box' }}>{body}</div>
            {problemText && (
              <div role={problemRole} style={{ position: 'absolute', left: 24, right: 24, bottom: 12, display: 'flex', alignItems: 'center', gap: 6, background: '#fff', fontSize: 12, color: problemColor }}>{problemContent}</div>
            )}
          </div>
        ) : (
          <div style={{ padding: 24, overflowY: 'auto' }}>{children}</div>
        )}
        {noticeAbove && <div role="status" style={{ padding: '12px 24px' }}>{noticeAbove}</div>}
        {/* With a destructive button holding the footer's leading spot, a notice gets its own line just above it. */}
        {notice && destructive && !footer && <div role="status" style={{ padding: '8px 24px', borderTop: '1px solid #e2e8f0', fontSize: 12, lineHeight: 1.4, color: '#475569' }}>{notice}</div>}
        {/* macOS: Cancel leading, main action trailing (the Return-key default). */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 8, padding: '16px 24px', borderTop: '1px solid #e2e8f0', background: '#fafbfc' }}>
          {footer ?? (
            <>
              {notice && !destructive && <div role="status" style={{ marginRight: 'auto', flex: 1, minWidth: 0, fontSize: 12, lineHeight: 1.4, color: '#475569' }}>{notice}</div>}
              {destructive && <button type="button" onClick={destructive.onClick} disabled={destructive.disabled} style={{ ...modalBtn.cancel, border: 'none', background: 'none', color: DANGER, padding: '8px 8px', marginRight: 'auto', ...(destructive.disabled ? { opacity: 0.5, cursor: 'default' } : {}) }}>{destructive.label}</button>}
              <button type="button" onClick={requestClose} style={modalBtn.cancel}>{cancelText}</button>
              {secondary && <button type="button" id={secondary.id} onClick={secondary.onClick} disabled={secondary.disabled} style={{ ...modalBtn.cancel, ...(destructive ? {} : { marginLeft: 'auto' }), ...(secondary.disabled ? { color: '#64748b', cursor: 'default' } : {}) }}>{secondary.label}</button>}
              {primaryButton}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * Underline tabs (not a segmented control — the panes hold segmented controls of their own). Left / Right move between
 * tabs; a tab whose fields hold the problem shows a red mark (and says so to screen readers). `equal`: phone — equal
 * widths, 44 px tall.
 */
function TabBar({ items, value, onChange, equal, label }: { items: FormModalTab[]; value: string; onChange: (key: string) => void; equal: boolean; label: string }) {
  const go = (e: React.KeyboardEvent, index: number) => {
    e.preventDefault();
    const next = items[(index + items.length) % items.length];
    onChange(next.key);
    const buttons = (e.currentTarget.parentElement?.querySelectorAll('[role="tab"]') ?? []) as NodeListOf<HTMLButtonElement>;
    buttons[items.indexOf(next)]?.focus();
  };
  const at = items.findIndex(t => t.key === value);
  return (
    <div role="tablist" aria-label={label} style={{ display: 'flex', gap: equal ? 0 : 16 }}>
      {items.map(t => {
        const on = t.key === value;
        return (
          <button key={t.key} id={tabId(t.key)} type="button" role="tab" aria-selected={on} aria-controls={panelId(t.key)} tabIndex={on ? 0 : -1} onClick={() => onChange(t.key)}
            onKeyDown={e => {
              if (e.key === 'ArrowRight') go(e, at + 1);
              if (e.key === 'ArrowLeft') go(e, at - 1);
              if (e.key === 'Home') go(e, 0);
              if (e.key === 'End') go(e, items.length - 1);
            }}
            style={{
              flex: equal ? 1 : undefined, minHeight: equal ? 44 : 36, padding: equal ? '0 4px' : '0 2px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6,
              border: 'none', borderBottom: `2px solid ${on ? INDIGO : 'transparent'}`, marginBottom: -1, background: 'none',
              // Accent text for the chosen tab (like the app's other underline tabs) — dark bold is how a segmented control marks its choice.
              fontSize: 13, fontWeight: on ? 700 : 500, color: on ? INDIGO : '#475569', fontFamily: 'inherit', cursor: 'pointer', whiteSpace: 'nowrap',
            }}>
            {t.label}
            {t.problem && <><FontAwesomeIcon icon={faCircleExclamation} aria-hidden style={{ fontSize: 11, color: DANGER }} /><span style={SR_ONLY}>(needs attention)</span></>}
          </button>
        );
      })}
    </div>
  );
}

/** Ids that tie a tab to its panel (one tabbed pop-up is open at a time). The pane uses `formTabPanelProps(key)`. */
const tabId = (key: string) => `form-tab-${key}`;
const panelId = (key: string) => `form-tabpanel-${key}`;
export const formTabPanelProps = (key: string) => ({ role: 'tabpanel', id: panelId(key), 'aria-labelledby': tabId(key) });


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
