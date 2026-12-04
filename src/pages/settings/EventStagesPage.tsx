import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faChevronDown, faChevronRight, faPen, faPlus } from '@fortawesome/free-solid-svg-icons';
import { ApiError, isStaleRefusal } from '../../api/client.js';
import {
  IN_CHARGE_MOVES_STAGE_SETTING, createEventStage, deleteEventStage, eventStagesKey, fetchEventStages, inChargeMovesStage,
  invalidateSchoolEvents, renameEventStage, reorderEventStages, type EventStageOption,
} from '../../api/schoolEvents.js';
import { fetchSettings, patchSetting } from '../../api/settings.js';
import { FormSwitch } from '../../components/common/FormRow.js';
import { useToast } from '../../components/common/Toast.js';
import { useDeleteDialog } from '../../components/common/DeleteDialog.js';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import { StageBars } from '../schoolEvents/StageMeter.js';
import EventStageModal from './EventStageModal.js';
import { eventCountText, moveToDefault } from './eventStages.js';
import { openRowProps } from './orderedList/openRow.js';
import { DragHandle, ListLoading, ReorderAnnouncer, ReorderArrows } from './orderedList/ReorderControls.js';
import { LIST_C as C, LIST_ROW_CLASS, LIST_ROW_CSS, listCard as card, listLinkBtn as linkBtn, listRow } from './orderedList/orderedListStyles.js';
import { useListReorder } from './orderedList/useListReorder.js';
import { useCanEditThisSetting } from './useSettingsAccess.js';

// Settings → Operations → Event stages (school-events.md BR-EV-39..41; UI-CONVENTIONS §5 "An ordered settings list saved
// item by item" + "An item that other things sit on"). The school's preparation stages, in order — each shown with the
// colour bars the events pages use (colour follows position, so reordering recolours them). "Completed" is never a row.
// Below it, the switch "The person in charge may move the stage". Planners and admins only (OPERATION_EVENTS_MANAGE).

type StagesData = { stages: EventStageOption[] };

export default function EventStagesPage() {
  const qc = useQueryClient();
  const { isMobile } = useIsMobile();
  const { showToast } = useToast();
  const { confirm } = useDeleteDialog();
  const canEdit = useCanEditThisSetting();
  const list = useQuery({ queryKey: eventStagesKey, queryFn: fetchEventStages });
  const stages = list.data?.stages ?? [];
  /** The open pop-up: a stage, or null for a new one. */
  const [editing, setEditing] = useState<EventStageOption | null | undefined>(undefined);
  const [reordering, setReordering] = useState(false);
  const refresh = async () => { await qc.invalidateQueries({ queryKey: eventStagesKey }); await invalidateSchoolEvents(qc); };
  const order = useListReorder<EventStageOption, StagesData>({
    queryKey: eventStagesKey, items: stages, withOrder: (data, next) => ({ ...data, stages: next }),
    save: reorderEventStages, refresh,
  });

  const save = useMutation({
    mutationFn: async (name: string): Promise<void> => { if (editing) await renameEventStage(editing.id, name); else await createEventStage(name); },
    onSuccess: async () => { await refresh(); showToast(editing ? 'Saved' : 'Stage added'); setEditing(undefined); },
    onError: e => {
      showToast(e instanceof Error && e.message ? e.message : 'Couldn’t save the stage.', 'error');
      // Refused because the list changed meanwhile (a stage renamed, added or deleted by someone else): refresh, so the
      // name check runs on the real list; the stage itself gone (404) — close, nothing left to save.
      if (isStaleRefusal(e)) { void refresh(); if (e instanceof ApiError && e.status === 404) setEditing(undefined); }
    },
  });

  /** Delete — after the pop-up closes. Its live events move to the stage picked here, in the same step (BR-EV-39). */
  const askDelete = (s: EventStageOption) => {
    setEditing(undefined);
    const others = stages.filter(x => x.id !== s.id);
    if (!others.length) {
      void confirm({
        entityType: 'Stage', entityName: s.name, title: `Can’t delete “${s.name}”`,
        blocked: true, blockedHint: 'It’s the only stage, and every event is on one. Add another stage first.',
        onConfirm: () => {},
      });
      return;
    }
    const used = s.eventCount ?? 0;
    const target = { id: moveToDefault(stages, s.id)?.id ?? others[0].id };
    void confirm({
      entityType: 'Stage', entityName: s.name, title: `Delete “${s.name}”?`,
      consequence: used ? `${eventCountText(used)} ${used === 1 ? 'is' : 'are'} on it.` : 'No event is on it now.',
      actionLabel: used ? 'Move and delete' : 'Delete',
      extra: used ? <MoveEventsTo count={used} stages={stages} others={others} first={target.id} onPick={id => { target.id = id; }} /> : undefined,
      onConfirm: async () => {
        try { await deleteEventStage(s.id, used ? target.id : undefined); await refresh(); showToast('Stage deleted'); }
        catch (e) {
          showToast(e instanceof Error && e.message ? e.message : 'Couldn’t delete the stage.', 'error');
          // Refused because this page was out of date: refresh and close, so the next try sees the real list. Else retry.
          void refresh();
          if (!isStaleRefusal(e)) throw e;
        }
      },
    });
  };

  return (
    <div className="m-pad">
      <h1>Event stages</h1>

      {list.isLoading ? (
        <ListLoading label="Loading stages" />
      ) : list.isError ? (
        <div style={{ ...card, padding: 16, display: 'flex', alignItems: 'center', gap: 12, fontSize: 13, color: C.text }}>
          Couldn’t load the stages.
          <button type="button" onClick={() => void list.refetch()} style={linkBtn(isMobile)}>Retry</button>
        </div>
      ) : (
        <>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, margin: '16px 0 12px' }}>
            <span style={{ fontSize: 13, color: C.muted, flex: 1 }}>{stages.length} {stages.length === 1 ? 'stage' : 'stages'}</span>
            {canEdit && isMobile && stages.length > 1 && (
              <button type="button" onClick={() => setReordering(r => !r)} style={linkBtn(true)}>{reordering ? 'Done' : 'Reorder'}</button>
            )}
            {canEdit && !reordering && (
              <button type="button" onClick={() => setEditing(null)}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: isMobile ? 44 : 36, padding: '0 16px', border: 'none', borderRadius: 8, background: C.accent, color: '#fff', fontSize: 13, fontWeight: 600, fontFamily: 'inherit', cursor: 'pointer' }}>
                <FontAwesomeIcon icon={faPlus} style={{ fontSize: 11 }} /> Add stage
              </button>
            )}
          </div>

          {!stages.length ? (
            <div style={{ ...card, padding: 16, fontSize: 13, color: C.muted }}>No stages yet.</div>
          ) : (
            <ul style={{ ...card, listStyle: 'none', margin: 0, padding: 0 }}>
              {stages.map((s, i) => {
                const rowAction = canEdit && !reordering ? () => setEditing(s) : undefined;
                return (
                  <li key={s.id} className={LIST_ROW_CLASS} {...order.dropTarget(s.id)} {...openRowProps(s.name, rowAction, isMobile)} style={listRow(i === 0, !!rowAction)}>
                    {canEdit && !isMobile && <DragHandle name={s.name} onStart={() => order.startDrag(s.id)} onMove={by => order.moveBy(s.id, by)} />}
                    {/* The colour bars of its place — a fixed slot, so the names line up. */}
                    <span style={{ width: 70, flexShrink: 0, display: 'inline-flex', alignItems: 'center' }}><StageBars at={i + 1} of={stages.length} /></span>
                    <div style={{ flex: 1, minWidth: 0, fontSize: 14, fontWeight: 500, color: C.text, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{s.name}</div>
                    {reordering ? (
                      <ReorderArrows name={s.name} first={i === 0} last={i === stages.length - 1} onMove={by => order.moveBy(s.id, by)} />
                    ) : (
                      <>
                        <span style={{ fontSize: 13, color: C.muted, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>{eventCountText(s.eventCount ?? 0)}</span>
                        {canEdit && (isMobile
                          ? <FontAwesomeIcon icon={faChevronRight} aria-hidden style={{ fontSize: 12, color: C.muted }} />
                          : <button type="button" onClick={e => { e.stopPropagation(); setEditing(s); }} aria-label={`Edit ${s.name}`} title="Edit"
                              style={{ width: 28, height: 28, flexShrink: 0, border: 'none', borderRadius: 6, background: 'none', color: C.muted, cursor: 'pointer' }}>
                              <FontAwesomeIcon icon={faPen} style={{ fontSize: 12 }} />
                            </button>)}
                      </>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
          {/* "Completed" is said before anyone tries to add it (user, 2026-12-04: a note, not a row). */}
          <p style={{ margin: '8px 0 0', fontSize: 12, color: C.muted }}>After the last stage, an event shows Completed on its own once it has ended.</p>
          <style>{LIST_ROW_CSS}</style>
          <ReorderAnnouncer text={order.announce} />
        </>
      )}

      <InChargeSwitch canEdit={canEdit} />

      {editing !== undefined && (
        <EventStageModal key={editing?.id ?? 'new'} stage={editing} stages={stages}
          busy={save.isPending} onSave={name => save.mutate(name)}
          onDelete={editing ? () => askDelete(editing) : undefined}
          onClose={() => setEditing(undefined)} />
      )}
    </div>
  );
}

/** "The person in charge may move the stage" (BR-EV-41) — saves at once; never shows the default as if it were saved. */
function InChargeSwitch({ canEdit }: { canEdit: boolean }) {
  const qc = useQueryClient();
  const { isMobile } = useIsMobile();
  const { showToast } = useToast();
  const settings = useQuery({ queryKey: ['settings'], queryFn: fetchSettings });
  const [failed, setFailed] = useState(false);
  const on = inChargeMovesStage((settings.data as Record<string, unknown> | undefined)?.[IN_CHARGE_MOVES_STAGE_SETTING]);
  const change = useMutation({
    mutationFn: (next: boolean) => patchSetting(IN_CHARGE_MOVES_STAGE_SETTING, next),
    onMutate: () => setFailed(false),
    onSuccess: async () => { await qc.invalidateQueries({ queryKey: ['settings'] }); await invalidateSchoolEvents(qc); showToast('Saved'); },
    onError: () => setFailed(true),
  });
  return (
    <div style={{ marginTop: 24 }}>
      <div style={{ ...card, padding: 16 }}>
        {settings.isError ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, fontSize: 13, color: C.text }}>
            Couldn’t load this setting.
            <button type="button" onClick={() => void settings.refetch()} style={linkBtn(isMobile)}>Retry</button>
          </div>
        ) : settings.isLoading ? (
          <div style={{ height: 40 }} />
        ) : (
          <FormSwitch trailing={isMobile} on={change.isPending ? !!change.variables : on}
            onChange={v => { if (canEdit && !change.isPending) change.mutate(v); }} title="The person in charge may move the stage"
            hint="From the staff app, once the event is confirmed and they’re in its audience." />
        )}
      </div>
      {failed && <div role="alert" style={{ marginTop: 8, fontSize: 13, color: '#b91c1c' }}>Couldn’t save the setting. Try again.</div>}
    </div>
  );
}

/** "Move them to [▬▭▭ stage ▾]" inside the delete dialog — the choice is read when Delete is pressed. */
function MoveEventsTo({ count, stages, others, first, onPick }: { count: number; stages: EventStageOption[]; others: EventStageOption[]; first: string; onPick: (id: string) => void }) {
  const [to, setTo] = useState(first);
  const at = stages.findIndex(s => s.id === to) + 1;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 13, color: C.text }}>
      <label style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        Move {count === 1 ? 'it' : 'them'} to
        {/* Hugs the chosen text (§4) — a native select is as wide as its longest option and would drop to its own line. */}
        <span className="frame" style={{ position: 'relative', display: 'inline-flex', alignItems: 'center', gap: 8, height: 36, padding: '0 10px', border: `1px solid ${C.border}`, borderRadius: 8, background: '#fff', boxSizing: 'border-box', maxWidth: '100%' }}>
          {at > 0 && <StageBars at={at} of={stages.length} />}
          <span style={{ fontSize: 13, color: C.text, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{others.find(o => o.id === to)?.name}</span>
          <FontAwesomeIcon icon={faChevronDown} style={{ fontSize: 10, color: C.muted }} />
          <select value={to} onChange={e => { setTo(e.target.value); onPick(e.target.value); }} aria-label={`Move ${count === 1 ? 'it' : 'them'} to`}
            style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', opacity: 0, fontSize: 16, cursor: 'pointer' }}>
            {others.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}
          </select>
        </span>
      </label>
      <div style={{ fontSize: 12, color: C.muted }}>Each event’s history records the move. Staff aren’t told.</div>
    </div>
  );
}
