import { useState, type CSSProperties } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { wasRefused } from '../../api/client.js';
import { POINTS_LIMITS, askToUseReward, type RewardRedemption } from '../../api/points.js';
import {
  REWARD_RECEIPT_LIMITS, paidBackText, receiptDateProblem, rmToSen, spentProblem, spentUnfinished,
} from '../../api/rewardReceipts.js';
import AttachmentPicker from '../../components/common/AttachmentPicker.js';
import FormModal from '../../components/common/FormModal.js';
import { useToast } from '../../components/common/Toast.js';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import { useDiscardConfirm } from '../../hooks/useDiscardConfirm.js';
import { useKeptDraft } from '../../hooks/useKeptDraft.js';
import { keptValue, myDraftKey, readDraft } from '../../utils/formDrafts.js';
import { todayInMalaysia } from '../../utils/malaysiaDate.js';
import { receiptRules } from '../medicalClaims/receiptFiles.js';
import { RmBox } from '../settings/points/PointsFields.js';
import { RC, deliveredDay, fmtDay } from './rewardsUi.js';

// Use a received reward (points-rewards.md §6.21, §6.23): a sheet on the phone, a dialog on a computer. Most rewards ask
// for the day they want to use it (optional, today or later, by its last day) and a note (optional), then "Ask to use". A
// receipt reward asks for the receipt (1–3 photos or PDFs), the amount spent (kept as typed), the receipt's date and a
// note, then "Send receipt". HR approves or declines.
// What's typed and picked is kept per reward until the page reloads (ADR 0091): a tap outside or Escape puts the sheet
// aside, Cancel throws it away (asking first when something was typed).

/** What's wrong with the chosen day, or null. Never changes what was picked. */
function dayProblem(day: string, today: string, expiresOn: string | null): string | null {
  if (!day) return null;
  if (day < today) return 'Choose today or a later day.';
  if (expiresOn && day > expiresOn) return `Choose a day by ${fmtDay(expiresOn)}, when it expires.`;
  return null;
}

const PICKER_THEME = { accent: RC.accent, muted: RC.muted, border: '#cbd5e1' } as const;
const RECEIPT_RULES = receiptRules(0, 'The receipt');

export default function UseRewardSheet({ teacherId, reward, onClose }: { teacherId: string; reward: RewardRedemption; onClose: () => void }) {
  return reward.needsReceipt ? <ReceiptSheet teacherId={teacherId} reward={reward} onClose={onClose} /> : <AskSheet teacherId={teacherId} reward={reward} onClose={onClose} />;
}

function useFieldStyles() {
  const { isMobile } = useIsMobile();
  const field: CSSProperties = {
    width: '100%', boxSizing: 'border-box', minHeight: isMobile ? 44 : 36, padding: '8px 12px', borderRadius: 10,
    border: `1px solid ${RC.border}`, background: '#fff', color: RC.heading, fontSize: isMobile ? 16 : 14, fontFamily: 'inherit',
  };
  const label: CSSProperties = { display: 'block', marginBottom: 6, fontSize: 13, fontWeight: 700, color: RC.body };
  return { isMobile, field, label };
}

/** Sent: the owner's list refreshes, the toast names it, the sheet closes. A refusal stays in the sheet in the server's words. */
function useAsk(teacherId: string, done: () => void) {
  const qc = useQueryClient();
  const [refusal, setRefusal] = useState<string | null>(null);
  const onError = (e: Error) => {
    // Expired meanwhile, already asked…: the list refreshes too.
    if (wasRefused(e)) void qc.invalidateQueries({ queryKey: ['points-redemptions', teacherId] });
    setRefusal(wasRefused(e) ? e.message : `Couldn’t send it. ${e.message}`);
  };
  const onSuccess = () => { void qc.invalidateQueries({ queryKey: ['points-redemptions', teacherId] }); done(); };
  return { refusal, setRefusal, onError, onSuccess };
}

/** One kept draft per reward, for the person signed in. */
function useRewardDraft<T>(teacherId: string, reward: RewardRedemption) {
  const key = myDraftKey(teacherId, 'reward-receipt', reward.id);
  const [restored] = useState(() => keptValue(readDraft<T>(key, null)));
  return { key, restored };
}

function AskSheet({ teacherId, reward, onClose }: { teacherId: string; reward: RewardRedemption; onClose: () => void }) {
  const { field, label } = useFieldStyles();
  const { showToast } = useToast();
  const today = todayInMalaysia();
  const draft = useRewardDraft<{ day: string; note: string }>(teacherId, reward);
  const [day, setDay] = useState(draft.restored?.day ?? '');
  const [note, setNote] = useState(draft.restored?.note ?? '');
  const unsaved = !!day || !!note.trim();
  const { settled } = useKeptDraft(draft.key, { day, note }, unsaved);
  const { askDiscard, dialog } = useDiscardConfirm();
  const { refusal, setRefusal, onError, onSuccess } = useAsk(teacherId, () => { settled(); showToast(`Asked to use ${reward.label}`); onClose(); });
  const ask = useMutation({ mutationFn: () => askToUseReward(teacherId, reward.id, { useOn: day || null, note: note.trim() || null }), onSuccess, onError });

  const problem = dayProblem(day, today, reward.expiresOn)
    ?? (note.length > POINTS_LIMITS.useNoteMax ? `Keep the note to ${POINTS_LIMITS.useNoteMax} characters.` : null);

  return (<>
    <FormModal title={`Use ${reward.label}`} onClose={onClose} onCancel={() => askDiscard({ unsaved, onDiscard: () => { settled(); onClose(); } })}
      width={440} cancelLabel="Cancel" accent={RC.accent}
      primary={{ label: ask.isPending ? 'Asking…' : 'Ask to use', onClick: () => { setRefusal(null); ask.mutate(); }, busy: ask.isPending, disabled: !!problem || ask.isPending, hint: problem ?? undefined, tone: RC.accent }}
      problemText={problem ?? refusal ?? undefined}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div>
          <label htmlFor="use-day" style={label}>When <span style={{ fontWeight: 400, color: RC.muted }}>(optional)</span></label>
          <input id="use-day" type="date" value={day} min={today} max={reward.expiresOn ?? undefined}
            onChange={e => { setDay(e.target.value); setRefusal(null); }}
            aria-invalid={!!dayProblem(day, today, reward.expiresOn) || undefined} style={field} />
        </div>
        <NoteField note={note} onChange={n => { setNote(n); setRefusal(null); }} max={POINTS_LIMITS.useNoteMax} field={field} label={label} />
      </div>
    </FormModal>
    {dialog}
  </>);
}

/** A receipt reward (BR-PTS-314 to 317): what's typed is kept as typed; Send receipt waits until each field is right. */
function ReceiptSheet({ teacherId, reward, onClose }: { teacherId: string; reward: RewardRedemption; onClose: () => void }) {
  const { isMobile, field, label } = useFieldStyles();
  const { showToast } = useToast();
  const today = todayInMalaysia();
  // Only files ready to send are kept: one still being prepared is picked again.
  const draft = useRewardDraft<{ files: File[]; spent: string; day: string; note: string }>(teacherId, reward);
  const [files, setFiles] = useState<File[]>(draft.restored?.files ?? []);
  const [preparing, setPreparing] = useState<readonly File[]>([]);
  const [spent, setSpent] = useState(draft.restored?.spent ?? '');
  const [day, setDay] = useState(draft.restored?.day ?? today);
  const [note, setNote] = useState(draft.restored?.note ?? '');
  const unsaved = files.length > 0 || !!spent.trim() || day !== today || !!note.trim();
  const { settled } = useKeptDraft(draft.key, { files, spent, day, note }, unsaved);
  const { askDiscard, dialog } = useDiscardConfirm();
  const { refusal, setRefusal, onError, onSuccess } = useAsk(teacherId, () => { settled(); showToast('Receipt sent'); onClose(); });
  const send = useMutation({
    mutationFn: () => askToUseReward(teacherId, reward.id, { spent: spent.trim(), receiptDate: day, note: note.trim() || null }, files),
    onSuccess, onError,
  });

  const theirsSince = deliveredDay(reward);
  const lastDay = reward.expiresOn;
  const filesMissing = files.length === 0 ? 'Add a photo or PDF of the receipt.' : null;
  const spentWrong = spentProblem(spent);
  const spentQuiet = spentWrong !== null && spentUnfinished(spent);
  const dayWrong = receiptDateProblem(day, { theirsSince, lastDay, today });
  const noteTooLong = note.length > REWARD_RECEIPT_LIMITS.noteMax ? `Keep the note to ${REWARD_RECEIPT_LIMITS.noteMax} characters.` : null;
  const problem = (preparing.length ? 'Getting the receipt ready…' : null) ?? filesMissing ?? spentWrong ?? dayWrong ?? noteTooLong;
  // The amount and the date say what's wrong beside them; the footer says the rest (and a refusal, in the server's words).
  const footerLine = (preparing.length ? 'Getting the receipt ready…' : null) ?? filesMissing ?? noteTooLong ?? (problem ? null : refusal);
  const footerIsError = footerLine !== null && (footerLine === noteTooLong || footerLine === refusal);
  const paidLine = !spentWrong && reward.upToRm ? paidBackText(rmToSen(spent), reward.upToRm) : null;
  const touched = () => setRefusal(null);
  // The latest the picker offers: today, or the last day if that comes first.
  const maxDay = lastDay && lastDay < today ? lastDay : today;

  return (<>
    <FormModal title={`Use ${reward.label}`} onClose={onClose} onCancel={() => askDiscard({ unsaved, onDiscard: () => { settled(); onClose(); } })}
      width={440} cancelLabel="Cancel" accent={RC.accent}
      primary={{ label: send.isPending ? 'Sending…' : 'Send receipt', onClick: () => { touched(); send.mutate(); }, busy: send.isPending, disabled: !!problem || send.isPending, hint: problem ?? undefined, tone: RC.accent }}
      problemText={footerLine ?? undefined} problemTone={footerIsError ? 'error' : 'info'}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div>
          <span style={label}>Receipt</span>
          <AttachmentPicker files={files} onChange={f => { setFiles(f); touched(); }} rules={RECEIPT_RULES} theme={PICKER_THEME}
            disabled={send.isPending} onBusyChange={setPreparing} addLabel="Add a photo or PDF of the receipt" />
        </div>
        <div>
          <label htmlFor="use-spent" style={label}>Amount spent</label>
          <RmBox id="use-spent" mobile={isMobile} value={spent} aria-invalid={(!!spentWrong && !spentQuiet) || undefined}
            aria-describedby="use-spent-line" onChange={e => { setSpent(e.target.value); touched(); }} />
          <span id="use-spent-line" role={paidLine ? 'status' : undefined}
            style={{ display: 'block', marginTop: 4, fontSize: paidLine ? 13 : 12, fontWeight: paidLine || spentQuiet ? 400 : 600, fontVariantNumeric: 'tabular-nums',
              color: paidLine ? RC.sub : spentQuiet ? RC.muted : RC.red }}>
            {paidLine ?? spentWrong}
          </span>
        </div>
        <div>
          <label htmlFor="use-receipt-day" style={label}>Receipt date</label>
          <input id="use-receipt-day" type="date" value={day} min={theirsSince} max={maxDay}
            onChange={e => { setDay(e.target.value); touched(); }} aria-invalid={!!dayWrong || undefined}
            aria-describedby={dayWrong ? 'use-receipt-day-line' : undefined} style={field} />
          {dayWrong && <span id="use-receipt-day-line" role="alert" style={{ display: 'block', marginTop: 4, fontSize: 12, fontWeight: 600, color: RC.red }}>{dayWrong}</span>}
        </div>
        <NoteField note={note} onChange={n => { setNote(n); touched(); }} max={REWARD_RECEIPT_LIMITS.noteMax} field={field} label={label} />
      </div>
      {/* RmBox is the settings box: its focus ring is drawn here. */}
      <style>{`.pts-input:focus { outline: none; border-color: ${RC.accent}; box-shadow: 0 0 0 3px ${RC.accentSoft}; }`}</style>
    </FormModal>
    {dialog}
  </>);
}

function NoteField({ note, onChange, max, field, label }: { note: string; onChange: (note: string) => void; max: number; field: CSSProperties; label: CSSProperties }) {
  return (
    <div>
      <label htmlFor="use-note" style={label}>Note <span style={{ fontWeight: 400, color: RC.muted }}>(optional)</span></label>
      <textarea id="use-note" value={note} rows={3} onChange={e => onChange(e.target.value)} aria-invalid={note.length > max || undefined}
        style={{ ...field, minHeight: 88, resize: 'vertical', lineHeight: 1.45 }} />
    </div>
  );
}
