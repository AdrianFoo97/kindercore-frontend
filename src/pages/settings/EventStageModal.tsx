import { useState } from 'react';
import FormModal from '../../components/common/FormModal.js';
import { FormRow } from '../../components/common/FormRow.js';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import type { EventStageOption } from '../../api/schoolEvents.js';
import { eventCountText, stageFormProblem } from './eventStages.js';

// Settings → Event stages → New stage / Edit stage (UI-CONVENTIONS §5; school-events.md BR-EV-39). The name only; edit
// also says how many events are on it and offers Delete (the caller confirms and moves its events). Save is on whenever
// the name is valid — with nothing changed it just closes (user's rule, 2026-12-03).

export default function EventStageModal({ stage, stages, busy, onSave, onDelete, onClose }: {
  /** null = a new stage. */
  stage: EventStageOption | null;
  stages: EventStageOption[];
  busy: boolean;
  onSave: (name: string) => void;
  onDelete?: () => void;
  onClose: () => void;
}) {
  const { isMobile } = useIsMobile();
  const [name, setName] = useState(stage?.name ?? '');
  const [touched, setTouched] = useState(false);
  const problem = stageFormProblem(name, stages, stage?.id ?? null);
  const field: React.CSSProperties = { height: isMobile ? 44 : 36, fontSize: isMobile ? 16 : 14 };
  const save = () => { if (stage && name === stage.name) { onClose(); return; } onSave(name); };

  return (
    <FormModal title={stage ? 'Edit stage' : 'New stage'} onClose={onClose} width={480}
      primary={{ label: busy ? 'Saving…' : stage ? 'Save' : 'Add stage', busy, onClick: save, disabled: !!problem, hint: problem ?? undefined }}
      destructive={stage && onDelete ? { label: 'Delete stage', onClick: onDelete } : undefined}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <FormRow label="Name" htmlFor="stage-name" isMobile={isMobile}>
          <input id="stage-name" autoFocus={!stage} value={name} onChange={e => { setTouched(true); setName(e.target.value); }}
            style={{ width: '100%', ...field, padding: '0 12px', border: '1px solid #e2e8f0', borderRadius: 8, fontFamily: 'inherit', color: '#0f172a', boxSizing: 'border-box' }} />
          {touched && problem && <div role="alert" style={{ marginTop: 6, fontSize: 12, color: '#b91c1c' }}>{problem}</div>}
        </FormRow>
        {stage && (
          <FormRow label="Used by" isMobile={isMobile}>
            <p style={{ margin: 0, fontSize: 13, color: stage.eventCount ? '#0f172a' : '#64748b', lineHeight: isMobile ? undefined : '36px' }}>{eventCountText(stage.eventCount ?? 0)}</p>
          </FormRow>
        )}
      </div>
    </FormModal>
  );
}
