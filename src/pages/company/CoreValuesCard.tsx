import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { saveCoreValues, type CoreValueInUse } from '../../api/settings.js';
import { ApiError } from '../../api/client.js';
import DeleteDialog from '../../components/common/DeleteDialog.js';
import { useToast } from '../../components/common/Toast.js';
import { iconFor, iconOptionOf, isCoreValueIcon } from '../../constants/coreValueIcons.js';
import type { CoreValue } from '../../types/index.js';
import { moved, valueTile } from '../../utils/companyProfile.js';
import CoreValueModal, { type CoreValueDraft } from './CoreValueModal.js';
import ProfileListCard, { ZhLine } from './ProfileListCard.js';

// The Core values card (UI-CONVENTIONS §5 "Settings → Company"; ADR 0044, 0056, 0070): every add, edit, delete and move
// saves the list at once (PUT company_core_values, with the list as loaded, so nobody's change is undone). Tiles are
// coloured by place in the list. Deleting a value that earning rules use says so first (BR-PTS-157).

const CHANGED_MEANWHILE = 'Someone changed the list meanwhile. Close this and try again.';

/** A value as it's sent to be saved: no id is a new one, which brings its icon (ADR 0070). */
interface SentValue { id?: string; name: string; icon?: string; nameZh: string | null }

/** A stored value as it's sent: an icon no longer in the set is left out (BR-PTS-278), so the server keeps it. */
const sent = ({ id, name, icon, nameZh }: CoreValue): SentValue => ({ id, name, icon: isCoreValueIcon(icon) ? icon : undefined, nameZh: nameZh ?? null });

/** "2 earning rules use “Kindness”. They’ll lose it." */
const inUseLine = ({ name, rules }: CoreValueInUse) =>
  (rules === 1 ? `1 earning rule uses “${name}”. It’ll lose it.` : `${rules} earning rules use “${name}”. They’ll lose it.`);

export default function CoreValuesCard({ values, canEdit, onStored }: {
  values: CoreValue[];
  canEdit: boolean;
  /** Put the list on screen (as the server stored it, or put back after a failed move). */
  onStored: (values: CoreValue[]) => void;
}) {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  /** The open pop-up: index null = a new value. */
  const [form, setForm] = useState<{ index: number | null } | null>(null);
  /** The delete being asked about, and — once the server said rules use it — how many. */
  const [deleting, setDeleting] = useState<{ index: number; inUse: CoreValueInUse | null } | null>(null);

  /** Save `next` against the list as loaded; a refusal says why in words. */
  const store = async (next: SentValue[], takeOffRules: string[] = []) => {
    try {
      onStored((await saveCoreValues(next, values, takeOffRules)).value);
      // Every points screen shows the values' names or icons: rules, strengths, moments, history.
      void queryClient.invalidateQueries({ predicate: q => String(q.queryKey[0]).startsWith('points-') });
    } catch (e) {
      if (e instanceof ApiError && e.code === 'CORE_VALUES_CHANGED') {
        void queryClient.invalidateQueries({ queryKey: ['settings'] });
        throw new Error(CHANGED_MEANWHILE);
      }
      throw e;
    }
  };

  const saveForm = async (index: number | null, { name, nameZh, icon, position }: CoreValueDraft) => {
    const list = values.map(sent);
    if (index === null) {
      await store([...list, { name, icon, nameZh: nameZh || null }]);
      showToast('Core value added');
      return;
    }
    const was = values[index];
    // Left as it opened on a key no longer in the set: still left out, so the server keeps it.
    const keptIcon = !isCoreValueIcon(was.icon) && icon === iconOptionOf(was.icon).key ? undefined : icon;
    const edited = list.map((v, i) => (i === index ? { ...v, name, nameZh: nameZh || null, icon: keptIcon } : v));
    await store(moved(edited, index, position));
    showToast('Core value saved');
  };

  /** A new order being saved: until it's stored, the list takes no other change (it would go with a stale `before` and get a false 409). */
  const [ordering, setOrdering] = useState(false);
  const move = async (from: number, to: number) => {
    if (ordering) return;
    const before = values;
    setOrdering(true);
    onStored(moved(values, from, to));
    try { await store(moved(before.map(sent), from, to)); } catch { onStored(before); showToast('Couldn’t save the order.', 'error'); }
    finally { setOrdering(false); }
  };

  const remove = async () => {
    if (!deleting) return;
    const gone = values[deleting.index];
    try {
      await store(values.filter((_, i) => i !== deleting.index).map(sent), deleting.inUse ? [gone.id] : []);
      showToast('Core value deleted');
    } catch (e) {
      // Rules use it: say how many, and the next Delete takes it off them.
      const inUse = e instanceof ApiError && e.code === 'CORE_VALUES_IN_USE' ? (e.body?.inUse as CoreValueInUse[] | undefined)?.find(v => v.id === gone.id) : undefined;
      if (inUse) setDeleting({ index: deleting.index, inUse });
      else showToast(e instanceof Error && e.message ? e.message : 'Couldn’t delete the core value.', 'error');
      throw e;
    }
  };

  const gone = deleting ? values[deleting.index] : null;
  return (
    <>
      <ProfileListCard
        title="Core values" count={values.length} countLabel={`${values.length} ${values.length === 1 ? 'core value' : 'core values'}`}
        empty="No core values yet." canEdit={canEdit} busy={ordering}
        add={{ label: 'Add value', onClick: () => setForm({ index: null }) }}
        onEdit={index => setForm({ index })} onDelete={index => setDeleting({ index, inUse: null })} onMove={(from, to) => void move(from, to)}
        rows={values.map((v, i) => ({
          key: v.id,
          name: v.name,
          tile: { icon: iconFor(v.icon), ...valueTile(i) },
          content: (
            <>
              <div style={{ fontSize: 13, fontWeight: 600, color: '#0f172a', lineHeight: 1.4 }}>{v.name}</div>
              {v.nameZh && <ZhLine>{v.nameZh}</ZhLine>}
            </>
          ),
        }))}
      />
      {form && (
        <CoreValueModal value={form.index === null ? null : values[form.index]} position={form.index ?? values.length}
          others={values.filter((_, i) => i !== form.index)} onSave={draft => saveForm(form.index, draft)} onClose={() => setForm(null)} />
      )}
      {deleting && gone && (
        <DeleteDialog entityType="core value" entityName={gone.name} title={`Delete “${gone.name}”?`}
          consequence={deleting.inUse ? inUseLine(deleting.inUse) : undefined}
          onConfirm={remove} onCancel={() => setDeleting(null)} />
      )}
    </>
  );
}
