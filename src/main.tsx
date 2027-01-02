import { Component, ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import App from './App.tsx';
import { listenForInstallPrompt } from './utils/installPrompt.js';

class RootErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null };
  static getDerivedStateFromError(e: Error) { return { error: e }; }
  render() {
    if (this.state.error) {
      return (
        <div style={{ padding: 32, fontFamily: 'monospace', color: '#c53030' }}>
          <h2>App crashed</h2>
          <pre style={{ whiteSpace: 'pre-wrap', fontSize: 13 }}>{(this.state.error as Error).stack}</pre>
        </div>
      );
    }
    return this.props.children;
  }
}

// Sessions used to be kept in localStorage, where any script on the page could
// read them; they're now an httpOnly cookie. Remove any old copy left behind
// (that browser simply signs in once more).
try { localStorage.removeItem('token'); } catch { /* storage blocked — nothing to clean */ }

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      refetchOnWindowFocus: false,
      retry: 1,
    },
  },
});

// Global styles
const globalStyle = document.createElement('style');
globalStyle.textContent = `
  /* Fonts inherit from the page: admin pages and the staff app set the system
     font on their root. (A '*' rule here used to force Segoe UI onto
     every element, overriding both.) Form controls don't inherit by default. */
  body { font-family: system-ui, -apple-system, 'Segoe UI', Roboto, Arial, sans-serif; }
  /* While a pop-up is open, the invisible Safari edge strips step aside so Safari colours its bars from the dimmed pop-up. */
  html[data-popup-open] [data-safari-tint] { display: none; }
  button, input, select, textarea { font-family: inherit; }

  /* Keyboard focus — always visible (design guide: Full Keyboard Access).
     Only for keyboard focus (:focus-visible), so mouse/touch clicks don't
     show a ring; !important beats the many inline outline:none. */
  a:focus-visible, button:focus-visible, [role="button"]:focus-visible, [role="tab"]:focus-visible,
  [role="checkbox"]:focus-visible, [role="radio"]:focus-visible, [role="switch"]:focus-visible,
  [tabindex]:not([tabindex="-1"]):focus-visible, summary:focus-visible {
    outline: 2px solid #6366f1 !important;
    outline-offset: 2px !important;
  }
  /* A moment that opens sits on the staff app's violet (UI-CONVENTIONS §5 "A moment opens"); a tint on hover only. */
  button.kc-moment-open:focus-visible { outline-color: #7c3aed !important; }
  @media (hover: hover) { button.kc-moment-open:hover { background: #faf8ff !important; } }
  /* …and on the staff record (HR's indigo): the open buttons' background is inline, so the hover needs !important. */
  button.kc-moment-open-hr:focus-visible { outline: 2px solid #5a67d8 !important; outline-offset: 2px !important; }
  @media (hover: hover) { button.kc-moment-open-hr:hover { background: #f8fafc !important; } }

  /* A label that keeps room for its bold width while not bold (SegmentedControl): an invisible bold copy of
     data-label in the same grid cell. A pseudo-element, so screen readers and tests see the label once. */
  .kc-bold-width { display: inline-grid; }
  .kc-bold-width::after {
    content: attr(data-label); grid-area: 1 / 1; font-weight: 700; visibility: hidden; height: 0;
    overflow: hidden; white-space: nowrap; pointer-events: none;
  }

  /* School news's heart badge pops once on an unread post (WelcomeTile.tsx) — no overshoot: it just appeared. */
  @keyframes kc-welcome-pop { 0% { transform: scale(.6); opacity: 0 } 100% { transform: scale(1); opacity: 1 } }

  /* Reduce Motion — swap movement for (near-)instant changes. */
  @media (prefers-reduced-motion: reduce) {
    *, *::before, *::after {
      animation-duration: 0.01ms !important;
      animation-iteration-count: 1 !important;
      transition-duration: 0.01ms !important;
      scroll-behavior: auto !important;
    }
  }

  /* Touch targets — on touch screens every button, link and tab gets a touch
     area of at least Apple's 44 × 44, without changing how it looks (an
     invisible ::after centred on it). :where() keeps this at zero priority,
     so any page style (or an inline position) still wins. .tap opts other
     elements in. */
  @media (pointer: coarse) {
    :where(button, a[href], [role="button"], [role="tab"], [role="checkbox"], [role="radio"], [role="switch"], .tap) { position: relative; }
    :where(button, a[href], [role="button"], [role="tab"], [role="checkbox"], [role="radio"], [role="switch"], .tap)::after {
      content: ''; position: absolute; left: 50%; top: 50%;
      width: max(100%, 44px); height: max(100%, 44px); transform: translate(-50%, -50%);
    }
  }

  /* A stepper's ghost − / + buttons (the Planner's lessons a week, ClassLessonsRows): a tint on hover, only where a
     pointer hovers — the background is set here, not inline, so the hover can win. */
  .stepper-btn { background: none; }
  @media (hover: hover) { .stepper-btn:hover:not(:disabled) { background: #f1f5f9; } }
  /* The stepper is one bordered control: the group draws the border, hover, focus and problem looks. */
  .stepper { border: 1px solid #e2e8f0; transition: border-color 0.15s, box-shadow 0.15s; }
  @media (hover: hover) { .stepper:hover { border-color: #cbd5e1; } }
  .stepper:focus-within { border-color: #93c5fd; box-shadow: 0 0 0 3px rgba(59,130,246,0.1); }
  /* Their own rules: a browser without :has() drops a whole selector list that contains it. */
  .stepper:has([aria-invalid="true"]) { border-color: #b91c1c; }
  .stepper:has([aria-invalid="true"]):focus-within { box-shadow: 0 0 0 3px rgba(185,28,28,0.12); }
  /* A whole card that is one link (the staff app's My Pay: Your pay, the tier card; teacherPay/CardCue.tsx) — no lift,
     no shadow change. Background and border are inline, so the states need !important; .is-gold is the top tier's card. */
  .card-link { -webkit-tap-highlight-color: transparent; transition: border-color 0.15s; }
  .card-link:active { background: #f8fafc !important; }
  .card-link.is-gold:active { background: #fffbeb !important; }
  @media (hover: hover) {
    .card-link:hover { border-color: #cbd5e1 !important; }
    .card-link.is-gold:hover { border-color: #eab308 !important; }
  }
  .card-link:focus-visible { outline: 2px solid #5a67d8; outline-offset: 2px; }
  /* The board's "Action required" card (NoticeParts.tsx ActionCard): one button, full width — pressed, a tint (no scale);
     hover changes only its "Review notice" look, never the card (user's rule). Backgrounds are inline, hence !important. */
  .action-card { -webkit-tap-highlight-color: transparent; transition: background-color 100ms ease-out; }
  .action-card .action-card-cta { transition: background-color 100ms ease-out; }
  .action-card:active { background: #faf5ff !important; transition: none; }
  .action-card:active .action-card-cta { background: #ede9fe !important; transition: none; }
  @media (hover: hover) { .action-card:hover .action-card-cta { background: #ede9fe !important; } }
  .action-card:focus-visible { outline: 2px solid #7c3aed; outline-offset: 2px; }
  /* Something that arrives after the page (the strengths row, the news banner) fades in — no slide. No "to" keyframe:
     it ends on the element's own opacity. */
  @keyframes kc-fade-in { from { opacity: 0 } }
  .kc-fade-in { animation: kc-fade-in 200ms ease-out; }

  /* The staff pages' shared kit (UI-CONVENTIONS §5 "The staff tab pages in the merged style"). Press feedback is at
     once on touch-down, eased back in 100 ms on release; a disabled control gives none. Reduce Motion: no shrink (the
     dims and fades stay). A full-width button is a row (kc-press-row), never a shrink of the whole width.
     The press is instant even over an inline transition (!important); the way back is the class's 100 ms, or the
     inline transition when it lists the property. */
  .kc-press, .kc-press-row, .kc-press-text, .kc-select-pill { -webkit-tap-highlight-color: transparent; }
  .kc-press { transition: transform 100ms ease-out; }
  @media (prefers-reduced-motion: no-preference) {
    .kc-press:active:not(:disabled):not([aria-disabled="true"]) { transform: scale(0.97); transition: none !important; }
  }
  .kc-press-icon { transition: filter 100ms ease-out; }
  .kc-press:active:not(:disabled):not([aria-disabled="true"]) .kc-press-icon { filter: brightness(0.95); transition: none !important; }
  .kc-press-row { transition: filter 100ms ease-out; }
  .kc-press-row:active:not(:disabled):not([aria-disabled="true"]) { filter: brightness(0.97); transition: none !important; }
  .kc-press-text { transition: opacity 100ms ease-out; }
  .kc-press-text:active:not(:disabled):not([aria-disabled="true"]) { opacity: 0.6; transition: none !important; }
  /* A glyph-only button (Home's news ×): pressed, a faint circle shows behind the glyph (kc-press-circle-dot), inside
     its 44 box. */
  .kc-press-circle { -webkit-tap-highlight-color: transparent; }
  .kc-press-circle .kc-press-circle-dot { transition: background-color 100ms ease-out; }
  .kc-press-circle:active:not(:disabled):not([aria-disabled="true"]) .kc-press-circle-dot { background: rgba(15,23,42,0.06); transition: none !important; }
  @media (hover: hover) { .kc-hover-tint:hover:not(:disabled):not([aria-disabled="true"]) { background: #f8fafc !important; } }
  /* On a staff page the hover tint is the staff lilac (STAFF.lilacSoft); slate stays the admin's (designer, 2026-12-31).
     kc-staff is on <body> on a staff page (App.tsx useStaffFocusColour, by isTeacherSurface). */
  @media (hover: hover) { body.kc-staff .kc-hover-tint:hover:not(:disabled):not([aria-disabled="true"]) { background: #F5F3FF !important; } }
  /* Inside a card that clips, the ring sits inside. ([tabindex] matches the global rule's weight for a div button.) */
  .kc-focus-in:focus-visible, .kc-focus-in[tabindex]:focus-visible { outline-offset: -2px !important; }
  /* A pill with an invisible native select laid over it shows the select's keyboard focus. */
  .kc-select-pill:focus-within:has(:focus-visible) { outline: 2px solid #7c3aed; outline-offset: 2px; }
  /* The staff app's focus ring is its violet; the global one above is the admin's indigo. kc-staff is on <body> on a
     staff page (App.tsx), so pop-ups and menus in portals get it too. */
  .kc-staff :focus-visible, .kc-staff [tabindex]:focus-visible { outline-color: #7c3aed !important; }
  /* A subject's class table (ClassLessonsRows): the day names in the head are buttons that set a day for every class. */
  .day-head { background: none; color: #64748b; cursor: pointer; }
  .day-head[aria-disabled="true"] { cursor: default; }
  @media (hover: hover) { .day-head:not([aria-disabled="true"]):hover { background: #f1f5f9; color: #0f172a; } }
  .day-head:focus-visible { outline: 2px solid #5a67d8; outline-offset: 2px; }
  /* Its cells: the whole cell is the label; the native checkbox stays for focus and Space, hidden over a drawn box. */
  .day-cell { cursor: pointer; }
  .day-cell.is-off { cursor: default; }
  .day-box { background: #fff; border: 1px solid #8792a2; color: #fff; }
  @media (hover: hover) { .day-cell:not(.is-off):hover .day-box:not(.is-on) { border-color: #64748b; } }
  .day-box.is-on { background: #5a67d8; border-color: #5a67d8; }
  .day-cell.is-off .day-box { background: #f8fafc; border-color: #e2e8f0; }
  .day-cell.is-off .day-box.is-on { background: #cbd5e1; border-color: #cbd5e1; color: #475569; }
  .day-cell input:focus-visible + .day-box { outline: 2px solid #5a67d8; outline-offset: 2px; }

  input, textarea, select {
    border: 1px solid #e2e8f0 !important;
    transition: border-color 0.15s, box-shadow 0.15s !important;
  }
  input:hover, textarea:hover, select:hover {
    border-color: #cbd5e1 !important;
  }
  input:focus, textarea:focus, select:focus {
    outline: none !important;
    border-color: #93c5fd !important;
    box-shadow: 0 0 0 3px rgba(59,130,246,0.1) !important;
  }
  /* A field with a problem: aria-invalid="true" (with aria-describedby on its reason) — red, at rest and while typing. */
  :is(input, select, textarea)[aria-invalid="true"], :is(input, select, textarea)[aria-invalid="true"]:hover { border-color: #b91c1c !important; }
  :is(input, select, textarea)[aria-invalid="true"]:focus { border-color: #b91c1c !important; box-shadow: 0 0 0 3px rgba(185,28,28,0.12) !important; }
  /* A field that reads as plain text until clicked, like a Google Docs title (the Planner's timetable name):
     no box at rest or on hover — the box above appears only while typing. */
  :is(input, select).bare-input:not(:focus) {
    border-color: transparent !important;
  }
  /* A bare select keeps focus after a mouse pick — show its box for keyboard focus only. */
  select.bare-input:focus:not(:focus-visible) {
    border-color: transparent !important;
    box-shadow: none !important;
  }
  /* A control inside a frame that draws the border itself (e.g. the branch picker pill): never a box of its own —
     the frame shows hover and focus instead, so there's never a box inside a box. */
  /* .in-frame.in-frame: doubled so it outranks input:hover / input:focus by specificity, not just by coming later. */
  :is(input, select, textarea).in-frame.in-frame {
    border-color: transparent !important;
    box-shadow: none !important;
  }
  /* The stepper's number: borderless inside its group (ClassLessonsRows), whatever its state — doubled to outrank the
     input hover / focus / aria-invalid rules above. */
  input.stepper-input.stepper-input { border-color: transparent !important; box-shadow: none !important; }
  .frame:hover { border-color: #cbd5e1 !important; }
  /* A quiet frame (e.g. the branch in the Planner's title row): no border — a tint on hover, like the menu buttons. */
  .frame.frame-quiet:hover:not(:focus-within) { border-color: transparent !important; background: #eef1f6 !important; }
  .frame:not(.frame-quiet):focus-within {
    border-color: #93c5fd !important;
    box-shadow: 0 0 0 3px rgba(59,130,246,0.1) !important;
  }
  /* Its own rule: a browser without :has() drops a whole selector list that contains it. */
  .frame.frame-quiet:has(:focus-visible) {
    border-color: #93c5fd !important;
    box-shadow: 0 0 0 3px rgba(59,130,246,0.1) !important;
  }
  /* A quiet frame shows the focus box only for keyboard focus — after a mouse pick it goes back to plain text. */
  .frame.frame-quiet:focus-within:not(:has(:focus-visible)) { border-color: transparent !important; }
  /* Staff pages: a frame (a pill that draws the box for a control inside it) gets the staff hover and violet focus,
     like staff fields (designer, 2026-12-31). The resting border stays the component's own. */
  @media (hover: hover) {
    body.kc-staff .frame:not(.frame-quiet):hover { border-color: #57506B !important; }
    body.kc-staff .frame.frame-quiet:hover:not(:focus-within) { background: #F5F3FF !important; }
  }
  body.kc-staff .frame:not(.frame-quiet):focus-within {
    border-color: #7C3AED !important;
    box-shadow: 0 0 0 3px rgba(124,58,237,0.18) !important;
  }
  /* Its own rule: a browser without :has() drops a whole selector list that contains it. */
  body.kc-staff .frame.frame-quiet:has(:focus-visible) {
    border-color: #7C3AED !important;
    box-shadow: 0 0 0 3px rgba(124,58,237,0.18) !important;
  }
  input:focus::placeholder, textarea:focus::placeholder {
    color: transparent !important;
  }
  /* Staff fields (designer, 2026-12-31): an edge that reads (STAFF.chevron, 3.6:1), dusk on hover, violet on focus.
     Red for a problem, the bare fields and the borderless ones inside a frame or a stepper keep their own rules. */
  body.kc-staff :is(input, textarea, select):not([type="checkbox"], [type="radio"], [type="range"], [type="file"], [aria-invalid="true"], .bare-input, .in-frame, .stepper-input) {
    border-color: #8B84A0 !important;
  }
  @media (hover: hover) {
    body.kc-staff :is(input, textarea, select):not([type="checkbox"], [type="radio"], [type="range"], [type="file"], [aria-invalid="true"], .bare-input, .in-frame, .stepper-input):not(:disabled):not([readonly]):hover {
      border-color: #57506B !important;
    }
  }
  body.kc-staff :is(input, textarea, select):not([type="checkbox"], [type="radio"], [type="range"], [type="file"], [aria-invalid="true"], .bare-input, .in-frame, .stepper-input):focus {
    outline: none !important;
    border-color: #7C3AED !important;
    box-shadow: 0 0 0 3px rgba(124,58,237,0.18) !important;
  }
  /* The hint stays until they type (iOS), in dusk. The global rule hides it on focus, so the auto-focused activity search showed an empty box. */
  body.kc-staff :is(input, textarea)::placeholder,
  body.kc-staff :is(input, textarea):focus::placeholder {
    color: #57506B !important;
  }

  /* The staff search field (StaffSearchField): no edge (it also carries in-frame), a 2px violet ring on focus, as the staff
     pill selects; the hint stays in dusk while typing starts. Doubled to outrank input:focus and its placeholder rule. */
  input.kc-search.kc-search:focus { outline: 2px solid #7C3AED !important; outline-offset: 2px !important; box-shadow: none !important; }
  input.kc-search.kc-search::placeholder, input.kc-search.kc-search:focus::placeholder { color: #57506B !important; opacity: 1; }
  input.kc-search::-webkit-search-cancel-button { -webkit-appearance: none; display: none; }

  /* A staff page's title size (STAFF_H1): 30 on a phone, 24 from 768px — one place for every staff page. */
  :root { --staff-h1-size: 30px; }
  @media (min-width: 768px) { :root { --staff-h1-size: 24px; } }

  /* Phone-width helpers (matches useIsMobile's 768px). Most layout lives in
     inline style objects, so these use !important to override them — tag the
     element with the class instead of threading useIsMobile through. */
  @media (max-width: 767px) {
    .m-stack  { grid-template-columns: minmax(0, 1fr) !important; }
    .m-cols-2 { grid-template-columns: repeat(2, minmax(0, 1fr)) !important; }
    .m-wrap   { flex-wrap: wrap !important; }
    .m-pad    { padding-left: 16px !important; padding-right: 16px !important; padding-top: 16px !important; }
    .m-full   { width: 100% !important; max-width: 100% !important; min-width: 0 !important; }
    .m-scroll-x { overflow-x: auto !important; -webkit-overflow-scrolling: touch; }
    .m-minw   { min-width: 640px !important; }
    .m-hide   { display: none !important; }
  }
  /* Settings frame — every page inside the Settings area (SettingsLayout tags
     the content column .settings-frame) gets the same spacing whatever its own
     wrapper says: one padding and one content width, centred in the grey area
     beside the sidebar (so wide screens don't leave all the space on one side). The page wrapper is the column's child;
     its children are the page's container(s). Full-screen dialogs are left
     alone. Phones keep .m-pad's 16px (this only applies from 768px up). */
  @media (min-width: 768px) {
    .settings-frame > * {
      padding: 32px 40px 48px !important; max-width: none !important; margin: 0 !important;
      justify-content: flex-start !important; /* pages that centre their container with flexbox */
    }
    .settings-frame > * > :not([style*="position: fixed"]) {
      max-width: 1040px !important; margin-left: auto !important; margin-right: auto !important;
    }
    /* One title style on every settings page, starting at the same height. */
    .settings-frame h1 {
      margin-top: 0 !important; font-size: 24px !important; font-weight: 700 !important;
      color: #0f172a !important; line-height: 1.3 !important; letter-spacing: -0.01em;
    }
    /* The same 24px between the title and the page's content. (Titles inside a
       header row with a button get their spacing from that row instead.) */
    .settings-frame > * > * > h1 { margin-bottom: 24px !important; }
  }
  /* Settings titles on a phone: 20px (the browser default is ~32px, so long names broke over two huge lines). */
  @media (max-width: 767px) {
    .settings-frame h1 { font-size: 20px !important; font-weight: 700 !important; line-height: 1.3 !important; margin: 0 0 16px !important; }
  }
  /* Back buttons are a phone thing — on the desktop web view people use the
     browser's back, the breadcrumb or the nav. Page-level back buttons carry
     .back-btn and only show at phone width. (Wizard-step "Back" buttons and
     in-page "back to list" views don't use this class — they stay.) */
  @media (min-width: 768px) {
    .back-btn { display: none !important; }
  }

  /* Row actions that desktop reveals on hover (⋯ menus, edit/delete icons,
     drag handles). Phones and tablets have no hover, so they'd stay hidden
     or faint — show them fully on touch screens and phone widths. Any new
     hover-revealed action should use .row-actions (or be added here). */
  @media (hover: none), (max-width: 767px) {
    .row-actions, .sp-dots-btn, .sop-row-action, .pg-handle { opacity: 1 !important; }
  }
`;
document.head.appendChild(globalStyle);

// Before React starts — Android Chrome announces "installable" once, early.
listenForInstallPrompt();

createRoot(document.getElementById('root')!).render(
  <RootErrorBoundary>
    <QueryClientProvider client={queryClient}>
      <App />
    </QueryClientProvider>
  </RootErrorBoundary>
);
