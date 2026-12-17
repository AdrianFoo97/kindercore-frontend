import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faArrowUpRightFromSquare } from '@fortawesome/free-solid-svg-icons';
import { fetchStaffToPlan, saveStaffToPlan, type StaffToPlanView } from '../../api/planner.js';
import { ON_RETURN } from '../../api/refresh.js';
import { useToast } from '../../components/common/Toast.js';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import { SR_ONLY } from '../../utils/srOnly.js';
import { ListLoading } from './orderedList/ReorderControls.js';
import SettingsNote from './SettingsNote.js';
import { useCanOpenSettingsPath } from './useSettingsAccess.js';

// Settings → Operations → Staff to plan (BR-PLAN-64–67; ADR 0039): which positions the Planner plans. Staff in an
// unticked position don't show in the Planner and aren't used by Auto-plan; their access doesn't change. One on / off
// row per position (not a dropdown — the list is the page, and the point is seeing what's unticked), grouped by
// department, with how many current staff hold it. Counts only — never names or pay.

const C = { text: '#0f172a', muted: '#64748b', border: '#e2e8f0', hover: '#f8fafc', accent: '#5a67d8', red: '#b91c1c' };
const NO_POSITION = '__none__';
const people = (n: number) => (n === 0 ? 'No one' : n === 1 ? '1 person' : `${n} people`);
const WHEN = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Asia/Kuala_Lumpur' });

interface Row { id: string; name: string; count: number }

export default function StaffToPlanPage() {
  const qc = useQueryClient();
  const { showToast } = useToast();
  const { isMobile } = useIsMobile();
  // Refetched on coming back — positions may have been added in another tab (the empty state links there).
  const q = useQuery({ queryKey: ['planner-staff-to-plan'], queryFn: fetchStaffToPlan, ...ON_RETURN });
  const canAddPositions = useCanOpenSettingsPath('/settings/positions').allowed;

  // Only this person's own changes (id → unticked), over the latest saved copy — so a refetch still shows a colleague's
  // save for every row not touched here. A change that comes back to the saved value is dropped; one on a position that
  // no longer exists is ignored (and pruned when a save is refused for it).
  const [edits, setEdits] = useState<Map<string, boolean>>(() => new Map());
  const savedOff = useMemo(() => new Set([
    ...(q.data?.positions.filter(p => !p.planned).map(p => p.id) ?? []),
    ...(q.data && !q.data.noPosition.planned ? [NO_POSITION] : []),
  ]), [q.data]);
  const known = useMemo(() => new Set([...(q.data?.positions.map(p => p.id) ?? []), NO_POSITION]), [q.data]);
  const unticked = useMemo(() => {
    const next = new Set(savedOff);
    for (const [id, isOff] of edits) if (known.has(id)) { if (isOff) next.add(id); else next.delete(id); }
    return next;
  }, [savedOff, edits, known]);
  const changed = [...edits].some(([id, isOff]) => known.has(id) && savedOff.has(id) !== isOff);
  useEffect(() => {
    if (!changed) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [changed]);

  const save = useMutation({
    mutationFn: () => saveStaffToPlan({ unplannedPositionIds: [...unticked].filter(id => id !== NO_POSITION), noPositionPlanned: !unticked.has(NO_POSITION) }),
    onSuccess: view => {
      qc.setQueryData(['planner-staff-to-plan'], view);
      void qc.invalidateQueries({ queryKey: ['planner-staff'] });
      setEdits(new Map());
      showToast('Saved');
    },
    // Refused for out-of-date data (a position deleted meanwhile): refresh, and drop changes on positions that are gone —
    // the rest of what was edited is kept, so Save works again without a reload.
    onError: () => {
      void q.refetch().then(r => {
        if (!r.data) return;
        const ids = new Set([...r.data.positions.map(p => p.id), NO_POSITION]);
        setEdits(e => new Map([...e].filter(([id]) => ids.has(id))));
      });
    },
  });
  const onSave = () => { if (save.isPending) return; if (changed) save.mutate(); else showToast('Saved'); };
  const toggle = (id: string) => setEdits(e => {
    const next = new Map(e);
    const isOff = !unticked.has(id);
    if (isOff === savedOff.has(id)) next.delete(id); else next.set(id, isOff);
    return next;
  });

  const groups = useMemo(() => (q.data ? groupsOf(q.data) : []), [q.data]);
  const total = (q.data?.positions.length ?? 0) + 1;
  const planned = total - unticked.size;

  return (
    <div className="m-pad">
      {/* Row hover only where there is a pointer (no stuck tint after a tap); the card's own border is the first hairline. */}
      <style>{`@media (hover: hover) { .stp-list:not(:disabled) .stp-row:hover { background: ${C.hover}; } } .stp-list > div:first-of-type > .stp-first-top:first-child { border-top: none !important; }`}</style>
      <h1>Staff to plan</h1>
      <SettingsNote>Staff in unticked positions don’t show in the Planner and aren’t used by Auto-plan. Their access doesn’t change. Staff who have left never show.</SettingsNote>
      {q.isPending ? <ListLoading label="Loading positions" />
        : q.isError && !q.data ? ( // "Couldn't load" only with nothing to show — a failed refetch keeps the list
          <div style={{ padding: 16, background: '#fff', border: `1px solid ${C.border}`, borderRadius: 12, fontSize: 13, color: C.muted }}>
            Couldn’t load the positions.{' '}
            <button type="button" onClick={() => void q.refetch()} style={{ border: 'none', background: 'none', padding: '0 4px', minHeight: isMobile ? 44 : 32, color: C.accent, fontWeight: 600, fontSize: 13, cursor: 'pointer', fontFamily: 'inherit' }}>Retry</button>
          </div>
        ) : (
          <>
            <p style={{ margin: '0 0 8px', fontSize: 13, color: C.muted, fontVariantNumeric: 'tabular-nums' }} aria-live="polite">{planned} of {total} planned</p>
            <fieldset disabled={save.isPending} className='stp-list' style={{ margin: 0, padding: 0, minInlineSize: 0, border: `1px solid ${C.border}`, borderRadius: 12, background: '#fff', overflow: 'hidden' }}>
              <legend style={SR_ONLY}>Planned positions</legend>
              {!q.data.positions.length && (
                <p style={{ margin: 0, padding: '12px 16px', fontSize: 13, color: C.muted, borderBottom: `1px solid ${C.border}` }}>No positions yet.{canAddPositions && <>{' '}
                  {/* A new tab, so ticks here aren't lost; the list refetches on coming back. */}
                  <a href='/settings/positions' target='_blank' rel='noopener noreferrer' style={{ fontWeight: 600, color: C.accent }}>Add positions <FontAwesomeIcon icon={faArrowUpRightFromSquare} style={{ fontSize: 10 }} /></a></>}</p>
              )}
              {groups.map(g => (
                <div key={g.key}>
                  {g.name && groups.length > 2 && (
                    <h2 style={{ margin: 0, padding: '0 16px', minHeight: 32, display: 'flex', alignItems: 'center', background: C.hover, fontSize: 11, fontWeight: 800, letterSpacing: '0.04em', textTransform: 'uppercase', color: C.muted, borderTop: `1px solid ${C.border}` }} className='stp-first-top'>{g.name}</h2>
                  )}
                  {g.rows.map(r => (
                    <label key={r.id} className='stp-row stp-first-top' style={{ display: 'flex', alignItems: 'center', gap: 12, minHeight: isMobile ? 56 : 48, padding: '0 16px', borderTop: `1px solid ${C.border}`, cursor: save.isPending ? 'default' : 'pointer' }}>
                      <input type="checkbox" checked={!unticked.has(r.id)} onChange={() => toggle(r.id)}
                        style={{ width: isMobile ? 20 : 16, height: isMobile ? 20 : 16, accentColor: C.accent, margin: 0, flexShrink: 0 }} />
                      <span style={{ flex: 1, minWidth: 0, fontSize: isMobile ? 15 : 13, fontWeight: 600, color: C.text }}>{r.name}</span>
                      <span style={{ fontSize: 12, color: C.muted, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>{people(r.count)}</span>
                    </label>
                  ))}
                </div>
              ))}
            </fieldset>
            {/* Under the list, since it follows what's being edited. The note carries its own 24 px below. */}
            {planned === 0 && (
              <div style={{ marginTop: 16 }}>
                <SettingsNote tone="warning"><b>Nobody will be planned.</b> The Planner will show only placeholder teachers.</SettingsNote>
              </div>
            )}
            <div style={{ display: 'flex', flexDirection: isMobile ? 'column-reverse' : 'row', alignItems: isMobile ? 'stretch' : 'center', gap: isMobile ? 8 : 16, marginTop: planned === 0 ? 0 : 24 }}>
              {q.data.lastChanged && (
                <span style={{ fontSize: 12, color: C.muted, flex: 1, textAlign: isMobile ? 'center' : 'left' }}>
                  Last changed by {q.data.lastChanged.byName} on {WHEN.format(new Date(q.data.lastChanged.at)).replace(/ at |, /, ', ').replace(/\b(am|pm)\b/, m => m.toUpperCase())}
                </span>
              )}
              {!q.data.lastChanged && !isMobile && <span style={{ flex: 1 }} />}
              {changed && (
                <button type="button" onClick={() => setEdits(new Map())} disabled={save.isPending}
                  style={{ minHeight: isMobile ? 44 : 36, padding: '0 12px', border: 'none', background: 'none', color: C.muted, fontSize: 13, fontWeight: 600, cursor: save.isPending ? 'default' : 'pointer', fontFamily: 'inherit' }}>Discard</button>
              )}
              <button type="button" onClick={onSave} disabled={save.isPending}
                style={{ minHeight: isMobile ? 44 : 36, padding: '0 16px', border: 'none', borderRadius: 8, background: C.accent, color: '#fff', fontSize: 13, fontWeight: 600, fontFamily: 'inherit', opacity: save.isPending ? 0.6 : 1, cursor: save.isPending ? 'default' : 'pointer' }}>
                {save.isPending ? 'Saving…' : 'Save'}
              </button>
            </div>
            {save.error && <p role="alert" style={{ margin: '8px 0 0', fontSize: 13, color: C.red }}>{(save.error as Error).message}</p>}
          </>
        )}
    </div>
  );
}

/** Departments in Settings order, positions in Settings order inside each; no department, then "Staff with no position" last. */
function groupsOf(v: StaffToPlanView): { key: string; name: string | null; rows: Row[] }[] {
  const known = new Set(v.departments.map(d => d.id));
  const row = (p: StaffToPlanView['positions'][number]): Row => ({ id: p.id, name: p.name, count: p.staffCount });
  const groups = v.departments
    .map(d => ({ key: d.id, name: d.name, rows: v.positions.filter(p => p.departmentId === d.id).map(row) }))
    .filter(g => g.rows.length);
  const loose = v.positions.filter(p => !p.departmentId || !known.has(p.departmentId)).map(row);
  if (loose.length) groups.push({ key: '__loose__', name: 'No department', rows: loose });
  groups.push({ key: '__other__', name: 'Other', rows: [{ id: NO_POSITION, name: 'Staff with no position', count: v.noPosition.staffCount }] });
  return groups;
}
