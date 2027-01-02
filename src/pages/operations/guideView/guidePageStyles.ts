import { BELOW_TOP_BAR } from '../../../components/common/navbarHeight.js';
import type { CSSProperties } from 'react';

// The How-To Guide page's manager view and desktop look (SopTemplateStepsPage, ManagerSteps, StepDrawer). The staff
// app's phone reader has its own (readerLook.ts).

export const C = {
  bg: '#f8fafc',
  card: '#ffffff',
  cardBorder: '#eef0f4',
  divider: '#f1f5f9',
  text: '#0f172a',
  textSub: '#475569',
  // True neutral (no blue undertone) — reserved for step detail body copy,
  // which reads across every row of the table. textSub's slate carries just
  // enough blue that a whole column of it starts to look like link text
  // next to the page's actual indigo accents (buttons, pills, edit icons).
  textBody: '#52525b',
  muted: '#64748b',
  mutedSoft: '#64748b',
  primary: '#5a67d8',
  primarySoft: '#eef2ff',
  primaryBorder: '#c7d2fe',
  danger: '#b91c1c',
};
// The teacher app's own accent + font, applied instead of C's indigo/
// system-ui when this page is reached from its Guides tab on mobile (see
// SopTemplateStepsPage's themeIsTeacher) — matches TeacherHomePage.tsx / TeacherTopBar.tsx.
export const TEACHER_ACCENT = { accent: '#7c3aed', soft: '#f5f3ff', border: '#ddd6fe' };
export const TEACHER_FONT =
  'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const RADIUS = 14;
const SHADOW = '0 1px 2px rgba(15, 23, 42, 0.04), 0 4px 16px rgba(15, 23, 42, 0.06)';

export const s: Record<string, CSSProperties> = {
  page: { padding: '28px 32px', fontFamily: 'system-ui, -apple-system, "Segoe UI", sans-serif', background: C.bg, minHeight: '100vh', color: C.text },
  // Longhand margins (not the `margin` shorthand) — the page toggles
  // marginRight based on drawer state below, and mixing a shorthand with a
  // later longhand override of one of its sub-properties is exactly the
  // pattern that breaks on re-render (React can't cleanly "unset" one piece
  // of a shorthand-authored value, so it falls back to marginRight:0
  // instead of restoring `auto`, wrecking the centering).
  inner: { maxWidth: 1100, marginTop: 0, marginBottom: 0, marginLeft: 'auto', marginRight: 'auto' },
  backBtn: {
    display: 'inline-flex', alignItems: 'center', padding: '6px 10px', marginBottom: 14,
    border: 'none', background: 'transparent', color: C.muted, fontSize: 12.5, fontWeight: 600, cursor: 'pointer',
  },
  heading: { margin: 0, fontSize: 26, fontWeight: 700, color: C.text, letterSpacing: '-0.02em' },
  // Matches `heading`'s type scale exactly so swapping the <h1> for this
  // <input> doesn't visibly reflow the page.
  headingInput: {
    margin: 0, fontSize: 26, fontWeight: 700, color: C.text, letterSpacing: '-0.02em',
    border: `1px solid ${'var(--sop-accent-border)'}`, borderRadius: 8, padding: '2px 8px',
    outline: 'none', fontFamily: 'inherit', background: '#fff', flex: 1, maxWidth: 480,
  },
  iconPickBtn: {
    width: 36, height: 36, borderRadius: 10, border: `1px solid ${C.cardBorder}`,
    background: 'var(--sop-accent-soft)', color: 'var(--sop-accent)', cursor: 'pointer', display: 'inline-flex',
    alignItems: 'center', justifyContent: 'center', flexShrink: 0, fontSize: 15,
  },
  iconMenu: {
    position: 'absolute' as const, top: '100%', left: 0, marginTop: 6, width: 232,
    background: '#fff', border: `1px solid ${C.cardBorder}`, borderRadius: 10,
    boxShadow: '0 8px 24px rgba(15,23,42,0.12)', zIndex: 25, padding: 10,
    display: 'flex', flexWrap: 'wrap' as const, gap: 8,
  },
  iconMenuItem: {
    width: 36, height: 36, borderRadius: 9, display: 'flex', alignItems: 'center',
    justifyContent: 'center', fontSize: 14, cursor: 'pointer', transition: 'all 150ms ease',
  },
  editIconBtn: {
    width: 28, height: 28, borderRadius: 8, border: `1px solid ${C.cardBorder}`,
    background: '#fff', cursor: 'pointer', color: C.mutedSoft, display: 'inline-flex',
    alignItems: 'center', justifyContent: 'center', flexShrink: 0,
  },
  categorySection: { marginBottom: 12 },
  categoryChip: {
    display: 'inline-flex', alignItems: 'center', padding: '3px 10px',
    borderRadius: 999, fontSize: 11.5, fontWeight: 700, lineHeight: 1.5,
  },
  categoryAddChip: {
    display: 'inline-flex', alignItems: 'center', padding: '3px 11px 3px 9px',
    border: `1.5px dashed ${C.cardBorder}`, borderRadius: 999, background: 'transparent',
    color: C.mutedSoft, fontSize: 11.5, fontWeight: 600, cursor: 'pointer',
    transition: 'border-color 120ms ease, color 120ms ease',
  },
  categoryMenu: {
    position: 'absolute' as const, top: '100%', left: 0, marginTop: 6, width: 260,
    background: '#fff', border: `1px solid ${C.cardBorder}`, borderRadius: 10,
    boxShadow: '0 8px 24px rgba(15,23,42,0.12)', zIndex: 25, overflow: 'hidden',
  },
  categoryMenuList: { maxHeight: 220, overflowY: 'auto' as const, padding: 6 },
  categoryMenuItem: {
    display: 'flex', alignItems: 'center', gap: 9, width: '100%', padding: '7px 8px',
    border: 'none', background: 'transparent', borderRadius: 7, cursor: 'pointer',
    fontSize: 13, color: C.text, textAlign: 'left' as const,
  },
  categoryCheckbox: {
    width: 15, height: 15, borderRadius: 4, border: `1.5px solid ${C.cardBorder}`,
    display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
  },
  categoryDot: { width: 8, height: 8, borderRadius: '50%', flexShrink: 0 },
  categoryManageLink: {
    display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 4,
    padding: '9px 8px', borderTop: `1px solid ${C.divider}`, background: C.bg,
    fontSize: 12, fontWeight: 600, color: 'var(--sop-accent)', textDecoration: 'none',
  },
  goalCallout: { background: 'var(--sop-accent-soft)', borderRadius: 12, padding: '12px 16px' },
  docDivider: { height: 1, background: C.divider, margin: '16px 0' },
  videoRow: {
    display: 'flex', alignItems: 'center', gap: 8, marginTop: 10, minHeight: 26,
  },
  videoInput: {
    flex: 1, minWidth: 0, padding: '6px 10px', fontSize: 13,
    border: `1px solid ${'var(--sop-accent-border)'}`, borderRadius: 8, outline: 'none',
    color: C.text, boxSizing: 'border-box' as const, fontFamily: 'inherit', background: '#fff',
  },
  videoLink: {
    display: 'inline-flex', alignItems: 'center', fontSize: 12.5, fontWeight: 600,
    color: 'var(--sop-accent)', textDecoration: 'none',
  },
  goalLabel: { display: 'flex', alignItems: 'center', fontSize: 13.5, fontWeight: 800, color: 'var(--sop-accent)', marginBottom: 4 },
  goalText: { margin: 0, fontSize: 13.5, color: C.textSub, lineHeight: 1.6 },
  goalTextarea: {
    width: '100%', minHeight: 80, padding: '8px 10px', fontSize: 13.5,
    border: `1px solid ${'var(--sop-accent-border)'}`, borderRadius: 8, outline: 'none',
    color: C.text, boxSizing: 'border-box' as const, fontFamily: 'inherit',
    lineHeight: 1.6, resize: 'vertical' as const, background: '#fff',
  },
  goalSaveBtn: {
    padding: '5px 12px', borderRadius: 7, border: 'none', background: 'var(--sop-accent)',
    color: '#fff', fontSize: 12, fontWeight: 600, cursor: 'pointer',
  },
  goalCancelBtn: {
    padding: '5px 12px', borderRadius: 7, border: `1px solid ${C.cardBorder}`, background: '#fff',
    color: C.textSub, fontSize: 12, fontWeight: 600, cursor: 'pointer',
  },
  card: {
    background: C.card, border: `1px solid ${C.cardBorder}`, borderRadius: RADIUS,
    padding: '22px 26px', boxShadow: SHADOW, marginBottom: 20,
  },
  cardHeader: {
    display: 'flex', alignItems: 'center', justifyContent: 'space-between',
    marginBottom: 16, gap: 10, flexWrap: 'wrap',
  },
  cardTitle: { margin: 0, fontSize: 15, fontWeight: 700, color: C.text, letterSpacing: '-0.01em' },
  cardSub: { fontSize: 11, color: C.mutedSoft, marginTop: 2 },
  primaryBtn: {
    padding: '8px 16px', borderRadius: 10, border: 'none',
    background: 'var(--sop-accent)', color: '#fff', fontWeight: 600, fontSize: 13, cursor: 'pointer',
  },
  primaryBtnGhost: {
    padding: '8px 16px', borderRadius: 10, border: `1px dashed ${'var(--sop-accent-border)'}`,
    background: 'var(--sop-accent-soft)', color: 'var(--sop-accent)', fontWeight: 600, fontSize: 13, cursor: 'pointer',
  },
  // Solid border, not dashed — dashed reads as "add something new" (the
  // empty-state CTAs above), which is the wrong signal for a real,
  // always-available action like exporting the document.
  secondaryBtn: {
    padding: '8px 16px', borderRadius: 10, border: `1px solid ${C.cardBorder}`,
    background: '#fff', color: C.textSub, fontWeight: 600, fontSize: 13, cursor: 'pointer',
    display: 'inline-flex', alignItems: 'center',
  },
  versionBadge: {
    display: 'inline-flex', alignItems: 'center', padding: '2px 8px', borderRadius: 999,
    fontSize: 11, fontWeight: 700, background: C.divider, color: C.muted, flexShrink: 0,
  },
  moreBtn: {
    width: 28, height: 28, borderRadius: 8, border: `1px solid ${C.cardBorder}`,
    background: '#fff', cursor: 'pointer', color: C.mutedSoft, display: 'inline-flex',
    alignItems: 'center', justifyContent: 'center', fontSize: 12, flexShrink: 0,
  },
  // minWidth matters on narrow viewports — without it, `width:100%` +
  // tableLayout:fixed just shrinks every column to fit the screen instead
  // of triggering the wrapper's horizontal scroll, squeezing the detail
  // column down to a couple of characters per line.
  table: {
    width: '100%', minWidth: 640, borderCollapse: 'collapse' as const, tableLayout: 'fixed' as const,
  },
  th: {
    textAlign: 'left' as const, padding: '8px 10px', fontSize: 11, fontWeight: 700,
    color: C.mutedSoft, textTransform: 'uppercase' as const, letterSpacing: '0.04em',
    borderBottom: `2px solid ${C.divider}`,
  },
  sectionHeaderCell: { padding: '14px 0 4px' },
  // A section's header: name · count · chevron, the whole row a button that folds its steps. No colour per section.
  sectionHeadBtn: {
    display: 'flex', alignItems: 'center', gap: 8, width: '100%', padding: '0 0 0 10px', border: 'none', borderRadius: 8,
    background: 'transparent', cursor: 'pointer', fontFamily: 'inherit', textAlign: 'left' as const,
  },
  stateBox: { padding: '40px 20px', textAlign: 'center' as const },
  tdStep: {
    verticalAlign: 'top' as const, padding: '13px 10px', fontSize: 13.5,
    borderBottom: `1px solid ${C.divider}`, wordBreak: 'break-word' as const,
  },
  tdDetail: {
    verticalAlign: 'top' as const, padding: '13px 10px', fontSize: 12.5, color: C.textBody,
    borderBottom: `1px solid ${C.divider}`, lineHeight: 1.6,
  },
  tdActions: {
    verticalAlign: 'top' as const, padding: '13px 10px', borderBottom: `1px solid ${C.divider}`,
    whiteSpace: 'nowrap' as const,
  },
  // A step's linked guide: a text link, no chip box.
  linkedGuide: {
    display: 'inline-flex', alignItems: 'center', gap: 6, marginTop: 4, fontSize: 13, fontWeight: 700,
    color: 'var(--sop-accent)', textDecoration: 'none',
  },
  // userSelect:none matters here — a draggable element that contains/sits
  // near text otherwise shows the browser's text-selection (I-beam) cursor
  // instead of the custom grab cursor on hover in most browsers.
  dragHandle: {
    cursor: 'grab', fontSize: 13, flexShrink: 0, marginTop: 3, padding: '2px 4px',
    userSelect: 'none' as const, WebkitUserSelect: 'none' as const,
  },
  stepNumber: {
    display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
    width: 20, height: 20, borderRadius: '50%', fontSize: 10.5, fontWeight: 700,
    flexShrink: 0, marginTop: 1,
  },
  // Hidden until the row is hovered/focused (see .sop-row-action in the
  // <style> block) — with all three always on, a 13-row document reads as
  // a wall of icons before you've asked to edit anything. Revealing them
  // on hover keeps the page looking like the document it is until you
  // actually mean to act on a step.
  iconBtn: {
    width: 28, height: 28, borderRadius: 8, border: `1px solid ${C.cardBorder}`,
    background: '#fff', cursor: 'pointer', color: C.muted, display: 'inline-flex',
    alignItems: 'center', justifyContent: 'center', fontSize: 11.5, marginRight: 4,
    opacity: 0, transition: 'opacity 120ms ease',
  },
  // Deliberately icon-only: it sits right where the panel was, so a label
  // would only repeat what's already obvious from position. Discarding the
  // draft happens after resuming (the panel's own Cancel), not from here —
  // one control, one job.
  resumeTab: {
    position: 'fixed' as const, top: `calc(${BELOW_TOP_BAR} + 24px)`, right: 0, zIndex: 20,
    width: 40, height: 40, border: 'none', borderRadius: '10px 0 0 10px',
    background: 'var(--sop-accent)', color: '#fff', cursor: 'pointer',
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    boxShadow: '0 4px 16px rgba(15,23,42,0.18)',
  },
};

export const drawerS: Record<string, CSSProperties> = {
  panel: {
    position: 'fixed', top: BELOW_TOP_BAR, right: 0, bottom: 0, width: 440, maxWidth: '100vw',
    paddingBottom: 'env(safe-area-inset-bottom)',
    background: '#fff', borderLeft: `1px solid ${C.cardBorder}`,
    boxShadow: '-8px 0 28px rgba(15,23,42,0.08)',
    // Above TeacherMobileNav's floating capsule (zIndex 50) — this panel
    // reaches all the way to the bottom of the screen, and without this
    // the nav sat on top of its own footer buttons in teacher mode.
    zIndex: 56,
    display: 'flex', flexDirection: 'column',
    transition: 'transform 200ms ease',
  },
  header: {
    display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between',
    padding: '18px 20px 14px', borderBottom: `1px solid ${C.divider}`, gap: 10, flexShrink: 0,
  },
  title: { margin: '0 0 4px', fontSize: 16, fontWeight: 700, color: C.text },
  context: {
    display: 'flex', alignItems: 'center', fontSize: 11.5, color: 'var(--sop-accent)', fontWeight: 600,
    overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' as const,
  },
  closeBtn: {
    width: 28, height: 28, borderRadius: 8, border: 'none', flexShrink: 0,
    background: 'transparent', color: C.muted, cursor: 'pointer', fontSize: 13,
  },
  body: { padding: '18px 20px', overflowY: 'auto' as const, flex: 1 },
  field: { marginBottom: 18 },
  label: { display: 'block', fontSize: 12, fontWeight: 600, color: C.textSub, marginBottom: 6, letterSpacing: '0.01em' },
  labelHint: { display: 'block', fontSize: 11, fontWeight: 400, color: C.mutedSoft, marginTop: 2 },
  chipRow: { display: 'flex', flexWrap: 'wrap' as const, gap: 6, marginBottom: 8 },
  chip: {
    padding: '6px 12px', borderRadius: 999, fontSize: 12.5, fontWeight: 600,
    border: `1px solid ${C.cardBorder}`, background: '#fff', color: C.textSub, cursor: 'pointer',
  },
  chipActive: { borderColor: 'var(--sop-accent)', background: 'var(--sop-accent)', color: '#fff' },
  manageLink: {
    display: 'inline-flex', alignItems: 'center', marginTop: 8,
    fontSize: 11.5, fontWeight: 600, color: 'var(--sop-accent)', textDecoration: 'none',
  },
  input: {
    width: '100%', padding: '9px 11px', fontSize: 13,
    border: `1px solid ${C.cardBorder}`, borderRadius: 8,
    outline: 'none', color: C.text, boxSizing: 'border-box' as const,
  },
  textarea: {
    width: '100%', padding: '9px 11px', fontSize: 13, minHeight: 160,
    border: `1px solid ${C.cardBorder}`, borderRadius: 8, resize: 'vertical' as const,
    outline: 'none', color: C.text, boxSizing: 'border-box' as const, fontFamily: 'inherit',
  },
  linkMenu: {
    position: 'absolute' as const, top: '100%', left: 0, right: 0, marginTop: 6,
    background: '#fff', border: `1px solid ${C.cardBorder}`, borderRadius: 10,
    boxShadow: '0 8px 24px rgba(15,23,42,0.12)', zIndex: 35, overflow: 'hidden',
  },
  filterChip: {
    padding: '4px 10px', borderRadius: 999, fontSize: 11.5, fontWeight: 600,
    border: `1px solid ${C.cardBorder}`, background: '#fff', color: C.textSub, cursor: 'pointer',
  },
  filterChipActive: { borderColor: 'var(--sop-accent)', background: 'var(--sop-accent)', color: '#fff' },
  linkMenuList: { maxHeight: 220, overflowY: 'auto' as const, padding: 6 },
  linkMenuItem: {
    display: 'block', width: '100%', padding: '8px 10px', marginTop: 2,
    border: 'none', borderRadius: 7, background: 'transparent', cursor: 'pointer',
    fontSize: 13, color: C.text, textAlign: 'left' as const,
  },
  linkMenuItemActive: { background: 'var(--sop-accent-soft)', color: 'var(--sop-accent)', fontWeight: 700 },
  linkMenuChip: {
    display: 'inline-flex', alignItems: 'center', padding: '2px 8px',
    borderRadius: 999, fontSize: 10.5, fontWeight: 700,
  },
  footer: {
    display: 'flex', justifyContent: 'flex-end', gap: 10,
    padding: '14px 20px 18px', borderTop: `1px solid ${C.divider}`, flexShrink: 0,
  },
  cancelBtn: {
    padding: '10px 18px', borderRadius: 10, border: `1px solid ${C.cardBorder}`,
    background: '#fff', color: C.textSub, fontSize: 13, fontWeight: 600, cursor: 'pointer',
  },
  saveBtn: {
    padding: '10px 18px', borderRadius: 10, border: 'none',
    background: 'var(--sop-accent)', color: '#fff', fontSize: 13, fontWeight: 600, cursor: 'pointer',
  },
};

// Phone-width overrides for the manager view (the steps become stacked cards — see ManagerSteps).
export const sMobile: Record<string, CSSProperties> = {
  // The page's phone padding is worked out in SopTemplateStepsPage (pageStyle): it depends on fromTeacherApp.
  card: { padding: '16px 14px' },
  stepCard: {
    border: `1px solid ${C.cardBorder}`, borderRadius: 12, padding: '12px 12px 10px',
  },
  stepCardDetail: {
    marginTop: 8, fontSize: 12.5, color: C.textBody, lineHeight: 1.6,
  },
  stepCardActions: {
    display: 'flex', justifyContent: 'flex-end', gap: 6, marginTop: 10,
    paddingTop: 10, borderTop: `1px solid ${C.divider}`,
  },
};
