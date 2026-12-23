import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCheck, faUserSlash } from '@fortawesome/free-solid-svg-icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError } from '../../api/client.js';
import { fetchStaffToPlan, saveStaffToPlan, type StaffToPlanPerson } from '../../api/planner.js';
import { ON_RETURN } from '../../api/refresh.js';
import FormModal from '../../components/common/FormModal.js';
import { SearchBar, type SearchBarHandle } from '../../components/common/SearchBar.js';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import type { ScheduleBlock } from '../../types/index.js';
import { todayInMalaysia } from '../../utils/malaysiaDate.js';
import { SR_ONLY } from '../../utils/srOnly.js';
import { ListLoading } from '../settings/orderedList/ReorderControls.js';
import { lastDayText } from './plannerStaff.js';
import { C } from './plannerStyle.js';
import { untilScreenHasSaved } from './keepOpen.js';
import { useKeepOpenSave } from './useKeepOpenSave.js';
import { matchesStaff, noBranchLine, personLine, saveNotice, staffAtBranch, type StaffEdits } from './staffToPlan.js';

// Details → Staff to plan (BR-PLAN-64–69, 75; ADR 0041): who the Planner plans, person by person — one tick each, the
// same at every branch. Unticked people don't show in the Planner, can't be given blocks and Auto-plan skips them;
// their sign-in doesn't change. The current staff at the branch being planned, A–Z (FB-127, BR-PLAN-107 to 110); ticking
// never re-sorts or hides a row.

export const STAFF_TO_PLAN_QUERY = ['planner-staff-to-plan'] as const;

export default function StaffToPlanModal({ blocks, showBranches, branchId, branchName, onClose, onSaved, onOpenStaffRecords }: {
  /** The open timetable's blocks — what the line beside Save counts. */
  blocks: Pick<ScheduleBlock, 'teacherId' | 'assignedTeacherIds'>[];
  /** The school has 2+ branches — each person's branches show on their line. */
  showBranches: boolean;
  /** The branch being planned — the list holds its staff only. Null with one branch: everyone. */
  branchId: string | null;
  branchName: string | null;
  onClose: () => void;
  /** After a save that changed something, once the Planner's own list has caught up. */
  onSaved?: () => void;
  /** "Open staff records" in the empty state — only for people with HR access. */
  onOpenStaffRecords?: () => void;
}) {
  const qc = useQueryClient();
  const { isMobile } = useIsMobile();
  const today = todayInMalaysia();
  const q = useQuery({ queryKey: STAFF_TO_PLAN_QUERY, queryFn: fetchStaffToPlan, ...ON_RETURN });
  const everyone = q.data?.people ?? [];
  const { here: people, noBranch } = useMemo(() => staffAtBranch(everyone, branchId), [everyone, branchId]);
  const noBranchText = noBranchLine(noBranch.map(p => p.name));

  // Only this person's own changes (id → planned), over the latest saved copy — a refetch still shows a colleague's
  // save for every row not touched here. A change back to the saved value is dropped.
  const [edits, setEdits] = useState<StaffEdits>(() => new Map());
  const [search, setSearch] = useState('');
  const searchRef = useRef<SearchBarHandle>(null);
  // "Not planned" shows the people unticked when it was switched on (or the search last changed) — ticking a row
  // never makes it vanish.
  const [offOnly, setOffOnly] = useState<Set<string> | null>(null);

  const isPlanned = (p: StaffToPlanPerson) => edits.get(p.id) ?? p.planned;
  const changes = everyone.filter(p => edits.has(p.id) && edits.get(p.id) !== p.planned).map(p => ({ teacherId: p.id, planned: edits.get(p.id)! }));
  const offNow = () => new Set(people.filter(p => !isPlanned(p)).map(p => p.id));
  const offCount = people.filter(p => !isPlanned(p)).length;

  const shown = useMemo(
    () => people.filter(p => matchesStaff(p, search) && (!offOnly || offOnly.has(p.id))),
    [people, search, offOnly],
  );

  const save = useMutation({
    mutationFn: () => saveStaffToPlan(changes),
    onSuccess: async answer => {
      qc.setQueryData(STAFF_TO_PLAN_QUERY, { people: answer.people });
      // Wait for the Planner's own list, so a block never shows "isn't available any more" before its real reason.
      await untilScreenHasSaved(qc.invalidateQueries({ queryKey: ['planner-staff'] }));
      setEdits(new Map());
      onSaved?.();
      // Stays open (BR-PLAN-125); someone skipped is named in the Saved slot (BR-PLAN-75).
      keep.done(answer.skipped.length
        ? `Saved. Not changed: ${answer.skipped.map(s => `${s.name} (${s.reason === 'left' ? 'has left' : 'no longer available'})`).join(', ')}.`
        : 'Saved');
    },
    onError: () => { keep.failed(); void q.refetch(); },
  });

  const toggle = (p: StaffToPlanPerson) => {
    setEdits(e => {
      const next = new Map(e);
      const planned = !isPlanned(p);
      if (planned === p.planned) next.delete(p.id); else next.set(p.id, planned);
      return next;
    });
  };
  const onSearch = (v: string) => { setSearch(v); if (offOnly) setOffOnly(offNow()); };
  // Nothing changed: nothing is sent, and it's saved all the same.
  const onSave = () => { if (save.isPending) return; if (changes.length) save.mutate(); else keep.done(); };
  const keep = useKeepOpenSave({ dirty: changes.length > 0, name: 'who’s planned', onClose, save: onSave, canSave: !!q.data, busy: save.isPending });

  const notice = q.data ? saveNotice(changes, everyone, blocks) : null;
  const failed = save.error ? (save.error instanceof ApiError && save.error.message ? save.error.message : 'Couldn’t save who’s planned. Try again.') : null;
  const loadedOk = !!q.data;
  const plannedCount = people.length - offCount;
  const pillOff = !loadedOk || (!offOnly && offCount === 0);

  // The pop-up keeps the height it opened at — filtering never shrinks it, so the pill and the search stay under the
  // pointer (no re-centring, no jumping sheet). Measured once, when the list first shows; capped at what fits on screen.
  const listArea = useRef<HTMLDivElement>(null);
  const top = useRef<HTMLDivElement>(null);
  const [lockedHeight, setLockedHeight] = useState<number | null>(null);
  useLayoutEffect(() => {
    if (lockedHeight !== null || !loadedOk || !listArea.current) return;
    let body = listArea.current.parentElement;
    while (body && !/(auto|scroll)/.test(getComputedStyle(body).overflowY)) body = body.parentElement;
    // The header's height already holds the body's top padding (its negative margin); only the bottom padding is left.
    const room = body ? body.clientHeight - (top.current?.offsetHeight ?? 0) - 24 : Infinity;
    setLockedHeight(Math.max(0, Math.min(listArea.current.offsetHeight, room)));
  }, [loadedOk, lockedHeight]);

  // Return never saves from the search, and Escape clears it before it closes the pop-up (FormModal skips handled keys).
  const searchKeys = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') e.preventDefault();
    if (e.key === 'Escape' && search) { e.preventDefault(); onSearch(''); }
  };
  const link: React.CSSProperties = { border: 'none', background: 'none', padding: '0 4px', minHeight: isMobile ? 44 : 28, color: C.primary, fontWeight: 600, fontSize: 13, cursor: 'pointer', fontFamily: 'inherit' };
  const count = loadedOk && people.length > 0
    ? <p aria-live="polite" style={{ margin: 0, fontSize: 13, color: C.muted, fontVariantNumeric: 'tabular-nums' }}>{plannedCount} of {people.length} planned</p>
    : null;

  return (
    <FormModal title="Staff to plan" subtitle={showBranches && branchName ? branchName : undefined} onClose={keep.requestClose} cancelLabel="Close" width={560}
      primary={{ label: save.isPending ? 'Saving…' : 'Save', busy: save.isPending, disabled: !loadedOk, hint: !loadedOk ? 'Wait for the list to load' : undefined, onClick: keep.primaryClick }}
      problemText={failed ?? undefined} notice={keep.notice ?? notice ?? undefined} footer={keep.footer}>
      <style>{`@media (hover: hover) { .stp-list:not(:disabled) .stp-row:hover { background: #f8fafc; } }`}</style>
      {/* One fieldset, so the search and the pill lock with the list while saving. */}
      <fieldset disabled={save.isPending} className="stp-list" style={{ margin: 0, padding: 0, minInlineSize: 0, border: 'none' }}>
        <legend style={SR_ONLY}>Planned staff</legend>
        {/* Sticky over the body's own top padding, so no row shows above the search while scrolling. */}
        <div ref={top} style={{ position: 'sticky', top: isMobile ? -16 : -24, marginTop: isMobile ? -16 : -24, paddingTop: isMobile ? 16 : 24, zIndex: 1, background: '#fff', paddingBottom: 12 }}>
          <div style={{ display: 'flex', flexWrap: isMobile ? 'wrap' : 'nowrap', alignItems: 'stretch', gap: 8 }}>
            <div style={{ flex: isMobile ? '1 1 100%' : '1 1 auto', minWidth: 0 }} onKeyDown={searchKeys}>
              <SearchBar ref={searchRef} value={search} onChange={onSearch} placeholder="Search name or position" width="100%" size={isMobile ? 'phone' : 'default'} />
            </div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flex: isMobile ? '1 1 100%' : '0 0 auto' }}>
              <button type="button" aria-pressed={!!offOnly} disabled={pillOff}
                title={loadedOk && !offOnly && offCount === 0 ? 'Everyone is planned.' : undefined}
                onClick={() => setOffOnly(offOnly ? null : offNow())}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 6, alignSelf: 'stretch', minHeight: isMobile ? 44 : 32, padding: '0 12px', borderRadius: 999, border: `1px solid ${offOnly ? C.primary : C.border}`, background: offOnly ? '#eef2ff' : '#fff', color: offOnly ? '#4338ca' : '#475569', fontSize: 13, fontWeight: 600, fontFamily: 'inherit', whiteSpace: 'nowrap', cursor: pillOff ? 'default' : 'pointer', opacity: pillOff ? 0.6 : 1 }}>
                <FontAwesomeIcon icon={offOnly ? faCheck : faUserSlash} style={{ fontSize: 11, color: offOnly ? '#4338ca' : C.muted }} />Not planned · {offCount}
              </button>
              {isMobile && count}
            </div>
          </div>
          {!isMobile && count && <div style={{ marginTop: 8 }}>{count}</div>}
        </div>

        <div ref={listArea} style={{ minHeight: lockedHeight ?? undefined }}>
          {q.isPending ? <ListLoading label="Loading staff" />
            : q.isError && !q.data ? (
              <p style={{ margin: 0, fontSize: 13, color: C.muted }}>Couldn’t load the staff.{' '}
                <button type="button" onClick={() => void q.refetch()} style={link}>Retry</button>
              </p>
            ) : people.length === 0 ? (
              <p style={{ margin: 0, fontSize: 13, color: C.muted }}>{showBranches && branchName ? `No staff at ${branchName} yet.` : 'No staff yet.'}{onOpenStaffRecords && changes.length === 0 && <>{' '}
                <button type="button" onClick={onOpenStaffRecords} style={link}>Open staff records</button></>}
              </p>
            ) : shown.length === 0 ? (
              <p style={{ margin: 0, fontSize: 13, color: C.muted }}>
                {search.trim()
                  ? <>No staff match “{search.trim()}”.{' '}
                    <button type="button" onClick={() => { setSearch(''); if (offOnly) setOffOnly(null); searchRef.current?.focus(); }} style={link}>{offOnly ? 'Clear filters' : 'Clear search'}</button></>
                  : <>Everyone is planned.{' '}
                    <button type="button" onClick={() => { setOffOnly(null); searchRef.current?.focus(); }} style={link}>Show everyone</button></>}
              </p>
            ) : (
              shown.map((p, i) => (
                <label key={p.id} className="stp-row" style={{ display: 'flex', alignItems: 'center', gap: 12, minHeight: isMobile ? 56 : 48, padding: '6px 8px', borderTop: i ? `1px solid ${C.border}` : 'none', cursor: save.isPending ? 'default' : 'pointer' }}>
                  <input type="checkbox" checked={isPlanned(p)} onChange={() => toggle(p)}
                    style={{ width: isMobile ? 20 : 16, height: isMobile ? 20 : 16, accentColor: C.primary, margin: 0, flexShrink: 0 }} />
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <span style={{ display: 'block', fontSize: isMobile ? 15 : 13, fontWeight: 600, color: C.text }}>{p.name}</span>
                    <span style={{ display: 'block', fontSize: 12, color: C.muted }}>{personLine(p, showBranches, p.lastDay ? lastDayText(p.lastDay, today) : null)}</span>
                  </span>
                </label>
              ))
            )}
          {/* Staff with no branch can't be planned anywhere: counted here, by name, with who fixes it (BR-PLAN-109). */}
          {loadedOk && noBranchText && (
            <p style={{ margin: '12px 0 0', fontSize: 12, color: C.muted }}>
              {noBranchText}
              {/* Only with nothing unsaved — it leaves the Planner without asking. */}
              {onOpenStaffRecords && changes.length === 0 && <>{' '}<button type="button" onClick={onOpenStaffRecords} style={{ ...link, fontSize: 12, padding: 0, minHeight: 0, verticalAlign: 'baseline' }}>Open staff records</button></>}
            </p>
          )}
        </div>
      </fieldset>
    </FormModal>
  );
}
