import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faHouse, faCalendarDays, faThumbtack, faBookOpen, faTrophy,
} from '@fortawesome/free-solid-svg-icons';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import { useQuery } from '@tanstack/react-query';
import { fetchUnread, noticeUnreadKey } from '../../api/staffNotices.js';
import { badgeText } from './notificationDisplay.js';
import { FRESH } from '../../api/refresh.js';
import { readSignedInUser } from '../../utils/signedInUser.js';
import { viewedStaffId } from '../../utils/staffAppWindow.js';
import { isOwnRewardsView } from '../../pages/rewards/rewardsViewer.js';
import { STAFF } from './staffTheme.js';
import { GLASS_BORDER, GLASS_RIM_BOTTOM, GLASS_RIM_TOP, GLASS_SHEEN } from './glassCircle.js';
import { TEACHER_PALE } from './teacherPageBg.js';
import { SafariEdgeTint } from './SafariEdgeTint.js';

// ─────────────────────────────────────────────────────────────────────────────
// Teacher mobile bottom nav — the app tab bar for the gamified
// teacher experience. Renders on mobile across the whole teacher app
// (hubs AND their spokes — e.g. Grow My Pay, Pay Breakdown, Rewards and
// its redeem pages), with the active tab derived from the section.
//
// A floating glass capsule, `position: fixed` above the home indicator,
// with a scroll-edge layer behind it; content scrolls under both. The
// shell keeps TEACHER_NAV_SPACE free at the foot of the page, so the last
// content ends clear of the bar.
// ─────────────────────────────────────────────────────────────────────────────

const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

// On the clearer glass, darker again (measured on whole-screen captures): inactive ≥ 7.27 : 1, active on its pill
// ≥ 5.34 : 1 — #6d28d9 fell to 4.44 there. Never colour alone: the pill and aria-current carry it too.
const ACTIVE = STAFF.violetDeep;
const INACTIVE = STAFF.plum;
/** The active tab's tint — the sliding pill, and each tab's own under reduced motion. A tint, never a second glass. */
const PILL = 'rgba(124,58,237,.16)';
/** No overshoot: a tab becoming active just arrives (apple-design §4, 14). */
const EASE = 'cubic-bezier(0.2, 0.8, 0.2, 1)';
/** The pill's slide, and its stretch with it. */
const SLIDE_MS = 320;

const BAR_HEIGHT = 64;
const BAR_PADDING = 4;
/** The capsule's gap from the screen's foot: 12, or on a Face ID phone the home indicator's safe area less 8 (26). */
const BAR_BOTTOM = 'max(12px, env(safe-area-inset-bottom) - 8px)';
/** The capsule's top, from the screen's foot — the one source for everything that has to clear the bar. */
export const TEACHER_NAV_TOP = `calc(${BAR_HEIGHT}px + ${BAR_BOTTOM})`;
/** The shell's bottom padding: the last content ends 16 above the bar. */
export const TEACHER_NAV_SPACE = `calc(${TEACHER_NAV_TOP} + 16px)`;

// Any teacher gamified surface: /teachers/:id/<section>[/...spoke].
// `my-career` also covers its nested `journey`/`skill-badges` spokes; `notices` its read list, history, form…
const TEACHER_PATH = /^\/teachers\/([^/]+)\/(home|my-career|my-strengths|my-onboarding|my-compensation|my-training|rewards|leaderboard|career\/missions|incidents|facilities|purchases|timetable|notices|culture)(?:\/|$)/;

// Guides (How-To Guide library) — a shared admin/HR page outside
// /teachers/:id, so it carries no teacherId in its URL. Only counts as
// a teacher-app surface when tagged ?app=teacher (see App.tsx's
// isTeacherSurface); the plain admin entry point is untouched.
const TEACHER_SOP_PATH = /^\/operations\/sops(?:\/|$)/;
// Guide pages that belong to Home, not Guides: My guide ideas (+ a suggestion) and the new-guide form it opens.
const HOME_SOP_PATH = /^\/operations\/sops\/(?:my-suggestions(?:\/|$)|propose\/?$)/;

// Guides has no teacherId in its own URL — the signed-in teacher's id (saved at sign-in) tells the bar's other tabs
// where to go.
// In a View Staff App window it's the person shown there (staffAppWindow.ts).
const currentTeacherId = (): string | null => viewedStaffId() ?? readSignedInUser()?.teacherId ?? null;

/**
 * For a teacher gamified path, which bottom tab is active. Returns
 * { teacherId, activeSeg } or null when the nav should not show
 * (non-teacher route, or Guides reached outside the teacher app).
 */
export function teacherNavMatch(
  pathname: string,
  search: string = '',
): { teacherId: string; activeSeg: string } | null {
  if (TEACHER_SOP_PATH.test(pathname)) {
    if (new URLSearchParams(search).get('app') !== 'teacher') return null;
    const teacherId = currentTeacherId();
    if (!teacherId) return null;
    // My guide ideas (and suggesting a new guide from it) is opened from Home's quick actions.
    // So is resending a sent-back idea ("Make changes" there opens the edit form with ?resubmit).
    const fromHome = HOME_SOP_PATH.test(pathname) || new URLSearchParams(search).has('resubmit');
    return { teacherId, activeSeg: fromHome ? 'home' : 'sop' };
  }
  const m = pathname.match(TEACHER_PATH);
  if (!m) return null;
  const [, teacherId, section] = m;
  const from = new URLSearchParams(search).get('from');
  const activeSeg =
    section === 'timetable' ? 'timetable'
    // A published team pool opened from the board (ADR 0075) keeps Notices lit.
    : section === 'my-compensation' && from === 'notices' ? 'notices'
    // Opened from Home's quick actions and cards: Incidents, Facilities, Requests, Training, and My pay (the Pay hub
    // and its spokes — My appraisal, the pools and the annual bonus open from Home too).
    : (section === 'home' || section === 'incidents' || section === 'facilities' || section === 'purchases' || section === 'my-training' || section === 'my-compensation') ? 'home'
    // An event opened from Home's Coming up keeps Home lit (?from=home); from the board, Notices.
    : section === 'notices' ? (from === 'home' ? 'home' : 'notices')
    // The Leaderboard is a tab (user, 2026-12-16) — lit when it's the one the Ranking tab opens: the person's own, in a
    // View Staff App window the person shown, and for someone with no staff app of their own the person whose pages these
    // are (the tabs open theirs). A colleague's, or the Settings preview, lights no tab (a page you were taken to).
    : section === 'leaderboard' ? (isOwnRewardsView(teacherId, currentTeacherId() ?? teacherId, search) ? 'leaderboard' : '')
    // Everything else keeps Home lit: Rewards (a Home tile, and the bell's points notices), and
    // My Career (+ its journey / skill-badges spokes and missions, from Home's identity card).
    : 'home';
  return { teacherId, activeSeg };
}

// Rewards is not a tab: it opens from Home's "Pay & growth" tiles, so its pages keep Home lit. The Leaderboard is a tab,
// labelled "Ranking" — "Leaderboard" doesn't fit a fifth of a 360 px phone (user, 2026-12-16; UI-CONVENTIONS §5).
//
// Guides links into the shared admin SOP Library (/operations/sops),
// tagged ?app=teacher so that page keeps showing this same floating
// bar + bottom nav instead of switching to the admin Navbar — see
// TeacherTopBar.tsx's teacherSopTopBar and App.tsx's isTeacherSurface.
const TABS = [
  { seg: 'home',            label: 'Home',   icon: faHouse },
  // The timetable is what staff open every day; Pay is looked at monthly, so it's a Home tile ("My pay").
  { seg: 'timetable',       label: 'Timetable', icon: faCalendarDays },
  // Notices replaced Career (user, 2026-12-01) — Career opens from Home's identity card. Its badge counts what's unread.
  { seg: 'notices',         label: 'Notices',   icon: faThumbtack },
  { seg: 'leaderboard',     label: 'Ranking',   icon: faTrophy },
  // Every staff member has Guides, so the bar is the same for everyone (user, 2026-12-29); the server lets any staff
  // member read the guides and keep favourites (guidesReader).
  { seg: 'sop',             label: 'Guides', icon: faBookOpen, href: '/operations/sops?app=teacher' },
] as const;

// The bar's looks live in classes, not inline styles, so the reduced-motion, reduced-transparency and more-contrast
// rules at the end can replace them. Liquid Glass style (user, 2026-12-30): plain CSS glass, no refraction.
const NAV_CSS = `
  .tnav-bar {
    isolation: isolate;
    background: linear-gradient(180deg, rgba(255,255,255,.62) 0%, rgba(255,255,255,.40) 55%, rgba(255,255,255,.50) 100%);
    -webkit-backdrop-filter: blur(18px) saturate(190%) brightness(1.1); backdrop-filter: blur(18px) saturate(190%) brightness(1.1);
    border: ${GLASS_BORDER};
    box-shadow: ${GLASS_RIM_TOP}, ${GLASS_RIM_BOTTOM},
      inset 0 10px 18px -10px rgba(255,255,255,.85), inset 0 -8px 16px -10px rgba(124,58,237,.10),
      0 10px 30px rgba(46,16,101,.14), 0 1px 3px rgba(15,23,42,.08), 0 0 0 .5px rgba(15,23,42,.08);
  }
  /* The light catching the glass: a soft sheen at the leading edge, a fainter one at the trailing edge. */
  .tnav-bar::before {
    content: ""; position: absolute; inset: 0; border-radius: inherit; pointer-events: none; z-index: 0;
    background: ${GLASS_SHEEN};
  }
  /* Where content meets the bar it softens instead of showing sharp in the gap beneath it; over a plain page, nothing. */
  .tnav-edge {
    -webkit-backdrop-filter: blur(8px); backdrop-filter: blur(8px);
    -webkit-mask-image: linear-gradient(to top, #000 55%, transparent); mask-image: linear-gradient(to top, #000 55%, transparent);
  }
  .tnav-pill { z-index: 1; transition: opacity 150ms; }
  .tnav-pill--slide { transition: transform ${SLIDE_MS}ms ${EASE}, opacity 150ms; }
  /* The pill's glass — it stretches as it slides (stretchPill), on this inner layer so the outer slide stays a transition. */
  .tnav-pill > i {
    display: block; height: 100%; border-radius: 999px; background: ${PILL};
    box-shadow: inset 0 1px 0 rgba(255,255,255,.70), inset 0 0 0 .5px rgba(124,58,237,.18);
  }
  /* Vibrancy on glass: a white halo keeps labels and icons legible over whatever scrolls behind. */
  .tnav-tab {
    z-index: 2; color: ${INACTIVE}; background: transparent; -webkit-tap-highlight-color: transparent;
    text-shadow: 0 0 2px rgba(255,255,255,.95), 0 0 8px rgba(255,255,255,.9);
  }
  .tnav-tab svg { filter: drop-shadow(0 0 1.5px rgba(255,255,255,.95)) drop-shadow(0 0 6px rgba(255,255,255,.8)); }
  .tnav-tab--active { color: ${ACTIVE}; }
  .tnav-tab:focus-visible { outline: 2px solid #7c3aed; outline-offset: -2px; }
  /* Press: the icon and label dim at once on pointer-down and come back on release — a tab never moves (iOS). */
  .tnav-c { transition: opacity 150ms; }
  .tnav-tab:active .tnav-c { opacity: .6; transition: none; }
  .tnav-badge { box-shadow: 0 0 0 2px #fff; text-shadow: none; animation: tnav-badge-in 200ms ${EASE}; }
  @keyframes tnav-badge-in { from { opacity: 0; transform: scale(.6); } to { opacity: 1; transform: scale(1); } }
  @media (prefers-reduced-motion: reduce) {
    /* No sliding pill: each tab draws its own tint, cross-fading old to new (beats main.tsx's instant rule). */
    .tnav-pill { display: none; }
    .tnav-tab { transition: background-color 150ms !important; }
    .tnav-tab--active { background: ${PILL}; }
    .tnav-badge { animation: none !important; }
  }
  @media (prefers-reduced-transparency: reduce), (prefers-contrast: more) {
    .tnav-bar { background: #ffffff; -webkit-backdrop-filter: none; backdrop-filter: none; border: 1px solid #e2e8f0; }
    .tnav-bar::before { display: none; }
    .tnav-tab, .tnav-tab svg { text-shadow: none; filter: none; }
    .tnav-edge {
      background: linear-gradient(to top, ${TEACHER_PALE} 45%, rgba(245,243,255,0));
      -webkit-backdrop-filter: none; backdrop-filter: none; -webkit-mask-image: none; mask-image: none;
    }
  }
  @media (prefers-contrast: more) {
    .tnav-bar { border-color: #64748b; }
    .tnav-pill > i { background: #ede9fe; box-shadow: inset 0 0 0 1px ${ACTIVE}; }
  }
  @media (prefers-contrast: more) and (prefers-reduced-motion: reduce) {
    .tnav-tab--active { background: #ede9fe; box-shadow: inset 0 0 0 1px ${ACTIVE}; }
  }
`;

/** How far the pill's glass stretches as it slides: 6 % wider per tab it crosses, at most 16 %. */
export function pillStretch(tabsMoved: number): number {
  return Math.min(1 + 0.06 * Math.abs(tabsMoved), 1.16);
}

/**
 * Stretches the pill's glass as it slides, settling back with no overshoot. A tap mid-slide restarts it from the scale
 * it has on screen now, never from 1 (apple-design §3). Skipped under Reduce Motion (CSS can't stop a script
 * animation) and where the browser has no Web Animations.
 */
function stretchPill(glass: HTMLElement, sx: number) {
  if (typeof glass.animate !== 'function' || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
  const now = getComputedStyle(glass).transform;
  glass.getAnimations().forEach(a => a.cancel());
  glass.animate([
    { transform: now === 'none' ? 'scale(1, 1)' : now },
    { transform: `scale(${sx}, 0.94)`, offset: 0.4 },
    { transform: 'scale(1, 1)' },
  ], { duration: SLIDE_MS, easing: EASE });
}

export default function TeacherMobileNav() {
  const { isMobile } = useIsMobile();
  const { pathname, search } = useLocation();
  const navigate = useNavigate();

  const match = teacherNavMatch(pathname, search);
  // The Notices badge: unread notices and school news (BR-NB-12). Polled like the bell, and on coming back to the app.
  const unread = useQuery({ queryKey: noticeUnreadKey, queryFn: fetchUnread, enabled: isMobile && !!match, ...FRESH, refetchOnWindowFocus: 'always' });
  const noticesBadge = badgeText(unread.data?.unread ?? 0);
  const shown = isMobile && !!match;

  // The pill slides from the tab it's on to the one tapped; a CSS transition re-targets from where it is, so a second tap
  // mid-slide just turns it. No slide on the bar's first paint; with no lit tab it fades out where it is, and it fades
  // back in at the new tab rather than sliding there.
  const litIndex = TABS.findIndex(t => t.seg === match?.activeSeg);
  const lastIndex = useRef(Math.max(litIndex, 0));
  const wasLit = useRef(litIndex >= 0);
  const [painted, setPainted] = useState(false);
  useEffect(() => {
    if (!shown) { setPainted(false); return; }
    const frame = requestAnimationFrame(() => setPainted(true));
    return () => cancelAnimationFrame(frame);
  }, [shown]);
  const slide = painted && wasLit.current && litIndex >= 0;
  const pillIndex = litIndex >= 0 ? litIndex : lastIndex.current;
  useEffect(() => {
    if (litIndex >= 0) lastIndex.current = litIndex;
    wasLit.current = litIndex >= 0;
  });
  // The glass stretches with the slide, more the further it goes.
  const pillGlass = useRef<HTMLElement>(null);
  const stretchedFrom = useRef(pillIndex);
  useLayoutEffect(() => {
    const from = stretchedFrom.current;
    stretchedFrom.current = pillIndex;
    if (slide && from !== pillIndex && pillGlass.current) stretchPill(pillGlass.current, pillStretch(pillIndex - from));
  }, [pillIndex, slide]);

  if (!isMobile || !match) return null;

  const { teacherId, activeSeg } = match;
  // The tabs are always your own app — on someone else's page (their board, their rewards) too.
  const homeId = currentTeacherId() ?? teacherId;

  return (
    <>
      <style>{NAV_CSS}</style>
      {/* iOS 26 Safari colours the strip behind its toolbar from a solid fixed element at the bottom: the page's own. */}
      <SafariEdgeTint edge="bottom" colour={TEACHER_PALE} />
      <div aria-hidden className="tnav-edge" style={{
        position: 'fixed', left: 0, right: 0, bottom: 0, zIndex: 49, pointerEvents: 'none',
        height: `calc(${TEACHER_NAV_TOP} + 24px)`,
      }} />
      <nav
        aria-label="Teacher navigation"
        className="tnav-bar"
        style={{
          // A floating glass capsule over the content, clear of the home indicator; centred, at most 480 wide.
          position: 'fixed', left: 16, right: 16, bottom: BAR_BOTTOM, zIndex: 50,
          maxWidth: 480, margin: '0 auto',
          height: BAR_HEIGHT, padding: BAR_PADDING, boxSizing: 'border-box',
          display: 'flex', alignItems: 'stretch', borderRadius: 999,
          fontFamily: FONT,
        }}
      >
        <span aria-hidden className={`tnav-pill${slide ? ' tnav-pill--slide' : ''}`} style={{
          position: 'absolute', top: BAR_PADDING, bottom: BAR_PADDING, left: BAR_PADDING, boxSizing: 'border-box',
          width: `calc((100% - ${BAR_PADDING * 2}px) / ${TABS.length})`,
          transform: `translateX(calc(${pillIndex} * 100%))`, opacity: litIndex >= 0 ? 1 : 0,
        }}><i ref={pillGlass} /></span>
        {TABS.map(t => {
          const active = t.seg === activeSeg;
          return (
            <button
              key={t.seg}
              type="button"
              aria-current={active ? 'page' : undefined}
              aria-label={t.seg === 'notices' && noticesBadge ? `Notices, ${unread.data?.unread} unread` : undefined}
              // Tapping the tab you're on again goes back to its home position (iOS): Timetable opens at now again.
              onClick={() => navigate('href' in t ? t.href : `/teachers/${homeId}/${t.seg}`, active ? { state: { focusNow: Date.now() } } : undefined)}
              className={`tnav-tab${active ? ' tnav-tab--active' : ''}`}
              style={{
                // Above the pill (positioned, later in the page).
                position: 'relative',
                flex: 1,
                // minWidth:0 stops a long label from forcing its tab wider than an equal fifth.
                minWidth: 0,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 4,
                border: 'none',
                borderRadius: 999,
                cursor: 'pointer',
                fontFamily: 'inherit',
              }}
            >
              <span className="tnav-c" style={{ position: 'relative', display: 'inline-flex' }}>
                <FontAwesomeIcon icon={t.icon} style={{ fontSize: 20 }} />
                {t.seg === 'notices' && noticesBadge && (
                  <span aria-hidden className="tnav-badge" style={{
                    position: 'absolute', top: -6, right: -10, minWidth: 18, height: 18, padding: '0 5px', boxSizing: 'border-box', borderRadius: 999,
                    background: '#dc2626', color: '#fff', fontSize: 11, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center',
                    fontVariantNumeric: 'tabular-nums',
                  }}>{noticesBadge}</span>
                )}
              </span>
              {/* Constant weight — an active 700→800 bump widens long labels and resizes the tabs. Active is carried by
                  colour, the violet pill and aria-current. */}
              <span className="tnav-c" style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.01em', lineHeight: 1.1, whiteSpace: 'nowrap' }}>
                {t.label}
              </span>
            </button>
          );
        })}
      </nav>
    </>
  );
}
