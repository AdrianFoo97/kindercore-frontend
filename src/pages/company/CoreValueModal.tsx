import { useMemo, useState } from 'react';
import FormModal from '../../components/common/FormModal.js';
import SearchableIconChoices from '../../components/common/SearchableIconChoices.js';
import { CORE_VALUE_ICONS, CORE_VALUE_ICONS_PER_ROW, iconOptionOf, isCoreValueIcon, suggestedIcons } from '../../constants/coreValueIcons.js';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import type { CoreValue } from '../../types/index.js';
import { CORE_VALUE_NAME_MAX, lengthProblem, takenNameProblem } from '../../utils/companyProfile.js';
import { FieldPair, PositionField, TextField, fieldLabel } from './companyParts.js';
import { sharedIconLine } from './coreValueIconWords.js';

// Add core value / Edit core value (UI-CONVENTIONS §5 "Settings → Company" → Pop-ups): the name and its Chinese, and the
// icon — required, chosen from the searchable grid inline. Nothing is picked on Add: icons that suit the typed name are
// listed first, never chosen (user, 2026-12-29). On Edit, the Position. Saved by the caller, which keeps the pop-up open
// with the reason when the save is refused.

export interface CoreValueDraft { name: string; nameZh: string; icon: string; position: number }

export default function CoreValueModal({ value, position, others, onSave, onClose }: {
  /** null: a new value. */
  value: CoreValue | null;
  /** Edit: where it sits now (0-based). */
  position: number;
  /** Every other value: for the "already a core value" checks and the "has this icon too" caption. */
  others: CoreValue[];
  /** Resolves once saved; rejects with the reason to show. */
  onSave: (draft: CoreValueDraft) => Promise<void>;
  onClose: () => void;
}) {
  const { isMobile } = useIsMobile();
  const [name, setName] = useState(value?.name ?? '');
  const [nameZh, setNameZh] = useState(value?.nameZh ?? '');
  // Edit opens on the value's icon (one since taken out of the set shows as the heart, as everywhere).
  const [icon, setIcon] = useState<string | null>(value ? iconOptionOf(value.icon).key : null);
  const [at, setAt] = useState(position);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);

  const nameWrong = lengthProblem(name, CORE_VALUE_NAME_MAX) ?? takenNameProblem(name, others, 'name');
  const zhWrong = lengthProblem(nameZh, CORE_VALUE_NAME_MAX) ?? takenNameProblem(nameZh, others, 'nameZh');
  const wrong = nameWrong ?? zhWrong;
  const problem = !name.trim() ? 'Enter a name.' : wrong ?? (icon ? null : 'Choose an icon.');

  const marked = useMemo(() => new Set(others.map(v => iconOptionOf(v.icon).key)), [others]);
  const sharedWith = (key: string) => sharedIconLine(others.filter(v => iconOptionOf(v.icon).key === key).map(v => v.name));
  const suggested = useMemo(() => suggestedIcons(name), [name]);
  const edited = (set: (v: string) => void) => (v: string) => { set(v); setFailed(null); };

  const save = async () => {
    if (!icon || !isCoreValueIcon(icon)) return;
    setSaving(true); setFailed(null);
    try {
      await onSave({ name, nameZh, icon, position: at });
      onClose();
    } catch (e) {
      setFailed(e instanceof Error && e.message ? e.message : 'Couldn’t save the core value.');
      setSaving(false);
    }
  };

  return (
    <FormModal title={value ? 'Edit core value' : 'Add core value'} width={640} onClose={onClose}
      primary={{ label: saving ? (value ? 'Saving…' : 'Adding…') : (value ? 'Save' : 'Add'), onClick: () => void save(), busy: saving, disabled: !!problem }}
      problemText={failed ?? problem ?? undefined} problemTone={failed || wrong ? 'error' : 'info'}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <FieldPair phone={isMobile}>
          <TextField id="value-name" label="Name" value={name} onChange={edited(setName)} problem={nameWrong} phone={isMobile} />
          <TextField id="value-name-zh" label="Name in Chinese" zh value={nameZh} onChange={edited(setNameZh)} problem={zhWrong} phone={isMobile} />
        </FieldPair>
        <div role="group" aria-labelledby="value-icon-label">
          <span id="value-icon-label" style={fieldLabel}>Icon</span>
          <SearchableIconChoices options={CORE_VALUE_ICONS} perRow={CORE_VALUE_ICONS_PER_ROW.desktop}
            chosen={icon} title={name.trim() ? `Icon for ${name.trim()}` : 'Icon for the new core value'} phone={isMobile}
            marked={marked} noteFor={sharedWith} suggested={suggested}
            onChoose={key => { setIcon(key); setFailed(null); }} />
        </div>
        {value && others.length > 0 && (
          <PositionField id="value-position" at={at} count={others.length + 1} onChange={setAt} phone={isMobile} />
        )}
      </div>
    </FormModal>
  );
}
