import { useState, useRef } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { fetchSettings, patchSetting } from '../api/settings.js';
import { VISION_BANNER_SETTING, visionBannerIdOf } from '../api/visionBanner.js';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faPen, faXmark, faPlus, faLocationDot, faArrowUpRightFromSquare, faClock, faGripVertical } from '@fortawesome/free-solid-svg-icons';
import type { CompanyBranch, CoreValue, Settings } from '../types/index.js';
import { readCoreValues } from '../utils/coreValues.js';
import { missionsOf, visionOf, type Mission, type Vision } from '../utils/companyProfile.js';
import { withMapsLink } from '../utils/mapsLink.js';
import { isSafeExternalUrl } from '../utils/externalLink.js';
import { useIsMobile } from '../hooks/useIsMobile.js';
import { useToast } from '../components/common/Toast.js';
import SegmentedControl from '../components/common/SegmentedControl.js';
import BranchFormModal from './branches/BranchFormModal.js';
import { branchChanged } from './branches/branchForm.js';
import { NO_HOURS_TEXT, formatOpeningHours } from './branches/branchHours.js';
import LoadingSpinner from '../components/common/LoadingSpinner.js';
import { ViewOnlyChip, rs, secondaryButton, st } from './company/companyParts.js';
import VisionBanner from './company/VisionBanner.js';
import MissionsCard from './company/MissionsCard.js';
import CoreValuesCard from './company/CoreValuesCard.js';

// ── Branches — each with a name, an address and its opening hours ──────────
// Read-only rows + pencil; adding and editing happen in BranchFormModal (UI-CONVENTIONS §5). The list saves as one
// (Cancel / Save) — Add / Done in the pop-up only changes it on screen (BR-BRANCH-11).

function BranchListEditor({ items, isAdmin, onSaved }: {
  items: CompanyBranch[]; isAdmin: boolean; onSaved: () => void;
}) {
  const { isMobile } = useIsMobile();
  const { showToast } = useToast();
  // Every branch carries a Google Maps link made from its address — branches
  // saved before links existed get one here and keep it on the next save.
  /** The list as last saved — what Cancel puts back. */
  const [base, setBase] = useState<CompanyBranch[]>(() => items.map(withMapsLink));
  const [list, setList] = useState<CompanyBranch[]>(base);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [dirty, setDirty] = useState(false);
  const [dragOver, setDragOver] = useState<number | null>(null);
  const dragIdx = useRef<number | null>(null);
  /** The open pop-up: idx null = a new branch. */
  const [form, setForm] = useState<null | { idx: number | null }>(null);

  const mark = () => setDirty(true);
  const reset = () => { setList(base); setDirty(false); setError(''); };

  const handleDragStart = (idx: number) => { dragIdx.current = idx; };
  const handleDragOver = (e: React.DragEvent, idx: number) => { e.preventDefault(); setDragOver(idx); };
  const handleDrop = (targetIdx: number) => {
    const from = dragIdx.current;
    if (from === null || from === targetIdx) { setDragOver(null); return; }
    setList(prev => {
      const next = [...prev];
      const [moved] = next.splice(from, 1);
      next.splice(targetIdx, 0, moved);
      return next;
    });
    dragIdx.current = null; setDragOver(null); mark();
  };

  const apply = (idx: number | null, branch: CompanyBranch) => {
    if (!branchChanged(idx === null ? null : list[idx], branch)) return; // Done with nothing changed: no Save bar
    setList(prev => (idx === null ? [...prev, branch] : prev.map((b, i) => (i === idx ? branch : b)))); // an edit keeps its id — its classes stay with it
    mark();
  };
  const removeBranch = (idx: number) => { setList(prev => prev.filter((_, i) => i !== idx)); mark(); };

  const handleSave = async () => {
    setSaving(true); setError('');
    try {
      const res = await patchSetting('company_branches', list as unknown as Record<string, unknown>[]);
      // The server's saved copy becomes the list — with the ids it gave new branches, so the next Save keeps them
      // (sent without an id again, a branch would get a new id and the old one count as removed).
      const saved = (Array.isArray(res.value) ? res.value as CompanyBranch[] : list).map(withMapsLink);
      setBase(saved); setList(saved);
      setDirty(false); onSaved(); showToast('Saved');
    } catch (err: unknown) { setError(err instanceof Error ? err.message : 'Couldn’t save the branches.'); }
    finally { setSaving(false); }
  };

  const target = isMobile ? 44 : 28;
  const addButton = (
    <button type="button" onClick={() => setForm({ idx: null })} style={secondaryButton(isMobile)}>
      <FontAwesomeIcon icon={faPlus} aria-hidden style={{ fontSize: 11 }} />Add branch
    </button>
  );

  return (
    <div style={st.card}>
      <style>{`.maps-link:hover { text-decoration: underline !important; } .branch-action:hover { background: #f1f5f9 !important; }`}</style>
      <div style={{ ...st.cardHeader, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <h2 style={st.cardTitle}>Branches</h2>
        {isAdmin && list.length > 0 && addButton}
      </div>
      <div style={st.cardBody}>
        {list.length === 0 ? (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 8 }}>
            <p style={{ fontSize: 13, color: '#64748b', margin: 0 }}>No branches yet.</p>
            {isAdmin && addButton}
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            {list.map((branch, idx) => {
              const hours = formatOpeningHours(branch);
              const canDrag = isAdmin && !isMobile;
              return (
                <div
                  key={branch.id ?? `new-${idx}`}
                  draggable={canDrag}
                  onDragStart={() => handleDragStart(idx)}
                  onDragOver={e => handleDragOver(e, idx)}
                  onDrop={() => handleDrop(idx)}
                  onDragLeave={() => setDragOver(null)}
                  style={{
                    ...rs.row, minHeight: 44, alignItems: 'flex-start', padding: '8px 8px',
                    ...(dragOver === idx ? { borderColor: '#5a67d8', background: '#eef2ff' } : {}),
                    cursor: canDrag ? 'grab' : 'default',
                  }}
                >
                  {canDrag && <FontAwesomeIcon icon={faGripVertical} aria-hidden style={{ ...rs.handle, marginTop: 3 }} />}
                  <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
                    <div style={{ fontSize: 13, fontWeight: 600, color: '#0f172a' }}>{branch.name}</div>
                    <div style={rs.detail}>
                      <FontAwesomeIcon icon={faLocationDot} style={{ fontSize: 10, width: 12 }} />
                      {branch.address}
                      {branch.mapsUrl && isSafeExternalUrl(branch.mapsUrl) && (
                        <a href={branch.mapsUrl} target="_blank" rel="noopener noreferrer" className="maps-link"
                          onClick={e => e.stopPropagation()} draggable={false}
                          style={{ display: 'inline-flex', alignItems: 'center', gap: 4, marginLeft: isMobile ? 0 : 8, color: '#5a67d8', fontWeight: 600, textDecoration: 'none' }}>
                          Open in Google Maps <FontAwesomeIcon icon={faArrowUpRightFromSquare} style={{ fontSize: 9 }} />
                        </a>
                      )}
                    </div>
                    <div style={rs.detail}>
                      <FontAwesomeIcon icon={faClock} style={{ fontSize: 10, width: 12 }} />
                      {hours ?? NO_HOURS_TEXT}
                    </div>
                  </div>
                  {isAdmin && (
                    <div style={rs.actions}>
                      <button type="button" className="branch-action" onClick={() => setForm({ idx })} aria-label={`Edit ${branch.name}`} title="Edit"
                        style={{ ...rs.actionBtn, width: target, height: target }}><FontAwesomeIcon icon={faPen} /></button>
                      <button type="button" className="branch-action" onClick={() => removeBranch(idx)} aria-label={`Remove ${branch.name}`} title="Remove"
                        style={{ ...rs.actionBtn, width: target, height: target }}><FontAwesomeIcon icon={faXmark} /></button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* Room for the "N planned blocks would break" notice (BR-BRANCH-10/11, built with BR-PLAN-36), just above the Save. */}
        {(dirty || error) && (
          <>
            {error && <p role="alert" style={{ color: '#b91c1c', fontSize: 12, margin: '8px 0 0' }}>{error}</p>}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 16 }}>
              <button type="button" onClick={reset} disabled={saving} style={{ ...st.cancelBtn, minHeight: isMobile ? 44 : 32, cursor: saving ? 'default' : 'pointer' }}>Cancel</button>
              <button type="button" onClick={handleSave} disabled={saving || !dirty} style={{ ...st.saveBtn, minHeight: isMobile ? 44 : 32, opacity: saving ? 0.6 : 1, cursor: saving ? 'default' : 'pointer' }}>
                {saving ? 'Saving…' : 'Save'}
              </button>
            </div>
          </>
        )}
      </div>
      {form && (
        <BranchFormModal
          branch={form.idx === null ? null : list[form.idx]}
          onApply={b => apply(form.idx, b)}
          onClose={() => setForm(null)}
        />
      )}
    </div>
  );
}

// ── Main Page ────────────────────────────────────────────────────────────────

type View = 'company' | 'branches';

const VIEWS: { key: View; label: string }[] = [
  { key: 'company', label: 'Company' },
  { key: 'branches', label: 'Branches' },
];

/** The Company view (UI-CONVENTIONS §5 "Settings → Company"): the Vision banner, then Mission and Core values side by side when there's room. */
function CompanyView({ vision, bannerId, missions, coreValues, canEdit, stored }: {
  vision: Vision; bannerId: string | null; missions: Mission[]; coreValues: CoreValue[] | null; canEdit: boolean; stored: (patch: Partial<Settings>) => void;
}) {
  const queryClient = useQueryClient();
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      <VisionBanner vision={vision} imageId={bannerId} canEdit={canEdit} onSaved={v => stored({ company_vision: v })}
        onPhoto={id => stored({ [VISION_BANNER_SETTING]: id ?? undefined })} />
      <div className="company-cards">
        <MissionsCard missions={missions} canEdit={canEdit} onStored={list => stored({ company_missions: list })} />
        {coreValues ? (
          <CoreValuesCard values={coreValues} canEdit={canEdit} onStored={list => stored({ company_core_values: list })} />
        ) : (
          <section style={st.card} aria-label="Core values">
            <div style={st.cardHeader}><h2 style={st.cardTitle}>Core values</h2></div>
            <div role="alert" style={{ ...st.cardBody, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, fontSize: 13, color: '#475569' }}>
              Couldn’t load the core values.
              <button type="button" onClick={() => void queryClient.invalidateQueries({ queryKey: ['settings'] })} style={st.cancelBtn}>Retry</button>
            </div>
          </section>
        )}
      </div>
    </div>
  );
}

/** Mission and Core values: side by side when the content is at least 960 wide, else stacked (Mission first). */
const PAGE_CSS = `
  .company-content { container-type: inline-size; }
  .company-cards { display: grid; grid-template-columns: 1fr; gap: 24px; align-items: start; }
  @container (min-width: 960px) { .company-cards { grid-template-columns: 1fr 1fr; } }
`;

export default function CompanySettingsPage() {
  const queryClient = useQueryClient();
  const { isMobile } = useIsMobile();
  // The view is in the address: #branches opens Branches (the Planner's "Add a branch" links here).
  const [view, setView] = useState<View>(() => (window.location.hash === '#branches' ? 'branches' : 'company'));
  const pick = (next: View) => {
    setView(next);
    const { pathname, search } = window.location;
    window.history.replaceState(window.history.state, '', next === 'branches' ? `${pathname}${search}#branches` : `${pathname}${search}`);
  };

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['settings'],
    queryFn: fetchSettings,
  });

  const raw = localStorage.getItem('user');
  const user = raw ? (JSON.parse(raw) as { role: string }) : null;
  const isAdmin = user?.role === 'ADMIN' || user?.role === 'SUPERADMIN';

  if (isLoading) return <p style={{ padding: 32, fontSize: 16, color: '#4a5568' }}><LoadingSpinner label="Loading settings" /></p>;
  // A refresh that failed keeps the page, and whatever is being changed on it.
  if (isError && !data) return (
    <div role="alert" style={{ padding: 32, fontSize: 16, color: '#475569', display: 'flex', alignItems: 'center', gap: 12 }}>
      Couldn’t load the settings. <button type="button" onClick={() => void refetch()} style={st.cancelBtn}>Retry</button>
    </div>
  );

  const branches: CompanyBranch[] = Array.isArray(data?.company_branches) ? data.company_branches as CompanyBranch[] : [];
  // Saving branches also moves branch-less classes, subjects, teachers and blocks onto the first branch (server), so the
  // Planner's lists are refreshed too — not left stale for up to 30 s (ARCHITECTURE §8).
  const onSaved = () => Promise.all(['settings', 'planner-classrooms', 'planner-subjects', 'planner-teachers', 'planner-blocks', 'saved-timetables']
    .map(key => queryClient.invalidateQueries({ queryKey: [key] })));

  /** Put what the server stored on screen straight away, then refresh. */
  const stored = (patch: Partial<Settings>) => {
    queryClient.setQueryData<Settings>(['settings'], old => (old ? { ...old, ...patch } as Settings : old));
    void queryClient.invalidateQueries({ queryKey: ['settings'] });
  };

  const switcher = (
    <div style={{ width: isMobile ? '100%' : 240 }}>
      <SegmentedControl<View> ariaLabel="Show" accent="#5a67d8" value={view} onChange={pick}
        segments={VIEWS.map(v => ({ key: v.key, label: v.label }))} />
    </div>
  );

  return (
    <div className="m-pad" style={st.page}>
      <style>{PAGE_CSS}</style>
      <div className="company-content" style={st.inner}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginBottom: isMobile ? 16 : 24 }}>
          <h1 style={st.heading}>Company</h1>
          {!isAdmin && <ViewOnlyChip />}
          {!isMobile && <div style={{ marginLeft: 'auto' }}>{switcher}</div>}
        </div>
        {isMobile && <div style={{ marginBottom: 16 }}>{switcher}</div>}

        {view === 'company' ? (
          <CompanyView vision={visionOf(data?.company_vision)} bannerId={visionBannerIdOf(data)} missions={missionsOf(data?.company_missions)}
            coreValues={readCoreValues(data?.company_core_values)} canEdit={isAdmin} stored={stored} />
        ) : (
          <BranchListEditor items={branches} isAdmin={isAdmin} onSaved={onSaved} />
        )}
      </div>
    </div>
  );
}
