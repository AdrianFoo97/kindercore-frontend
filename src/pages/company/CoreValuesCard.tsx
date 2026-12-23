import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { saveCoreValues, type CoreValueInUse } from '../../api/settings.js';
import { ApiError } from '../../api/client.js';
import ConfirmDialog from '../../components/common/ConfirmDialog.js';
import { isCoreValueIcon } from '../../constants/coreValueIcons.js';
import { useOnScreen } from '../../hooks/useOnScreen.js';
import type { CoreValue } from '../../types/index.js';
import CoreValueIconButton, { CoreValueIcon } from './CoreValueIconPicker.js';
import TextListEditor, { type IconSlot, type TextRow } from './TextListEditor.js';

/** The longest core value the server takes. */
const MAX_CORE_VALUE_NAME = 191;

/**
 * An icon as it's sent to be saved: a key the set no longer has is left out, so the server keeps it as stored
 * (BR-PTS-278); a pick always sends its key.
 */
const sentIcon = (icon: string | undefined) => (isCoreValueIcon(icon) ? icon : undefined);

/**
 * The core values, each with its icon (ADR 0056). Removing one that earning rules use is asked about first, as they lose it
 * (BR-PTS-157).
 */
export default function CoreValuesCard({ values, isAdmin, onStored }: { values: CoreValue[]; isAdmin: boolean; onStored: (values: CoreValue[]) => void }) {
  const queryClient = useQueryClient();
  const onScreen = useOnScreen();
  /** The question before removed core values come off the rules that use them, and what to do with the answer. */
  const [asking, setAsking] = useState<{ inUse: CoreValueInUse[]; answer: (remove: boolean) => void } | null>(null);
  const askRemove = (inUse: CoreValueInUse[]) => new Promise<boolean>(resolve => {
    setAsking({ inUse, answer: remove => { setAsking(null); resolve(remove); } });
  });
  const saveValues = async (rows: TextRow[], before: TextRow[]) => {
    const sent = rows.map(({ id, name, icon }) => ({ id, name, icon: sentIcon(icon) }));
    // The server says which removed values are in use, so the numbers are right at the moment of saving. Asked again only
    // if a rule was linked to another of them meanwhile.
    const takeOffRules: string[] = [];
    try {
      for (;;) {
        try {
          onStored((await saveCoreValues(sent, before as CoreValue[], takeOffRules)).value);
          break;
        } catch (e) {
          // Left meanwhile: there's nowhere to ask, so it's a save that failed.
          if (!(e instanceof ApiError && e.code === 'CORE_VALUES_IN_USE') || !onScreen.current) throw e;
          const inUse = e.body?.inUse as CoreValueInUse[];
          if (!(await askRemove(inUse))) return false;
          takeOffRules.push(...inUse.map(v => v.id));
        }
      }
      // Every points screen shows the values' names or icons: rules, strengths, moments, the Leaderboard, history.
      void queryClient.invalidateQueries({ predicate: q => String(q.queryKey[0]).startsWith('points-') });
      return true;
    } catch (e) {
      // Changed by someone else: fetch theirs, which Cancel then shows.
      if (e instanceof ApiError && e.code === 'CORE_VALUES_CHANGED') void queryClient.invalidateQueries({ queryKey: ['settings'] });
      throw e;
    }
  };
  const renderIcon = (slot: IconSlot) => (isAdmin
    ? <CoreValueIconButton icon={slot.icon} valueName={slot.rowName} others={slot.others} disabled={slot.disabled} onPick={slot.onPick} />
    : <CoreValueIcon icon={slot.icon} />);

  return (
    <>
      {asking && (
        <ConfirmDialog destructive confirmLabel="Remove" onConfirm={() => asking.answer(true)} onCancel={() => asking.answer(false)}
          title={asking.inUse.length === 1 ? `Remove “${asking.inUse[0].name}”?` : `Remove ${asking.inUse.length} core values?`}
          message={asking.inUse.map(({ id, name, rules }) => (
            <div key={id}>{rules === 1 ? `1 earning rule uses “${name}”. It’ll lose it.` : `${rules} earning rules use “${name}”. They’ll lose it.`}</div>
          ))} />
      )}
      <TextListEditor
        title="Core Values" subtitle="The principles that guide how we work."
        items={values} isAdmin={isAdmin} onSave={saveValues} maxLength={MAX_CORE_VALUE_NAME}
        placeholder="Add a core value…" itemNoun="core value" renderIcon={renderIcon}
      />
    </>
  );
}
