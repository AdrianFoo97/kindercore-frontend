import { useState, type CSSProperties } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { wasRefused } from '../../api/client.js';
import { POINTS_LIMITS, askToUseReward, type RewardRedemption } from '../../api/points.js';
import FormModal from '../../components/common/FormModal.js';
import { useToast } from '../../components/common/Toast.js';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import { todayInMalaysia } from '../../utils/malaysiaDate.js';
import { RC, fmtDay } from './rewardsUi.js';

// Use a received reward (points-rewards.md): a sheet on the phone, a dialog on a computer — the day they want to use it
// (optional, today or later, by its last day) and a note (optional), then "Ask to use". HR approves or declines.

/** What's wrong with the chosen day, or null. Never changes what was picked. */
function dayProblem(day: string, today: string, expiresOn: string | null): string | null {
  if (!day) return null;
  if (day < today) return 'Choose today or a later day.';
  if (expiresOn && day > expiresOn) return `Choose a day by ${fmtDay(expiresOn)}, when it expires.`;
  return null;
}

export default function UseRewardSheet({ teacherId, reward, onClose }: { teacherId: string; reward: RewardRedemption; onClose: () => void }) {
  const { isMobile } = useIsMobile();
  const qc = useQueryClient();
  const { showToast } = useToast();
  const today = todayInMalaysia();
  const [day, setDay] = useState('');
  const [note, setNote] = useState('');
  const [refusal, setRefusal] = useState<string | null>(null);

  const ask = useMutation({
    mutationFn: () => askToUseReward(teacherId, reward.id, { useOn: day || null, note: note.trim() || null }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['points-redemptions', teacherId] });
      showToast(`Asked to use ${reward.label}`);
      onClose();
    },
    onError: (e: Error) => {
      // A refusal (expired meanwhile, already asked…) stays in the sheet in the server's words; the list refreshes.
      if (wasRefused(e)) void qc.invalidateQueries({ queryKey: ['points-redemptions', teacherId] });
      setRefusal(wasRefused(e) ? e.message : `Couldn’t send it. ${e.message}`);
    },
  });

  const problem = dayProblem(day, today, reward.expiresOn)
    ?? (note.length > POINTS_LIMITS.useNoteMax ? `Keep the note to ${POINTS_LIMITS.useNoteMax} characters.` : null);
  const field: CSSProperties = {
    width: '100%', boxSizing: 'border-box', minHeight: isMobile ? 44 : 36, padding: '8px 12px', borderRadius: 10,
    border: `1px solid ${RC.border}`, background: '#fff', color: RC.text, fontSize: isMobile ? 16 : 14, fontFamily: 'inherit',
  };
  const label: CSSProperties = { display: 'block', marginBottom: 6, fontSize: 13, fontWeight: 700, color: RC.strong };

  return (
    <FormModal title={`Use ${reward.label}`} onClose={onClose} width={440} cancelLabel="Cancel"
      primary={{ label: ask.isPending ? 'Asking…' : 'Ask to use', onClick: () => { setRefusal(null); ask.mutate(); }, busy: ask.isPending, disabled: !!problem || ask.isPending, hint: problem ?? undefined, tone: RC.accent }}
      problemText={problem ?? refusal ?? undefined}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div>
          <label htmlFor="use-day" style={label}>When <span style={{ fontWeight: 400, color: RC.muted }}>(optional)</span></label>
          <input id="use-day" type="date" value={day} min={today} max={reward.expiresOn ?? undefined}
            onChange={e => { setDay(e.target.value); setRefusal(null); }}
            aria-invalid={!!dayProblem(day, today, reward.expiresOn) || undefined} style={field} />
        </div>
        <div>
          <label htmlFor="use-note" style={label}>Note <span style={{ fontWeight: 400, color: RC.muted }}>(optional)</span></label>
          <textarea id="use-note" value={note} rows={3} onChange={e => { setNote(e.target.value); setRefusal(null); }}
            aria-invalid={note.length > POINTS_LIMITS.useNoteMax || undefined}
            style={{ ...field, minHeight: 88, resize: 'vertical', lineHeight: 1.45 }} />
        </div>
      </div>
    </FormModal>
  );
}
