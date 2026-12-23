import { useEffect, useId, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCircleInfo, faFilePdf, faImage, faXmark } from '@fortawesome/free-solid-svg-icons';
import FormModal from '../../components/common/FormModal.js';
import ConfirmDialog from '../../components/common/ConfirmDialog.js';
import SearchSelect, { type SearchOption } from '../../components/common/SearchSelect.js';
import AttachmentPicker from '../../components/common/AttachmentPicker.js';
import LoadingSpinner from '../../components/common/LoadingSpinner.js';
import { useToast } from '../../components/common/Toast.js';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import { useDelayedFlag } from '../../hooks/useDelayedFlag.js';
import { todayInMalaysia } from '../../utils/malaysiaDate.js';
import { ApiError } from '../../api/client.js';
import {
  MEDICAL_CLAIM_LIMITS, editClaim, newCreateKey, fetchClaimHistory, fetchClaimRoom, invalidateMedical, markClaimNotPaid, markClaimPaid,
  medicalHistoryKey, medicalRoomKey, recordClaim, type ClaimStaffOption, type HrClaim, type Receipt,
} from '../../api/medicalClaims.js';
import { firstNameOf } from '../hr/points/pointsHrUi.js';
import {
  amountProblem, amountUnfinished, claimFormProblem, dayText, historyText, isDay, senInput, senOf, senText, visitDateProblem, willApproveText,
  type ClaimDraft, type PersonDates,
} from './claimWords.js';
import { receiptRules } from './receiptFiles.js';
import { Field, HR, MoneyBox, failText, fieldStyle, isStale } from './claimUi.js';

// Medical claims' pop-ups (UI-CONVENTIONS §5 "Medical claims"): record / edit a claim, mark it paid, mark it not paid,
// and its history. HR only (BR-MED-1); nobody acts on their own claim (BR-MED-20 — the server refuses it too). Every
// save refreshes HR's lists and the person's own page.

/** Whose claim the form is for, with the dates a visit must fall between (BR-MED-9). */
export type ClaimPerson = { id: string } & PersonDates;

const OWN_CLAIM = 'You can’t record or change your own medical claims.';

/** The staff a holder can record for: leavers only while searched (BR-MED-29); themselves shown, not pickable. */
function staffOptions(staff: ClaimStaffOption[], ownTeacherId: string | null): SearchOption[] {
  return staff.map(s => ({
    value: s.id, label: s.name, searchOnly: !s.current,
    ...(s.id === ownTeacherId ? { disabled: true, why: 'You' } : {}),
  }));
}

/**
 * Record a claim, or edit one (UC-MED-3, 5). `person` fixes who it's for (a staff record, or an edit); otherwise the first
 * field picks them from `staff`. What it will approve is shown beside the main action, from the server's figures for the
 * visit date's period; the saved figure is the server's (BR-MED-14).
 */
export function ClaimFormModal({ claim, person, staff, ownTeacherId, onClose }: {
  claim?: HrClaim; person?: ClaimPerson; staff?: ClaimStaffOption[]; ownTeacherId: string | null; onClose: () => void;
}) {
  const { isMobile } = useIsMobile();
  const { showToast } = useToast();
  const qc = useQueryClient();
  const ids = useId();
  const today = todayInMalaysia();
  const [draft, setDraft] = useState<ClaimDraft>({
    teacherId: person?.id ?? '', visitDate: claim?.visitDate ?? '', clinic: claim?.clinic ?? '',
    amount: claim ? senInput(claim.amountSen) : '', note: claim?.note ?? '',
  });
  const [kept, setKept] = useState<Receipt[]>(claim?.receipts ?? []);
  const [files, setFiles] = useState<File[]>([]);
  const [preparing, setPreparing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  // Already recorded under this pop-up's key, differently: the server's words, Close only.
  const [settled, setSettled] = useState<string | null>(null);
  // One key for this pop-up and person, kept across retries (BR-MED-33): a send whose answer was lost, sent again, finds
  // the claim already saved. Picking someone else, or a new pop-up, starts a new key.
  const [createKey, setCreateKey] = useState(newCreateKey);
  const set = (patch: Partial<ClaimDraft>) => {
    if (patch.teacherId !== undefined && patch.teacherId !== draft.teacherId) setCreateKey(newCreateKey());
    setDraft(d => ({ ...d, ...patch })); setFailure(null);
  };

  const picked = staff?.find(s => s.id === draft.teacherId);
  const who: ClaimPerson | null = person ?? (picked ? { id: picked.id, name: picked.name, joinDate: picked.joinDate, lastWorkingDay: picked.lastWorkingDay } : null);
  const first = who ? firstNameOf(who.name) : null;
  const own = !!draft.teacherId && draft.teacherId === ownTeacherId;
  const problem = own ? { text: OWN_CLAIM, tone: 'wrong' as const } : claimFormProblem(draft, who, today);
  const amountSen = senOf(draft.amount);

  // What's left in the visit date's period, once person and date are good (the server's figures, this claim left out).
  const dateOk = !!who && isDay(draft.visitDate) && !visitDateProblem(draft.visitDate, who, today);
  const room = useQuery({
    queryKey: medicalRoomKey(draft.teacherId, draft.visitDate, claim?.id ?? null),
    queryFn: () => fetchClaimRoom(draft.teacherId, draft.visitDate, claim?.id ?? null),
    enabled: dateOk && !own,
  });
  const notice = dateOk && amountSen !== null && amountSen > 0 && room.data?.setUp
    ? <span><FontAwesomeIcon icon={faCircleInfo} style={{ color: HR.muted, marginRight: 6 }} />{willApproveText(amountSen, room.data.leftSen)}</span>
    : undefined;

  const save = async () => {
    if (busy || problem || preparing || amountSen === null) return;
    setBusy(true); setFailure(null);
    const body = { visitDate: draft.visitDate, clinic: draft.clinic.trim(), amountSen, note: draft.note.trim() };
    try {
      if (claim) await editClaim(claim.teacherId, claim.id, { ...body, version: claim.version, keepFileIds: kept.map(r => r.id) }, files);
      else await recordClaim(draft.teacherId, { ...body, createKey }, files);
      showToast(claim ? 'Saved' : 'Claim recorded');
      void invalidateMedical(qc, draft.teacherId);
      onClose();
    } catch (e) {
      setBusy(false);
      if (e instanceof ApiError && e.code === 'CLAIM_ALREADY_RECORDED') {
        // A retry that differs from what this pop-up already recorded: nothing changed; Edit does that.
        setSettled(e.message);
        void invalidateMedical(qc, draft.teacherId);
      } else if (isStale(e)) {
        // Changed, paid or gone meanwhile (or no limit any more): say so, show the fresh copy.
        showToast(failText(e, 'This claim changed.'), 'info');
        void invalidateMedical(qc, draft.teacherId);
        onClose();
      } else {
        // It may have gone through: the lists show what was saved. Recording again with this pop-up is safe (its key).
        void invalidateMedical(qc, draft.teacherId);
        setFailure(failText(e, claim ? 'Couldn’t save the claim. Check the list before trying again.' : 'Couldn’t record the claim. Pressing Record again won’t record it twice.'));
      }
    }
  };

  if (settled) {
    return (
      <FormModal title="Record claim" subtitle={who?.name} onClose={onClose} width={560}>
        <p role="alert" style={{ margin: 0, fontSize: 13, color: HR.text }}>{settled}</p>
      </FormModal>
    );
  }
  const field: React.CSSProperties = { ...fieldStyle(isMobile), width: '100%' };
  const shownProblem = failure ?? (problem?.text || undefined);
  const tone = failure || problem?.tone === 'wrong' ? 'error' : 'info';
  const dateWrong = !!draft.visitDate && (!isDay(draft.visitDate) || !!visitDateProblem(draft.visitDate, who, today));
  const amountWrong = !amountUnfinished(draft.amount) && !!amountProblem(draft.amount, 1, '');
  return (
    <FormModal title={claim ? 'Edit claim' : 'Record claim'} subtitle={person ? person.name : undefined} onClose={onClose} width={560}
      primary={{
        // The phone sheet's title already says "Record claim": its button says just "Record".
        label: busy ? (claim ? 'Saving…' : 'Recording…') : claim ? 'Save' : isMobile ? 'Record' : 'Record claim', onClick: () => void save(), busy,
        disabled: !!problem || preparing, hint: problem?.text ?? (preparing ? 'Getting the receipt ready…' : undefined),
      }}
      problemText={shownProblem} problemTone={tone} notice={notice}>
      <div style={{ display: 'grid', gap: 16 }}>
        {!person && staff && (
          <Field label="Staff" htmlFor={`${ids}-staff`}>
            <SearchSelect id={`${ids}-staff`} options={staffOptions(staff, ownTeacherId)} value={draft.teacherId}
              onChange={v => set({ teacherId: v })} placeholder="Choose staff" noMatches="No staff match." />
          </Field>
        )}
        <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: 16 }}>
          <Field label="Date of visit" htmlFor={`${ids}-date`}>
            <input id={`${ids}-date`} type="date" value={draft.visitDate} max={today} onChange={e => set({ visitDate: e.target.value })}
              aria-invalid={dateWrong || undefined} style={{ ...field, ...(dateWrong ? { borderColor: HR.red } : {}) }} />
          </Field>
          <Field label="Amount claimed" htmlFor={`${ids}-amount`}>
            <MoneyBox id={`${ids}-amount`} value={draft.amount} onChange={v => set({ amount: v })} isMobile={isMobile}
              invalid={amountWrong} />
          </Field>
        </div>
        <Field label="Clinic" htmlFor={`${ids}-clinic`}>
          <input id={`${ids}-clinic`} value={draft.clinic} onChange={e => set({ clinic: e.target.value })} placeholder="e.g. Klinik Mediviron"
            autoComplete="off" style={{ ...field, ...(draft.clinic.trim().length > MEDICAL_CLAIM_LIMITS.clinicMax ? { borderColor: HR.red } : {}) }} />
        </Field>
        <div>
          <span style={{ display: 'block', marginBottom: 6, fontSize: 13, fontWeight: 600, color: HR.text }}>Receipt</span>
          {kept.length > 0 && <KeptReceipts receipts={kept} disabled={busy} onRemove={id => setKept(k => k.filter(r => r.id !== id))} isMobile={isMobile} />}
          {kept.length < MEDICAL_CLAIM_LIMITS.maxReceipts && (
            <AttachmentPicker files={files} onChange={setFiles} rules={receiptRules(kept.length)} disabled={busy}
              theme={{ accent: HR.accent, muted: HR.muted, border: '#cbd5e1' }} addLabel="Add a photo or PDF"
              onBusyChange={p => setPreparing(p.length > 0)} />
          )}
        </div>
        <Field label={first ? `Note to ${first}` : 'Note to staff'} htmlFor={`${ids}-note`}>
          <textarea id={`${ids}-note`} rows={3} value={draft.note} onChange={e => set({ note: e.target.value })}
            style={{ ...field, padding: '8px 12px', resize: 'vertical', ...(draft.note.trim().length > MEDICAL_CLAIM_LIMITS.noteMax ? { borderColor: HR.red } : {}) }} />
        </Field>
      </div>
    </FormModal>
  );
}

/** The receipts an edited claim already has, each with a remove (takes effect on Save). */
function KeptReceipts({ receipts, onRemove, disabled, isMobile }: { receipts: Receipt[]; onRemove: (id: string) => void; disabled: boolean; isMobile: boolean }) {
  return (
    <ul style={{ listStyle: 'none', margin: '0 0 8px', padding: 0, display: 'grid', gap: 6 }}>
      {receipts.map(r => (
        <li key={r.id} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '0 4px 0 10px', minHeight: isMobile ? 44 : 36, border: `1px solid ${HR.border}`, borderRadius: 8 }}>
          <FontAwesomeIcon icon={r.kind === 'pdf' ? faFilePdf : faImage} style={{ color: HR.muted, fontSize: 13 }} />
          <span style={{ flex: 1, minWidth: 0, fontSize: 13, color: HR.text, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.name}</span>
          <button type="button" aria-label={`Remove ${r.name}`} disabled={disabled} onClick={() => onRemove(r.id)} style={{
            width: isMobile ? 44 : 28, height: isMobile ? 44 : 28, border: 'none', borderRadius: 6, background: 'none', color: HR.muted,
            cursor: disabled ? 'default' : 'pointer',
          }}>
            <FontAwesomeIcon icon={faXmark} />
          </button>
        </li>
      ))}
    </ul>
  );
}

/** Mark a claim as paid (UC-MED-6): the day it was paid (today by default, not after) and an optional reference. */
export function MarkPaidModal({ claim, onClose }: { claim: HrClaim; onClose: () => void }) {
  const { isMobile } = useIsMobile();
  const { showToast } = useToast();
  const qc = useQueryClient();
  const ids = useId();
  const today = todayInMalaysia();
  const [paidOn, setPaidOn] = useState(today);
  const [reference, setReference] = useState('');
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const problem = !isDay(paidOn) ? 'Add the date paid.'
    : paidOn > today ? 'The date paid can’t be in the future.'
    : paidOn < claim.visitDate ? 'The date paid can’t be before the visit date.'
    : reference.trim().length > MEDICAL_CLAIM_LIMITS.referenceMax ? `Use ${MEDICAL_CLAIM_LIMITS.referenceMax} characters or fewer for the reference.`
    : null;
  const save = async () => {
    if (busy || problem) return;
    setBusy(true); setFailure(null);
    try {
      await markClaimPaid(claim.teacherId, claim.id, { paidOn, reference: reference.trim(), version: claim.version });
      showToast('Marked as paid');
      void invalidateMedical(qc, claim.teacherId);
      onClose();
    } catch (e) {
      setBusy(false);
      if (isStale(e)) { showToast(failText(e, 'This claim changed.'), 'info'); void invalidateMedical(qc, claim.teacherId); onClose(); }
      else setFailure(failText(e, 'Couldn’t mark it as paid. Check the list before trying again.'));
    }
  };
  const field: React.CSSProperties = { ...fieldStyle(isMobile), width: '100%' };
  return (
    <FormModal title="Mark as paid" subtitle={`${firstNameOf(claim.teacherName)} · ${senText(claim.approvedSen)}`} onClose={onClose} width={400}
      primary={{ label: busy ? 'Saving…' : 'Mark as paid', onClick: () => void save(), busy, disabled: !!problem, hint: problem ?? undefined }}
      problemText={failure ?? problem ?? undefined} problemTone="error">
      <div style={{ display: 'grid', gap: 16 }}>
        <Field label="Date paid" htmlFor={`${ids}-paid`}>
          <input id={`${ids}-paid`} type="date" value={paidOn} min={claim.visitDate} max={today} onChange={e => { setPaidOn(e.target.value); setFailure(null); }} style={field} />
        </Field>
        <Field label="Reference" htmlFor={`${ids}-ref`}>
          <input id={`${ids}-ref`} value={reference} onChange={e => { setReference(e.target.value); setFailure(null); }} placeholder="e.g. a transfer number"
            autoComplete="off" style={{ ...field, ...(reference.trim().length > MEDICAL_CLAIM_LIMITS.referenceMax ? { borderColor: HR.red } : {}) }} />
        </Field>
      </div>
    </FormModal>
  );
}

/** Mark a paid claim as not paid (UC-MED-7): it goes back to To pay; the reason is required and kept in its history. */
export function NotPaidDialog({ claim, onClose }: { claim: HrClaim; onClose: () => void }) {
  const { isMobile } = useIsMobile();
  const { showToast } = useToast();
  const qc = useQueryClient();
  const ids = useId();
  const today = todayInMalaysia();
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const tooLong = reason.trim().length > MEDICAL_CLAIM_LIMITS.reasonMax;
  // The only field: focus it (the dialog first puts focus on Cancel).
  const box = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { box.current?.focus(); }, []);
  const save = async () => {
    if (busy || !reason.trim() || tooLong) return;
    setBusy(true); setFailure(null);
    try {
      await markClaimNotPaid(claim.teacherId, claim.id, { reason: reason.trim(), version: claim.version });
      showToast('Marked as not paid');
      void invalidateMedical(qc, claim.teacherId);
      onClose();
    } catch (e) {
      setBusy(false);
      if (isStale(e)) { showToast(failText(e, 'This claim changed.'), 'info'); void invalidateMedical(qc, claim.teacherId); onClose(); }
      else setFailure(failText(e, 'Couldn’t mark it as not paid. Check the list before trying again.'));
    }
  };
  return (
    <ConfirmDialog size="md" title={`Mark ${firstNameOf(claim.teacherName)}’s claim from ${dayText(claim.visitDate, today)} as not paid?`}
      confirmLabel="Mark as not paid" loadingLabel="Saving…" loading={busy} disabled={!reason.trim() || tooLong}
      onConfirm={() => void save()} onCancel={onClose}
      message={
        <div style={{ textAlign: 'left' }}>
          <p style={{ margin: '0 0 12px' }}>It goes back to To pay.</p>
          <label htmlFor={`${ids}-reason`} style={{ display: 'block', marginBottom: 4, fontSize: 13, fontWeight: 600, color: HR.text }}>Reason</label>
          <textarea id={`${ids}-reason`} ref={box} rows={3} value={reason} onChange={e => { setReason(e.target.value); setFailure(null); }} aria-invalid={tooLong || undefined}
            style={{ ...fieldStyle(isMobile), width: '100%', padding: '8px 12px', resize: 'vertical', ...(tooLong ? { borderColor: HR.red } : {}) }} />
          {tooLong && <p role="alert" style={{ margin: '4px 0 0', fontSize: 12, color: HR.red }}>Use {MEDICAL_CLAIM_LIMITS.reasonMax} characters or fewer.</p>}
          {failure && <p role="alert" style={{ margin: '8px 0 0', fontSize: 12, color: HR.red }}>{failure}</p>}
        </div>
      } />
  );
}

/** A claim's history (BR-MED-19), newest first, read-only. */
export function HistoryModal({ claim, onClose }: { claim: HrClaim; onClose: () => void }) {
  const today = todayInMalaysia();
  const q = useQuery({ queryKey: medicalHistoryKey(claim.teacherId, claim.id), queryFn: () => fetchClaimHistory(claim.teacherId, claim.id) });
  const slow = useDelayedFlag(q.isPending);
  return (
    <FormModal title="History" subtitle={`${firstNameOf(claim.teacherName)} · ${dayText(claim.visitDate, today)}`} onClose={onClose} width={480}>
      {q.isPending ? <div style={{ minHeight: 80, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{slow && <LoadingSpinner inline />}</div>
        : q.isError ? (
          <p role="alert" style={{ margin: 0, fontSize: 13, color: HR.text }}>
            Couldn’t load the history.{' '}
            <button type="button" onClick={() => void q.refetch()} style={{ padding: 0, border: 'none', background: 'none', color: HR.accent, fontSize: 13, fontWeight: 700, fontFamily: 'inherit', cursor: 'pointer' }}>Retry</button>
          </p>
        ) : (
          <ol style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 12 }}>
            {q.data.map((line, i) => {
              const { text, when } = historyText(line, today);
              return (
                <li key={i}>
                  <span style={{ display: 'block', fontSize: 13, color: HR.text, overflowWrap: 'anywhere' }}>{text}</span>
                  <span style={{ display: 'block', marginTop: 2, fontSize: 12, color: HR.muted }}>{when}</span>
                </li>
              );
            })}
          </ol>
        )}
    </FormModal>
  );
}
