import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faEyeSlash } from '@fortawesome/free-solid-svg-icons';
import { SCHOOL_NEWS_KEY, fetchSchoolNews, hideSchoolNews, type SchoolNewsPost } from '../../api/schoolNews.js';
import { usePermissions } from '../../hooks/usePermissions.js';
import { MODULES } from '../../constants/authModules.js';
import ConfirmDialog from '../../components/common/ConfirmDialog.js';
import { useToast } from '../../components/common/Toast.js';
import { STAFF_NOTICES_KEY } from '../../api/staffNotices.js';
import WelcomeTile, { ON_TINT } from '../staffNotices/WelcomeTile.js';
import NewsBody from '../staffNotices/NewsBody.js';
import { categoryTone } from '../staffNotices/CategoryTile.js';
import { CALM } from '../../api/refresh.js';

// Home → "School news": a new child is joining — for everyone to celebrate.
// Only the class and start date (never the child's name). Hidden when there's
// nothing recent. Whoever runs enrolment (Students) can hide a post for everyone. "See all" opens the Notices tab on New students,
// which shows every post still showing (and counts it seen there — not here, BR-NB-39).
// Dressed as a welcome (UI-CONVENTIONS §5): the card tinted in the New students colour, each tile wearing a heart. Home
// doesn't know what's been read, so the heart doesn't pop here (only on the board's unread rows).

const C = { strong: '#0f172a', text: '#334155', accent: '#7c3aed' };
/** If the New students category is ever missing: the staff app's violet and the children icon. */
const FALLBACK = { color: C.accent, icon: 'faChildren' };

const ago = (iso: string): string => {
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / (24 * 60 * 60 * 1000));
  return days <= 0 ? 'Today' : days === 1 ? 'Yesterday' : `${days} days ago`;
};

export function SchoolNewsCard({ sectionLabelStyle, noticesHref }: { sectionLabelStyle: React.CSSProperties; noticesHref?: string }) {
  const qc = useQueryClient();
  const { showToast } = useToast();
  const { hasModule } = usePermissions();
  const canHide = hasModule(MODULES.STUDENTS);
  const { data: posts = [] } = useQuery({ queryKey: SCHOOL_NEWS_KEY, queryFn: fetchSchoolNews, retry: false, ...CALM });
  const [hiding, setHiding] = useState<SchoolNewsPost | null>(null);
  const hide = useMutation({
    mutationFn: (p: SchoolNewsPost) => hideSchoolNews(p.id),
    onSuccess: () => { setHiding(null); void qc.invalidateQueries({ queryKey: SCHOOL_NEWS_KEY }); void qc.invalidateQueries({ queryKey: STAFF_NOTICES_KEY }); showToast('Hidden for everyone'); },
    onError: (e: Error) => showToast(e.message || 'Couldn’t hide it', 'error'),
  });
  if (posts.length === 0) return null;
  // Every post is in the one built-in category, so the card takes its colour from the first.
  const look = posts[0].category ?? FALLBACK;
  const tone = categoryTone(look.color);

  return (
    <>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <h2 style={sectionLabelStyle}>School news</h2>
        {noticesHref && (
          <Link to={seeAllHref(noticesHref, posts[0]?.category?.id)} style={{ display: 'inline-flex', alignItems: 'center', minHeight: 44, padding: '0 4px', marginTop: -14, fontSize: 13, fontWeight: 700, color: C.accent, textDecoration: 'none' }}>See all</Link>
        )}
      </div>
      <ul style={{ listStyle: 'none', margin: '0 0 24px', padding: 0, background: tone.tint, border: `1px solid ${tone.tintBorder}`, borderRadius: 16, overflow: 'hidden' }}>
        {posts.map((p, i) => (
          <li key={p.id} style={{ display: 'flex', alignItems: 'flex-start', gap: 12, padding: '16px 8px 16px 16px', borderTop: i ? `1px solid ${tone.tintBorder}` : 'none' }}>
            <WelcomeTile color={look.color} icon={look.icon} size={44} />
            <span style={{ flex: 1, minWidth: 0 }}>
              <span style={{ display: 'block', fontSize: 15, fontWeight: 800, color: C.strong, lineHeight: 1.35 }}>{p.title}</span>
              <span style={{ display: 'block', marginTop: 4, fontSize: 14, color: C.text, lineHeight: 1.45 }}><NewsBody body={p.body} /></span>
              <span style={{ display: 'block', marginTop: 4, fontSize: 12, fontWeight: 700, color: ON_TINT }}>{ago(p.postedAt)}</span>
            </span>
            {canHide && (
              <button type="button" onClick={() => setHiding(p)} aria-label="Hide this news for everyone" title="Hide for everyone" style={{
                width: 44, height: 44, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center',
                border: 'none', background: 'none', color: ON_TINT, cursor: 'pointer', borderRadius: 12, fontSize: 14,
              }}>
                <FontAwesomeIcon icon={faEyeSlash} />
              </button>
            )}
          </li>
        ))}
      </ul>
      {hiding && (
        <ConfirmDialog title="Hide this news for everyone?" message="It comes off Home and Notices for every staff member." confirmLabel="Hide" destructive
          loading={hide.isPending} onConfirm={() => hide.mutate(hiding)} onCancel={() => setHiding(null)} />
      )}
    </>
  );
}

/** "See all": the board filtered to New students (Home shows only the newest post) — the plain board when there's no category. */
function seeAllHref(noticesHref: string, categoryId: string | undefined): string {
  return categoryId ? `${noticesHref}?category=${encodeURIComponent(categoryId)}` : noticesHref;
}
