import { useState, type CSSProperties } from 'react';
import { useQuery } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faXmark } from '@fortawesome/free-solid-svg-icons';
import { Link } from 'react-router-dom';
import { SCHOOL_NEWS_KEY, fetchSchoolNews } from '../../api/schoolNews.js';
import WelcomeTile, { ON_TINT } from '../staffNotices/WelcomeTile.js';
import NewsBody from '../staffNotices/NewsBody.js';
import { categoryTone } from '../staffNotices/CategoryTile.js';
import { CALM } from '../../api/refresh.js';
import { useOthersStaffApp } from '../../hooks/useOthersStaffApp.js';

// Home → "School news", a compact banner above Next class (user, 2026-12-24): a new child is joining — for everyone to celebrate.
// Shows the newest post from the last 3 days only; × hides it for this person on this device (others still see it).
// Only the class (never the child's name; the start date is stripped — user, 2026-12-24). Hiding a post for everyone is on the Notices board. "See all" opens the Notices tab on New students,
// which shows every post still showing (and counts it seen there — not here, BR-NB-39).
// Dressed as a welcome (UI-CONVENTIONS §5): the card tinted in the New students colour, each tile wearing a heart. Home
// doesn't know what's been read, so the heart doesn't pop here (only on the board's unread rows).

const C = { strong: '#0f172a', text: '#334155', accent: '#7c3aed' };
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
  // Dismissing is the person's own choice on their device — not something to do in their app for them (View Staff App).
  const othersApp = useOthersStaffApp(teacherId);
  const recent = posts
    .filter(p => Date.now() - new Date(p.postedAt).getTime() < SHOW_DAYS * DAY_MS && !dismissed.includes(p.id))
    .sort((a, b) => b.postedAt.localeCompare(a.postedAt));
  if (recent.length === 0) return null;
  const p = recent[0];
  const look = p.category ?? FALLBACK;
  const tone = categoryTone(look.color);
  const dismiss = () => { const next = [...dismissed, p.id]; setDismissed(next); saveDismissed(teacherId, next); };
  const iconBtn: CSSProperties = {
    width: 44, height: 44, flexShrink: 0, margin: '-8px -10px -8px -4px', display: 'flex', alignItems: 'center', justifyContent: 'center',
    border: 'none', background: 'none', color: ON_TINT, cursor: 'pointer', borderRadius: 12, fontSize: 15,
  };

  const text = (
    <>
      <span style={{ display: 'block', fontSize: 14, fontWeight: 800, color: C.strong, lineHeight: 1.3, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{p.title}</span>
      <span style={{ display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden', marginTop: 2, fontSize: 13, color: C.text, lineHeight: 1.35 }}>
        <NewsBody body={withoutStartDate(p.body)} />
      </span>
    </>
  );

  return (
    <section aria-label="School news" style={{ marginBottom: 16 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '8px 12px', background: tone.tint, border: `1px solid ${tone.tintBorder}`, borderRadius: 16 }}>
        <WelcomeTile color={look.color} icon={look.icon} size={36} />
        {noticesHref ? (
          <Link to={seeAllHref(noticesHref, p.category?.id)} aria-label={`${p.title}. Open school news`}
            style={{ flex: 1, minWidth: 0, textDecoration: 'none', color: 'inherit' }}>
            {text}
          </Link>
        ) : (
          <div style={{ flex: 1, minWidth: 0 }}>{text}</div>
        )}
        {!othersApp && (
          <button type="button" onClick={dismiss} aria-label="Dismiss this news" title="Dismiss" style={iconBtn}>
            <FontAwesomeIcon icon={faXmark} />
          </button>
        )}
      </div>
    </section>
  );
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
