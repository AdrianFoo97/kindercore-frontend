import { useState } from 'react';
import { patchSetting } from '../../api/settings.js';
import DeleteDialog from '../../components/common/DeleteDialog.js';
import { useToast } from '../../components/common/Toast.js';
import { iconOptionOf } from '../../constants/coreValueIcons.js';
import { DEFAULT_MISSION_ICON, MISSIONS_MAX, MISSION_TILE, missionsOf, moved, type Mission } from '../../utils/companyProfile.js';
import MissionModal, { type MissionDraft } from './MissionModal.js';
import ProfileListCard, { ZhLine } from './ProfileListCard.js';

// The Mission card (UI-CONVENTIONS §5 "Settings → Company"): every add, edit, delete and move saves the whole list at once
// (PATCH company_missions, ADR 0070). At most 10.

/** Who a mission's buttons are for: its title, else "mission 2". */
const missionName = (m: Mission, i: number) => m.title ?? `mission ${i + 1}`;

/** What a delete names: the title, else the start of the mission ("Partner with families as equals"), never blank. */
const PREVIEW = 60;
const deletedName = (m: Mission) => {
  if (m.title) return m.title;
  // No full stop of its own: the dialog's sentence brings one.
  const text = m.text.trim().replace(/\s+/g, ' ').replace(/[.。!！?？]+$/, '');
  return text.length > PREVIEW ? `${text.slice(0, PREVIEW).trimEnd()}…` : text;
};

export default function MissionsCard({ missions, canEdit, onStored }: {
  missions: Mission[];
  canEdit: boolean;
  /** Put the list on screen (as the server stored it, or put back after a failed move). */
  onStored: (missions: Mission[]) => void;
}) {
  const { showToast } = useToast();
  /** The open pop-up: index null = a new mission. */
  const [form, setForm] = useState<{ index: number | null } | null>(null);
  const [deleting, setDeleting] = useState<number | null>(null);

  const store = async (next: Mission[]) => {
    const res = await patchSetting('company_missions', next as unknown as Record<string, unknown>[]);
    onStored(missionsOf(res.value));
  };

  const saveForm = async (index: number | null, { mission, position }: MissionDraft) => {
    if (index === null) { await store([...missions, mission]); showToast('Mission added'); return; }
    await store(moved(missions.map((m, i) => (i === index ? mission : m)), index, position));
    showToast('Mission saved');
  };
  /** A new order being saved: until it's stored, the list takes no other change (it would build on an unsaved list). */
  const [ordering, setOrdering] = useState(false);
  const move = async (from: number, to: number) => {
    if (ordering) return;
    const before = missions;
    setOrdering(true);
    onStored(moved(missions, from, to));
    try { await store(moved(before, from, to)); } catch { onStored(before); showToast('Couldn’t save the order.', 'error'); }
    finally { setOrdering(false); }
  };
  const remove = async (index: number) => {
    try {
      await store(missions.filter((_, i) => i !== index));
      showToast('Mission deleted');
    } catch (e) {
      showToast(e instanceof Error && e.message ? e.message : 'Couldn’t delete the mission.', 'error');
      throw e;
    }
  };

  const full = missions.length >= MISSIONS_MAX;
  const gone = deleting === null ? null : missions[deleting];
  return (
    <>
      <ProfileListCard
        title="Mission" count={missions.length} countLabel={`${missions.length} ${missions.length === 1 ? 'mission' : 'missions'}`}
        empty="No missions yet." canEdit={canEdit} busy={ordering}
        add={{ label: 'Add mission', onClick: () => setForm({ index: null }), off: full ? `Up to ${MISSIONS_MAX} missions.` : null }}
        onEdit={index => setForm({ index })} onDelete={setDeleting} onMove={(from, to) => void move(from, to)}
        rows={missions.map((m, i) => ({
          key: `${i}:${m.title ?? ''}:${m.text}`,
          name: missionName(m, i),
          tile: { icon: iconOptionOf(m.icon ?? DEFAULT_MISSION_ICON).icon, ...MISSION_TILE },
          content: (
            <>
              {m.title && <div style={{ fontSize: 13, fontWeight: 700, color: '#0f172a', lineHeight: 1.4 }}>{m.title}</div>}
              <div style={{ fontSize: 13, color: '#334155', lineHeight: 1.45, marginTop: m.title ? 2 : 0 }}>{m.text}</div>
              {m.zh && <ZhLine>{m.zh}</ZhLine>}
            </>
          ),
        }))}
      />
      {form && (
        <MissionModal mission={form.index === null ? null : missions[form.index]} position={form.index ?? missions.length}
          count={missions.length} onSave={draft => saveForm(form.index, draft)} onClose={() => setForm(null)} />
      )}
      {gone && deleting !== null && (
        <DeleteDialog entityType="mission" entityName={deletedName(gone)}
          title={gone.title ? `Delete “${gone.title}”?` : 'Delete this mission?'}
          onConfirm={() => remove(deleting)} onCancel={() => setDeleting(null)} />
      )}
    </>
  );
}
