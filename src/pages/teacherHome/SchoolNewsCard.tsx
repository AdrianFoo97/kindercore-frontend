import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { useQuery } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faXmark } from '@fortawesome/free-solid-svg-icons';
import { Link } from 'react-router-dom';
import { SCHOOL_NEWS_KEY, fetchSchoolNews } from '../../api/schoolNews.js';
import WelcomeTile from '../staffNotices/WelcomeTile.js';
import NewsBody from '../staffNotices/NewsBody.js';
import { categoryTone } from '../staffNotices/CategoryTile.js';
import { CALM } from '../../api/refresh.js';
import { useOthersStaffApp } from '../../hooks/useOthersStaffApp.js';
import { STAFF } from '../../components/common/staffTheme.js';

// Home → "School news", a compact banner above Next class (user, 2026-12-24): a new child is joining — for everyone to celebrate.
// Shows the newest post from the last 3 days only; × hides it for this person on this device (others still see it).
// Only the class (never the child's name; the start date is stripped — user, 2026-12-24). Hiding a post for everyone is on the Notices board. "See all" opens the Notices tab on New students,
// which shows every post still showing (and counts it seen there — not here, BR-NB-39).
// Dressed as a welcome (UI-CONVENTIONS §5): the card tinted in the New students colour, each tile wearing a heart. Home
// doesn't know what's been read, so the heart doesn't pop here (only on the board's unread rows). The warm Home
// (2026-12-30): radius 20, the 44 tile, the title in Plum and the text in Dusk; still tinted in the category's colour (AC-NB-77).

const C = { strong: STAFF.plum, text: STAFF.dusk, accent: STAFF.violet };
/** If the New students category is ever missing: the staff app's violet and the children icon. */
const FALLBACK = { color: C.accent, icon: 'faChildren' };

const DAY_MS = 24 * 60 * 60 * 1000;
/** News older than this leaves Home (it stays on the Notices board). */
const SHOW_DAYS = 3;
const dismissKey = (teacherId: string) => `kc.homeNewsDismissed.${teacherId}`;
function readDismissed(teacherId: string): string[] {
  try { const v = JSON.parse(localStorage.getItem(dismissKey(teacherId)) ?? '[]'); return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []; } catch { return []; }
}
function saveDismissed(teacherId: string, ids: string[]): void {
  try { localStorage.setItem(dismissKey(teacherId), JSON.stringify(ids.slice(-50))); } catch { /* not remembered — hidden for this visit only */ }
}

export function SchoolNewsCard({ teacherId, noticesHref }: { teacherId: string; noticesHref?: string }) {
  const { data: posts = [] } = useQuery({ queryKey: SCHOOL_NEWS_KEY, queryFn: fetchSchoolNews, retry: false, ...CALM });
  const [dismissed, setDismissed] = useState<string[]>(() => readDismissed(teacherId));
  /** × was pressed: the banner fades out, then leaves the layout. */
  const [leaving, setLeaving] = useState(false);
  const sectionRef = useRef<HTMLElement>(null);
  // The fade-out's timer — cleared if Home goes away mid-fade, so nothing updates a card that's gone.
  const fadeTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(fadeTimer.current), []);
  // Dismissing is the person's own choice on their device — not something to do in their app for them (View Staff App).
  const othersApp = useOthersStaffApp(teacherId);
  const recent = posts
    .filter(p => Date.now() - new Date(p.postedAt).getTime() < SHOW_DAYS * DAY_MS && !dismissed.includes(p.id))
    .sort((a, b) => b.postedAt.localeCompare(a.postedAt));
  if (recent.length === 0) return null;
  const p = recent[0];
  const look = p.category ?? FALLBACK;
  const tone = categoryTone(look.color);
  // Remembered at once; the banner fades (150 ms — none with Reduce Motion), then goes. When it was the last post, focus
  // moves on to the next section's heading rather than being lost to the page; with another post, × stays where it was.
  const dismiss = () => {
    if (leaving) return;
    const next = [...dismissed, p.id];
    saveDismissed(teacherId, next);
    setLeaving(true);
    const lastOne = recent.length === 1;
    fadeTimer.current = window.setTimeout(() => {
      const heading = lastOne ? nextHeading(sectionRef.current) : null;
      setLeaving(false);
      setDismissed(next);
      heading?.focus();
    }, prefersReducedMotion() ? 0 : FADE_OUT_MS);
  };

  const text = (
    <>
      <span style={{ display: 'block', fontSize: 14, fontWeight: 800, color: C.strong, lineHeight: 1.3, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{p.title}</span>
      <span style={{ display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden', marginTop: 2, fontSize: 13, color: C.text, lineHeight: 1.4 }}>
        <NewsBody body={withoutStartDate(p.body)} />
      </span>
    </>
  );

  return (
    // It arrives after the page, so it fades in (no slide, no reserved slot); × fades it out — untappable while it goes.
    // It sits 16 under the identity card, closer than the 28 between sections: it belongs to the top of Home.
    <section ref={sectionRef} aria-label="School news" className={leaving ? undefined : 'kc-fade-in'} style={{
      marginTop: -12, marginBottom: 28, opacity: leaving ? 0 : 1, transition: `opacity ${FADE_OUT_MS}ms ease-out`,
      pointerEvents: leaving ? 'none' : undefined,
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, minHeight: 72, boxSizing: 'border-box', padding: '12px 4px 12px 12px', background: tone.tint, border: `1px solid ${tone.tintBorder}`, borderRadius: 20 }}>
        <WelcomeTile color={look.color} icon={look.icon} size={44} />
        {noticesHref ? (
          <Link to={seeAllHref(noticesHref, p.category?.id)} aria-label={`${p.title}. Open school news`} className="kc-press-row"
            style={{ flex: 1, minWidth: 0, textDecoration: 'none', color: 'inherit' }}>
            {text}
          </Link>
        ) : (
          <div style={{ flex: 1, minWidth: 0 }}>{text}</div>
        )}
        {!othersApp && (
          <button type="button" onClick={dismiss} aria-label="Dismiss this news" title="Dismiss" className="kc-press-circle" style={X_BUTTON}>
            {/* Pressed, a faint 36 circle shows behind the glyph (the shared kit's `kc-press-circle`, main.tsx). */}
            <span className="kc-press-circle-dot" style={X_DOT}><FontAwesomeIcon icon={faXmark} /></span>
          </button>
        )}
      </div>
    </section>
  );
}

/** How long × takes to fade the banner out before it leaves the layout. */
const FADE_OUT_MS = 150;
const X_BUTTON: CSSProperties = {
  width: 44, height: 44, flexShrink: 0, padding: 0, display: 'flex', alignItems: 'center', justifyContent: 'center',
  border: 'none', background: 'none', color: STAFF.dusk, cursor: 'pointer', borderRadius: 12, fontSize: 16, WebkitTapHighlightColor: 'transparent',
};
const X_DOT: CSSProperties = { width: 36, height: 36, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center' };

const prefersReducedMotion = (): boolean => window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches ?? false;

/** The first section heading after the banner (Home's cards are its siblings) — `SectionHeader` makes them focusable. */
function nextHeading(from: HTMLElement | null): HTMLElement | null {
  for (let el = from?.nextElementSibling; el; el = el.nextElementSibling) {
    const h = el.matches('h2') ? el : el.querySelector('h2');
    if (h instanceof HTMLElement) return h;
  }
  return null;
}

/** Home leaves out the start date ("Starts Wed 23 Dec. ") — the month's total is what celebrates (user, 2026-12-24).
 *  The Notices board keeps the full text. Falls back to the whole body if nothing else is left. */
export function withoutStartDate(body: string): string {
  const rest = body.replace(/^Start(?:s|ed) [^.]*\.\s*/, '');
  return rest.trim() === '' ? body : rest;
}

/** "See all": the board filtered to New students (Home shows only the newest post) — the plain board when there's no category. */
function seeAllHref(noticesHref: string, categoryId: string | undefined): string {
  return categoryId ? `${noticesHref}?category=${encodeURIComponent(categoryId)}` : noticesHref;
}
