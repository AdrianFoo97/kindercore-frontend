import { useState, useRef } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { fetchSettings, patchSetting } from '../api/settings.js';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faPen, faXmark, faPlus, faLocationDot, faBuilding, faArrowUpRightFromSquare, faClock, faGripVertical } from '@fortawesome/free-solid-svg-icons';
import type { CompanyBranch, Settings } from '../types/index.js';
import { readCoreValues } from '../utils/coreValues.js';
import { withMapsLink } from '../utils/mapsLink.js';
import { useIsMobile } from '../hooks/useIsMobile.js';
import { useToast } from '../components/common/Toast.js';
import BranchFormModal from './branches/BranchFormModal.js';
import { branchChanged } from './branches/branchForm.js';
import { NO_HOURS_TEXT, formatOpeningHours } from './branches/branchHours.js';
import LoadingSpinner from '../components/common/LoadingSpinner.js';
import { C, SaveButton, rs, st } from './company/companyParts.js';
import TextListEditor from './company/TextListEditor.js';
import CoreValuesCard from './company/CoreValuesCard.js';

// ── Vision — single value ────────────────────────────────────────────────────

function VisionCard({ value, isAdmin, onSaved }: { value: string; isAdmin: boolean; onSaved: () => void }) {
  const { isMobile } = useIsMobile();
  const [text, setText] = useState(value);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');
  const dirty = text.trim() !== value.trim();

  const handleSave = async () => {
    setSaving(true); setError('');
    try {
      await patchSetting('company_vision', text.trim());
      setSaved(true); onSaved();
      setTimeout(() => setSaved(false), 2000);
    } catch (err: unknown) { setError(err instanceof Error ? err.message : 'Save failed'); }
    finally { setSaving(false); }
  };
  const reset = () => { setText(value); setError(''); };

  return (
    <div style={st.card}>
      <div style={st.cardHeader}>
        <h2 style={st.cardTitle}>Vision</h2>
        <p style={st.cardSub}>The single long-term goal our company is working toward.</p>
      </div>
      <div style={st.cardBody}>
        <textarea
          style={{ ...st.textarea, ...(isMobile ? st.phoneInput : {}) }}
          rows={3}
          value={text}
          disabled={!isAdmin}
          onChange={e => { setText(e.target.value); setSaved(false); }}
          placeholder="e.g. To be the most trusted childcare provider in every neighbourhood we serve."
        />
        <SaveButton saving={saving} saved={saved} dirty={dirty} onSave={handleSave} onCancel={reset} error={error} />
      </div>
    </div>
  );
}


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
    <button type="button" onClick={() => setForm({ idx: null })} style={{ ...rs.addBtn, minHeight: isMobile ? 44 : 32, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
      <FontAwesomeIcon icon={faPlus} /> Add branch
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
                      {branch.mapsUrl && (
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

type TabKey = 'info' | 'branches';

// Settings pages have no description under the title (see SettingsNote for the rare must-know note).
const TABS: { key: TabKey; label: string; icon: any }[] = [
  { key: 'info', label: 'Company', icon: faBuilding },
  { key: 'branches', label: 'Branches', icon: faLocationDot },
];

export default function CompanySettingsPage() {
  const queryClient = useQueryClient();
  // #branches opens the Branches tab (the Planner's "Add a branch" links here).
  const [tab, setTab] = useState<TabKey>(() => (window.location.hash === '#branches' ? 'branches' : 'info'));
  const active = TABS.find(t => t.key === tab)!;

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

  const vision = typeof data?.company_vision === 'string' ? data.company_vision : '';
  const missions: string[] = Array.isArray(data?.company_missions) ? data.company_missions as string[] : [];
  const coreValues = readCoreValues(data?.company_core_values);
  const branches: CompanyBranch[] = Array.isArray(data?.company_branches) ? data.company_branches as CompanyBranch[] : [];
  // Saving branches also moves branch-less classes, subjects, teachers and blocks onto the first branch (server), so the
  // Planner's lists are refreshed too — not left stale for up to 30 s (ARCHITECTURE §8).
  const onSaved = () => Promise.all(['settings', 'planner-classrooms', 'planner-subjects', 'planner-teachers', 'planner-blocks', 'saved-timetables']
    .map(key => queryClient.invalidateQueries({ queryKey: [key] })));

  /** Put what the server stored on screen straight away, then refresh. */
  const stored = (patch: Partial<Settings>) => {
    queryClient.setQueryData<Settings>(['settings'], old => (old ? { ...old, ...patch } as Settings : old));
    void onSaved();
  };
  const saveMissions = async (rows: { name: string }[]) => {
    const list = rows.map(row => row.name);
    await patchSetting('company_missions', list);
    stored({ company_missions: list });
    return true;
  };

  return (
    <div className="m-pad" style={st.page}>
      <style>{`.company-settings-tab:hover { color: ${C.text} !important; background: #f1f5f9 !important; }`}</style>
      <div style={st.inner}>
        <h1 style={st.heading}>{active.label}</h1>
        {!isAdmin && (
          <p style={{ color: '#64748b', fontSize: 13, marginTop: 6 }}>Read-only access. Admin role required to save changes.</p>
        )}

        <div style={st.tabStrip}>
          {TABS.map(t => (
            <button
              key={t.key}
              className="company-settings-tab"
              onClick={() => setTab(t.key)}
              style={{ ...st.tabBtn, ...(tab === t.key ? st.tabBtnActive : {}) }}
            >
              <FontAwesomeIcon icon={t.icon} style={{ fontSize: 12, width: 14 }} />
              {t.label}
            </button>
          ))}
        </div>

        {tab === 'info' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <VisionCard value={vision} isAdmin={isAdmin} onSaved={onSaved} />
            <TextListEditor
              title="Mission" subtitle="The concrete commitments that support our vision."
              items={missions.map(name => ({ name }))} isAdmin={isAdmin} onSave={saveMissions}
              placeholder="Add a mission statement…" itemNoun="mission"
            />
            {coreValues ? (
              <CoreValuesCard values={coreValues} isAdmin={isAdmin} onStored={list => stored({ company_core_values: list })} />
            ) : (
              <div style={st.card}>
                <div style={st.cardHeader}><h2 style={st.cardTitle}>Core Values</h2></div>
                <div role="alert" style={{ ...st.cardBody, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, fontSize: 13, color: '#475569' }}>
                  Couldn’t load the core values.
                  <button type="button" onClick={() => void queryClient.invalidateQueries({ queryKey: ['settings'] })} style={st.cancelBtn}>Retry</button>
                </div>
              </div>
            )}
          </div>
        )}

        {tab === 'branches' && (
          <BranchListEditor items={branches} isAdmin={isAdmin} onSaved={onSaved} />
        )}

      </div>
    </div>
  );
}
