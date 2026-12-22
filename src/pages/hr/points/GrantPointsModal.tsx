import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faArrowUpRightFromSquare, faBell } from '@fortawesome/free-solid-svg-icons';
import FormModal from '../../../components/common/FormModal.js';
import { FormRow } from '../../../components/common/FormRow.js';
import MultiSearchSelect from '../../../components/common/MultiSearchSelect.js';
import type { SearchOption } from '../../../components/common/SearchSelect.js';
import { useToast } from '../../../components/common/Toast.js';
import { useIsMobile } from '../../../hooks/useIsMobile.js';
import { ApiError, wasRefused } from '../../../api/client.js';
import {
  POINTS_LIMITS, fetchEarningRules, fetchStaffPoints, grantPoints, invalidatePoints, pointsProblem, staffPointsKey,
  type PointsEarningRule, type StaffPointsRow, type StaffPointsViewer,
} from '../../../api/points.js';
import { useSignedInUser } from '../../../utils/signedInUser.js';
import { todayInMalaysia } from '../../../utils/malaysiaDate.js';
import { leftDayText } from '../../../utils/lastDay.js';
import { FieldHint, HR, LimitHint, SHORT_REFUSAL, fieldStyle, firstNameOf, limitBorder, listNames } from './pointsHrUi.js';
import { joinNames } from '../../../utils/coreValues.js';
import { tooLongText } from '../../../utils/tooLongText.js';
import { forgetRequestId, purposeOf, requestIdFor, usedUp } from '../../../utils/requestIds.js';
import { earlierGrantLine, earlierOf, idWasUsed, type Earlier } from './sentTwice.js';

// Grant points (FB-102 F1 §5.1): to one or several staff at once, for an earning rule (its points, locked) or another
// reason (typed). One call per person, in turn; anyone already granted leaves the list, so nobody is granted twice.

const OTHER = 'other';

export default function GrantPointsModal({ staff, viewer, initial = [], onClose }: {
  /** Current staff on the reader's list; those outside their line show only when searched for, and can't be picked. */
  staff: StaffPointsRow[];
  viewer: StaffPointsViewer;
  /** Pre-picked (from a row's ⋯ or a person's page). */
  initial?: string[];
  onClose: () => void;
}) {
  const { isMobile } = useIsMobile();
  const qc = useQueryClient();
  const { showToast } = useToast();
  const ids = useId();
  const today = todayInMalaysia();
  const me = useSignedInUser();
  const rules = useQuery({ queryKey: ['points-rules'], queryFn: fetchEarningRules });
  // Staff who have left show while a search finds them, greyed, so "where's Mei?" has an answer.
  const leavers = useQuery({ queryKey: staffPointsKey(true), queryFn: () => fetchStaffPoints(true) });

  const [picked, setPicked] = useState<string[]>(initial);
  /**
   * What it's for: nothing yet, another reason, or a rule as it was when picked. A refresh of the list must not change it:
   * new points would go through unnoticed, and a rule only switched off meanwhile still grants. Only the server's refusal
   * changes it (BR-PTS-161).
   */
  const [choice, setChoice] = useState<PointsEarningRule | typeof OTHER | null>(null);
  const rule = choice === OTHER ? null : choice;
  const ruleId = choice === OTHER ? OTHER : choice?.id ?? '';
  const forBox = useRef<HTMLSelectElement>(null);
  /** What takes the focus when a send fails, as the fields are off until then: where it was, or For when they must choose again. */
  const focusNext = useRef<Element | null>(null);
  const [reason, setReason] = useState('');
  const [pointsText, setPointsText] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  /** Only news (an earlier send went through) reads as info; anything that failed is an error (ADR 0047). */
  const [failureTone, setFailureTone] = useState<'error' | 'info'>('error');
  /** Someone was granted from this pop-up: Cancel reads "Close". */
  const [grantedAny, setGrantedAny] = useState(false);

  const live = (rules.data ?? []).filter(r => r.active);
  // The picked one stays in the list, as picked.
  const choices = rule && !live.some(r => r.id === rule.id) ? [rule, ...live] : live.map(r => (r.id === rule?.id ? rule : r));
  const choose = (id: string) => { setChoice(id === OTHER ? OTHER : choices.find(r => r.id === id) ?? null); setFailure(null); };
  const options = useMemo<SearchOption[]>(() => [
    ...staff.filter(s => !s.changeRefusal).map(s => ({ value: s.teacherId, label: s.name, hint: s.positionName ?? undefined })),
    // Outside the reader's line (ADR 0042): found by a search, so "where's Mei?" has an answer, but never picked.
    ...staff.filter(s => s.changeRefusal).map(s => ({
      value: s.teacherId, label: s.name, disabled: true, searchOnly: true,
      hint: [s.positionName, s.changeRefusal && SHORT_REFUSAL[s.changeRefusal]].filter(Boolean).join(' · '),
    })),
    ...(leavers.data?.staff ?? []).map(s => ({
      value: s.teacherId, label: s.name, disabled: true, searchOnly: true,
      // The position too, so two leavers with one name can be told apart.
      hint: [s.positionName, s.lastWorkingDay ? leftDayText(s.lastWorkingDay, today) : 'Left'].filter(Boolean).join(' · '),
    })),
    ...(viewer.onStaff && me ? [{ value: `self:${me.id}`, label: `${me.displayName || me.name} (you)`, hint: 'You can’t grant to yourself', disabled: true }] : []),
    ...(viewer.scope === 'team' || staff.some(s => s.changeRefusal) ? [{ value: 'rule:team', label: 'Only staff in your team', disabled: true }] : []),
  ], [staff, leavers.data, viewer, me, today]);

  const points = rule ? rule.amount : Number(pointsText.trim());
  const pointsWrong = rule ? null : pointsProblem(pointsText, 1, POINTS_LIMITS.grantMax);
  const label = rule ? rule.label : reason.trim();
  const problem = !picked.length ? 'Choose who gets the points.'
    : !ruleId ? 'Choose a reason.'
    : ruleId === OTHER && !label ? 'Add a reason.'
    : pointsWrong
      ?? (ruleId === OTHER ? tooLongText(reason, POINTS_LIMITS.labelMax) : null)
      ?? tooLongText(note, POINTS_LIMITS.noteMax);
  // Still being filled in (grey, said here), or a mistake shown at its field (red). Empty points say so at the field.
  const unfinished = !picked.length || !ruleId || (ruleId === OTHER && !label);
  const nameOf = (id: string) => staff.find(s => s.teacherId === id)?.name ?? '';
  const notice = !picked.length || !ruleId || pointsWrong || !label ? null : picked.length === 1
    ? <><strong>{firstNameOf(nameOf(picked[0]))} gets {points.toLocaleString('en-MY')} points</strong> and is told now.</>
    : <><strong>{picked.length} staff get {points.toLocaleString('en-MY')} points each</strong> and are told now.</>;

  const grant = async () => {
    if (problem || busy) return;
    focusNext.current = document.activeElement;
    setBusy(true); setFailure(null);
    const done: string[] = [];
    /** Sent before and it went through (ADR 0047): granted, once. */
    const repeated: string[] = [];
    /** Sent before with other points or reason, or removed since: nothing given now. */
    const earlier: { id: string; earlier: Earlier }[] = [];
    // unsure: no answer, or the server failed (status 0 / 5xx) — the grant may have been saved. They stay in the field with
    // their id, so the next press can't grant twice (ADR 0047).
    let refused: { id: string; message: string; unsure: boolean; used: boolean; error: unknown } | null = null;
    for (const id of picked) {
      // One id per person, kept until the server says it was used.
      const purpose = purposeOf.grant(id);
      try {
        const r = await grantPoints(id, { amount: points, label, ruleId: rule?.id ?? null, note: note.trim() || null, requestId: requestIdFor(purpose) });
        forgetRequestId(purpose);
        (r.repeated ? repeated : done).push(id);
      } catch (e) {
        if (usedUp(e)) forgetRequestId(purpose);
        const was = earlierOf(e);
        if (was) { earlier.push({ id, earlier: was }); continue; }
        refused = { id, message: e instanceof ApiError ? e.message : 'Something went wrong.', unsure: !wasRefused(e), used: idWasUsed(e), error: e };
        break;
      }
    }
    const maybe = refused?.unsure ? refused.id : null;
    const granted = [...done, ...repeated];
    invalidatePoints(qc, [...granted, ...earlier.map(x => x.id), ...(maybe ? [maybe] : [])]);
    setBusy(false);
    if (granted.length) setGrantedAny(true);
    if (!refused && !earlier.length) {
      showToast(!repeated.length ? 'Points granted' : picked.length === 1 ? 'Already granted' : 'Granted once each');
      onClose();
      return;
    }
    // Those granted, and those whose earlier send went through, leave the field; the rest — the unsure one included — stay.
    const leave = new Set([...granted, ...earlier.map(x => x.id)]);
    setPicked(p => p.filter(id => !leave.has(id)));
    const first = (id: string) => firstNameOf(nameOf(id));
    const lines: string[] = [];
    // Never a name twice: new grants here, earlier ones that went through in one sentence.
    if (done.length) lines.push(`Granted to ${listNames(done.map(first))}.`);
    if (repeated.length === 1) lines.push(`${first(repeated[0])}’s earlier grant went through, so nothing more was given.`);
    else if (repeated.length > 1) lines.push(`${listNames(repeated.map(id => `${first(id)}’s`))} earlier grants went through, so nothing more was given.`);
    for (const x of earlier) lines.push(earlierGrantLine(first(x.id), x.earlier));
    if (refused) {
      const who = first(refused.id);
      const moved = ruleMoved(refused.error, granted.length > 0);
      lines.push(moved
        ?? (refused.used ? `Couldn’t grant to ${who}. Nothing was given — grant again.`
          : refused.unsure ? `We couldn’t confirm the grant to ${who}. Check ${who}’s history before granting again.`
          : `Couldn’t grant to ${who}: ${refused.message}`));
    }
    setFailureTone(refused ? 'error' : 'info');
    setFailure(lines.join(' '));
  };

  useEffect(() => {
    if (busy || !focusNext.current) return;
    const next = focusNext.current as HTMLElement;
    focusNext.current = null;
    // Not when they've moved on meanwhile, e.g. to Cancel.
    if (next === forBox.current || document.activeElement === document.body) next.focus();
  }, [busy]);

  /** About the rule, not the person: its points were changed or it was deleted meanwhile. Shows it as it is now, and says so. */
  const ruleMoved = (error: unknown, someDone: boolean): string | null => {
    const code = error instanceof ApiError ? error.code : undefined;
    if (!rule || (code !== 'RULE_CHANGED' && code !== 'RULE_GONE')) return null;
    void qc.invalidateQueries({ queryKey: ['points-rules'] });
    if (code === 'RULE_GONE') {
      setChoice(null);
      focusNext.current = forBox.current;
      return `${someDone ? 'Then ' : ''}“${rule.label}” was deleted. Choose another reason${someDone ? ' for the rest' : ''}.`;
    }
    const now = (error as ApiError).body?.rule as Pick<PointsEarningRule, 'label' | 'amount' | 'coreValues'>;
    setChoice({ ...rule, ...now });
    return `${someDone ? 'Then the' : 'The'} points changed from ${rule.amount.toLocaleString('en-MY')} to ${now.amount.toLocaleString('en-MY')}. Check before you grant${someDone ? ' to the rest' : ''}.`;
  };

  const field = fieldStyle(isMobile);

  return (
    <FormModal title="Grant points" onClose={onClose} width={560} cancelLabel={grantedAny ? 'Close' : undefined}
      primary={{ label: busy ? 'Granting…' : isMobile ? 'Grant' : 'Grant points', onClick: () => void grant(), busy, disabled: !!problem, hint: problem ?? undefined }}
      problemText={failure ?? (problem && unfinished ? problem : undefined)} problemTone={failure ? failureTone : 'info'}
      notice={notice && <span><FontAwesomeIcon icon={faBell} style={{ color: HR.muted, marginRight: 6 }} />{notice}</span>}>
      {/* Off while it's sent: the reply is about what was chosen when they pressed Grant. */}
      <fieldset disabled={busy} style={{ display: 'grid', gap: 16, border: 0, margin: 0, padding: 0, minWidth: 0 }}>
        <FormRow label="Staff" htmlFor={`${ids}-staff`} isMobile={isMobile}>
          <MultiSearchSelect id={`${ids}-staff`} options={options} values={picked} onChange={v => { setPicked(v); setFailure(null); }}
            placeholder="Choose staff" noMatches="No staff match." />
        </FormRow>
        <FormRow label="For" htmlFor={`${ids}-for`} isMobile={isMobile}>
          <select ref={forBox} id={`${ids}-for`} autoFocus={initial.length > 0} value={ruleId} onChange={e => choose(e.target.value)} style={{ ...field, maxWidth: '100%' }}>
            <option value="" disabled>Choose a reason</option>
            {choices.length > 0 && (
              <optgroup label="Earning rules">
                {choices.map(r => <option key={r.id} value={r.id}>{r.label} ({r.amount.toLocaleString('en-MY')})</option>)}
              </optgroup>
            )}
            <option value={OTHER}>Other reason</option>
          </select>
          {!!rule?.coreValues?.length && <FieldHint>Core values: {joinNames(rule.coreValues.map(v => v.name))}</FieldHint>}
          {rules.isSuccess && !choices.length && <FieldHint>No earning rules yet.{viewer.scope === 'all' && <> <a href="/settings/earning-rules" target="_blank" rel="noreferrer" style={{ color: HR.accent, fontWeight: 600 }}>Add rules <FontAwesomeIcon icon={faArrowUpRightFromSquare} style={{ fontSize: 10 }} /></a></>}</FieldHint>}
        </FormRow>
        {ruleId === OTHER && (
          <FormRow label="Reason" htmlFor={`${ids}-reason`} isMobile={isMobile}>
            <input id={`${ids}-reason`} value={reason} onChange={e => setReason(e.target.value)} style={{ ...field, width: '100%', ...limitBorder(reason, POINTS_LIMITS.labelMax) }} />
            <LimitHint text={reason} max={POINTS_LIMITS.labelMax}>Staff see this in their history.</LimitHint>
          </FormRow>
        )}
        <FormRow label="Points" htmlFor={`${ids}-points`} isMobile={isMobile}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <input id={`${ids}-points`} inputMode="numeric" readOnly={!!rule} aria-invalid={!rule && !!pointsWrong && pointsText.trim() !== ''}
              aria-describedby={`${ids}-points-hint`} value={rule ? String(rule.amount) : pointsText} onChange={e => setPointsText(e.target.value)}
              style={{ ...field, width: 96, ...(rule ? { background: HR.bg, cursor: 'default', color: HR.text } : {}), ...(!rule && pointsWrong && pointsText.trim() !== '' ? { borderColor: HR.red } : {}) }} />
            <span style={{ fontSize: 13, color: HR.muted }}>points</span>
          </span>
          {rule ? <FieldHint id={`${ids}-points-hint`}>Set by the rule.</FieldHint>
            : ruleId === OTHER && pointsWrong ? <FieldHint tone={pointsText.trim() === '' ? 'muted' : 'error'} id={`${ids}-points-hint`}>{pointsWrong}</FieldHint>
            : null}
        </FormRow>
        <FormRow label="Note" htmlFor={`${ids}-note`} isMobile={isMobile}>
          <textarea id={`${ids}-note`} rows={3} value={note} onChange={e => setNote(e.target.value)}
            style={{ ...field, width: '100%', padding: '8px 12px', resize: 'vertical', ...limitBorder(note, POINTS_LIMITS.noteMax) }} />
          <LimitHint text={note} max={POINTS_LIMITS.noteMax}>Only managers and HR see it.</LimitHint>
        </FormRow>
      </fieldset>
    </FormModal>
  );
}
