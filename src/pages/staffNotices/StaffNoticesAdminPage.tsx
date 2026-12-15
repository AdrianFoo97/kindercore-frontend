import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faArrowLeft, faChevronDown, faChevronRight, faCircleExclamation, faPlus, faThumbtack } from '@fortawesome/free-solid-svg-icons';
import { fetchSettings } from '../../api/settings.js';
import { fetchDepartments } from '../../api/salary.js';
import { fetchManagedNotices, manageNoticesKey, type ManagedNotice, type NoticeDeletion } from '../../api/staffNotices.js';
import { fetchNoticeCategories, noticeCategoriesKey, type NoticeCategoryTag } from '../../api/staffNoticeCategories.js';
import LoadingSpinner from '../../components/common/LoadingSpinner.js';
import SegmentedControl from '../../components/common/SegmentedControl.js';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import { branchesFrom } from '../branches/useBranch.js';
import CategoryTile from './CategoryTile.js';
import { ADMIN_THEME as T, StateCard, cardStyle } from './NoticeParts.js';
import { audienceLabel, dateLabel, emptyViewInCategory, whenLabel } from './noticeDisplay.js';
import { CALM } from '../../api/refresh.js';

// HRMS → Employee Relations → Staff notices (design spec G): every notice by state — Current, Drafts, Past, Withdrawn —
// with the records of deleted ones a quiet row at the end (an audit view, rarely opened). On a phone the four views are
// a dropdown (five labels don't fit a segmented control). Only for those with "Post staff notices" (the route checks).
// A category filter beside the views (one at a time; the views' counts follow it) — e.g. to see how much lands in General.

type Tab = 'current' | 'drafts' | 'past' | 'withdrawn' | 'deleted';
const VIEWS: { key: Exclude<Tab, 'deleted'>; label: string }[] = [
  { key: 'current', label: 'Current' }, { key: 'drafts', label: 'Drafts' }, { key: 'past', label: 'Past' }, { key: 'withdrawn', label: 'Withdrawn' },
];
const inTab = (n: ManagedNotice, tab: Tab) =>
  tab === 'drafts' ? n.status === 'DRAFT' : tab === 'withdrawn' ? n.status === 'WITHDRAWN'
    : n.status === 'POSTED' && (tab === 'current' ? n.current : !n.current);
const EMPTY: Record<Tab, string> = {
  current: 'No current notices.', drafts: 'No drafts.', past: 'No past notices.', withdrawn: 'No withdrawn notices.', deleted: 'No deleted notices.',
};
const openPath = (n: ManagedNotice) => (n.status === 'DRAFT' ? `/hr/staff-notices/${n.id}/edit` : `/hr/staff-notices/${n.id}`);

export default function StaffNoticesAdminPage() {
  const navigate = useNavigate();
  const { isMobile } = useIsMobile();
  const [tab, setTab] = useState<Tab>('current');
  const [categoryId, setCategoryId] = useState('');
  const categories = useQuery({ queryKey: noticeCategoriesKey, queryFn: fetchNoticeCategories });
  // New students holds only school news — never a notice here.
  const pickable = (categories.data?.categories ?? []).filter(c => c.builtIn !== 'SCHOOL_NEWS');
  const q = useQuery({ queryKey: manageNoticesKey, queryFn: fetchManagedNotices, ...CALM, refetchOnWindowFocus: 'always' });
  const settings = useQuery({ queryKey: ['settings'], queryFn: fetchSettings });
  const departments = useQuery({ queryKey: ['departments'], queryFn: fetchDepartments });
  const branches = branchesFrom(settings.data as Record<string, unknown> | undefined);
  const forLabel = (n: ManagedNotice) => audienceLabel(n.audience, id => branches.find(b => b.id === id)?.name, id => departments.data?.find(d => d.departmentId === id)?.name);
  // A category deleted meanwhile (another tab) counts as no filter.
  const active = pickable.find(c => c.id === categoryId);
  const notices = (q.data?.notices ?? []).filter(n => !active || n.category.id === active.id);
  const shown = notices.filter(n => inTab(n, tab));
  const count = (k: Tab) => (k === 'deleted' ? q.data?.deletions.length ?? 0 : notices.filter(n => inTab(n, k)).length);
  const label = (v: { key: Tab; label: string }) => (count(v.key) ? `${v.label} (${count(v.key)})` : v.label);
  const newNotice = () => navigate('/hr/staff-notices/new');

  return (
    <div style={{ padding: isMobile ? '20px 16px 40px' : '24px 32px 48px', minHeight: '100vh', background: '#f8fafc' }}>
      <div style={{ maxWidth: 900, margin: '0 auto' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16 }}>
          <h1 style={{ flex: 1, margin: 0, fontSize: 24, fontWeight: 800, color: T.strong }}>Staff notices</h1>
          <button type="button" onClick={newNotice} style={{
            display: 'inline-flex', alignItems: 'center', gap: 8, minHeight: 36, padding: '0 14px', border: 'none', borderRadius: 8,
            background: T.accent, color: '#fff', fontSize: 13, fontWeight: 700, cursor: 'pointer',
          }}><FontAwesomeIcon icon={faPlus} style={{ fontSize: 11 }} /> New notice</button>
        </div>
        {tab === 'deleted' ? (
          <button type="button" onClick={() => setTab('current')} style={{ minHeight: 36, padding: 0, marginBottom: 12, border: 'none', background: 'transparent', color: T.accent, fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>
            <FontAwesomeIcon icon={faArrowLeft} style={{ marginRight: 6 }} />All notices
          </button>
        ) : isMobile ? (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
          <label style={{ position: 'relative', display: 'inline-flex', alignItems: 'center' }}>
            <select aria-label="Which notices" value={tab} onChange={e => setTab(e.target.value as Tab)} style={{
              appearance: 'none', minHeight: 44, padding: '0 34px 0 14px', borderRadius: 999, border: `1px solid ${T.border}`, background: '#fff',
              fontSize: 14, fontWeight: 700, color: T.text, fontFamily: 'inherit',
            }}>
              {VIEWS.map(v => <option key={v.key} value={v.key}>{label(v)}</option>)}
            </select>
            <FontAwesomeIcon icon={faChevronDown} aria-hidden style={{ position: 'absolute', right: 14, fontSize: 11, color: T.muted, pointerEvents: 'none' }} />
          </label>
          {pickable.length > 0 && <CategoryPick categories={pickable} value={active?.id ?? ''} onChange={setCategoryId} mobile />}
          </div>
        ) : (
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16 }}>
            <div style={{ flex: 1, maxWidth: 560 }}>
              <SegmentedControl<Tab> ariaLabel="Which notices" accent={T.accent} value={tab} onChange={setTab}
                segments={VIEWS.map(v => ({ key: v.key, label: v.label, count: q.data && count(v.key) ? count(v.key) : undefined }))} />
            </div>
            {pickable.length > 0 && <CategoryPick categories={pickable} value={active?.id ?? ''} onChange={setCategoryId} />}
          </div>
        )}
        {q.isPending ? <LoadingSpinner />
          : q.isError ? <StateCard t={T} title="Couldn’t load notices." action={{ label: 'Retry', onClick: () => void q.refetch() }} />
          : tab === 'deleted' ? <Deleted rows={q.data.deletions} mobile={isMobile} />
          : shown.length === 0 && active ? <StateCard t={T} title={emptyViewInCategory(tab, active.name)} action={{ label: 'Show all categories', onClick: () => setCategoryId('') }} />
          : shown.length === 0 ? <StateCard t={T} title={EMPTY[tab]} action={tab === 'current' ? { label: 'New notice', onClick: newNotice } : undefined} />
          : isMobile ? (
            <div style={cardStyle(T)}>
              {shown.map((n, i) => (
                <Link key={n.id} to={openPath(n)} style={{
                  display: 'flex', alignItems: 'center', gap: 8, padding: '12px 14px', minHeight: 44, textDecoration: 'none', color: 'inherit',
                  borderTop: i ? `1px solid ${T.border}` : 'none',
                }}>
                  <CategoryTile color={n.category.color} icon={n.category.icon} />
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <span style={{ display: 'block', fontSize: 14, fontWeight: 700, color: T.strong }}>{n.title}</span>
                    <span style={{ display: 'block', fontSize: 12, color: T.muted, marginTop: 2 }}>{n.category.name} · {forLabel(n)}{n.status === 'DRAFT' ? '' : ` · ${readLabel(n)}`}</span>
                  </span>
                  <FontAwesomeIcon icon={faChevronRight} aria-hidden style={{ fontSize: 12, color: '#94a3b8' }} />
                </Link>
              ))}
            </div>
          ) : (
            <div style={{ ...cardStyle(T), overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                <thead>
                  <tr style={{ textAlign: 'left', color: T.muted, fontSize: 12 }}>
                    {columns(tab).map(c => <th key={c} style={{ padding: '10px 14px', fontWeight: 700, borderBottom: `1px solid ${T.border}` }}>{c}</th>)}
                    <th style={{ width: 28, borderBottom: `1px solid ${T.border}` }} />
                  </tr>
                </thead>
                <tbody>
                  {shown.map(n => (
                    // The title is the link (keyboard and screen readers); a click anywhere on the row does the same.
                    <tr key={n.id} className="row-hover" onClick={() => navigate(openPath(n))} style={{ cursor: 'pointer', borderTop: `1px solid ${T.border}` }}>
                      <td style={cell}>
                        <span style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
                          <CategoryTile color={n.category.color} icon={n.category.icon} />
                          <span style={{ minWidth: 0 }}>
                            <Link to={openPath(n)} onClick={e => e.stopPropagation()} style={{ fontWeight: 700, color: T.strong, textDecoration: 'none' }}>{n.title}</Link>
                            {n.pinned && <span style={{ marginLeft: 8, fontSize: 12, color: T.muted }}><FontAwesomeIcon icon={faThumbtack} style={{ fontSize: 10 }} /> Pinned</span>}
                            <span style={{ display: 'block', fontSize: 12, color: T.muted, marginTop: 2 }}>{n.category.name}</span>
                          </span>
                        </span>
                      </td>
                      <td style={cell}>{forLabel(n) === 'No staff match'
                        ? <span style={{ color: '#b45309' }}><FontAwesomeIcon icon={faCircleExclamation} /> No staff match</span> : forLabel(n)}</td>
                      {tab === 'drafts' ? <td style={cell}>{whenLabel(n.updatedAt)}{n.updatedByName ? ` · ${n.updatedByName}` : ''}</td>
                        : tab === 'withdrawn' ? <td style={cell}>{n.withdrawnAt ? whenLabel(n.withdrawnAt) : ''}{n.updatedByName ? ` · ${n.updatedByName}` : ''}</td>
                        : <td style={cell}>{n.postedAt ? whenLabel(n.postedAt) : ''}{n.postedByName ? ` · ${n.postedByName}` : ''}</td>}
                      {tab !== 'drafts' && <td style={{ ...cell, fontVariantNumeric: 'tabular-nums' }}>{readLabel(n)}</td>}
                      {tab !== 'withdrawn' && <td style={cell}>{n.showUntil ? dateLabel(n.showUntil) : 'No end'}</td>}
                      <td style={{ ...cell, color: '#94a3b8' }}><FontAwesomeIcon icon={faChevronRight} aria-hidden style={{ fontSize: 11 }} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        {tab !== 'deleted' && count('deleted') > 0 && (
          <button type="button" onClick={() => setTab('deleted')} style={{
            display: 'flex', alignItems: 'center', gap: 8, width: '100%', minHeight: 44, marginTop: 16, padding: '0 14px', border: `1px solid ${T.border}`,
            borderRadius: T.radius, background: '#fff', color: T.text, fontSize: 13, fontWeight: 600, cursor: 'pointer', textAlign: 'left',
          }}>
            <span style={{ flex: 1 }}>Deleted notices</span>
            <span style={{ color: T.muted, fontVariantNumeric: 'tabular-nums' }}>{count('deleted')}</span>
            <FontAwesomeIcon icon={faChevronRight} aria-hidden style={{ fontSize: 11, color: '#94a3b8' }} />
          </button>
        )}
      </div>
      <style>{'.row-hover:hover { background: #f8fafc; }'}</style>
    </div>
  );
}

const cell: React.CSSProperties = { padding: '10px 14px', color: '#334155', verticalAlign: 'top' };
const readLabel = (n: ManagedNotice) => (n.asksConfirm ? `${n.counts.confirmed} of ${n.counts.total} confirmed` : `${n.counts.seen} of ${n.counts.total} seen`);
function columns(tab: Tab): string[] {
  if (tab === 'drafts') return ['Notice', 'For', 'Last edited', 'Until'];
  if (tab === 'withdrawn') return ['Notice', 'For', 'Withdrawn', 'Read'];
  return ['Notice', 'For', 'Posted', 'Read', tab === 'past' ? 'Ended' : 'Until'];
}

/** "All categories ▾" — hugs its text (the select lies invisibly over the pill, as BranchPicker). */
function CategoryPick({ categories, value, onChange, mobile = false }: {
  categories: NoticeCategoryTag[]; value: string; onChange: (id: string) => void; mobile?: boolean;
}) {
  const chosen = categories.find(c => c.id === value);
  const name = chosen?.name;
  return (
    <label className="frame" title="Category" style={{
      position: 'relative', display: 'inline-flex', alignItems: 'center', gap: 8, minWidth: 0, maxWidth: 260, minHeight: mobile ? 44 : 36,
      padding: '0 12px', boxSizing: 'border-box', borderRadius: 999, border: `1px solid ${value ? T.accent : T.border}`,
      background: value ? T.soft : '#fff', color: value ? T.accent : '#475569', fontSize: 13, fontWeight: value ? 700 : 600, cursor: 'pointer',
    }}>
      {chosen && <CategoryTile color={chosen.color} icon={chosen.icon} size={20} />}
      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{name ?? 'All categories'}</span>
      <FontAwesomeIcon icon={faChevronDown} aria-hidden style={{ fontSize: 10, flexShrink: 0 }} />
      <select className="in-frame" aria-label="Category" value={value} onChange={e => onChange(e.target.value)}
        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', margin: 0, opacity: 0, appearance: 'none', WebkitAppearance: 'none', cursor: 'pointer', fontSize: 16 }}>
        <option value="">All categories</option>
        {categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
      </select>
    </label>
  );
}

function Deleted({ rows, mobile }: { rows: NoticeDeletion[]; mobile: boolean }) {
  if (!rows.length) return <StateCard t={T} title="No deleted notices." />;
  return (
    <div style={{ ...cardStyle(T), overflowX: 'auto' }}>
      {rows.map((d, i) => (
        <div key={d.id} style={{ display: 'flex', flexDirection: mobile ? 'column' : 'row', gap: mobile ? 2 : 16, padding: '10px 14px', borderTop: i ? `1px solid ${T.border}` : 'none', fontSize: 13, color: '#334155' }}>
          <span style={{ flex: 2, fontWeight: 700 }}>{d.title}</span>
          <span style={{ flex: 1 }}>Posted {d.postedAt ? whenLabel(d.postedAt) : ''}{d.postedByName ? ` · ${d.postedByName}` : ''}</span>
          <span style={{ flex: 1 }}>Deleted {whenLabel(d.deletedAt)} · {d.deletedByName}</span>
          <span style={{ flex: 1, fontVariantNumeric: 'tabular-nums' }}>{d.asksConfirm ? `${d.confirmedCount} of ${d.audienceCount} confirmed` : `${d.seenCount} of ${d.audienceCount} seen`}</span>
        </div>
      ))}
    </div>
  );
}
