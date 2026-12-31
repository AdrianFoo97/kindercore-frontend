import { useEffect, useRef, useState, type CSSProperties, type FormEvent } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useFailedLoad } from '../../hooks/useFailedLoad.js';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCircleInfo, faEye } from '@fortawesome/free-solid-svg-icons';
import {
  POINTS_LIMITS, fetchRequestOptions, fetchTeacherPoints, refusedMonth, sendPointsRequest, type RequestOptions, type SendRequestRefusal,
} from '../../api/points.js';
import { fetchSettings } from '../../api/settings.js';
import { ON_RETURN } from '../../api/refresh.js';
import { type ApiError, wasRefused } from '../../api/client.js';
import AttachmentPicker from '../../components/common/AttachmentPicker.js';
import { useToast } from '../../components/common/Toast.js';
import { sendingLabel } from '../../components/common/privateFiles.js';
import { MODULES } from '../../constants/authModules.js';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import { usePermissions } from '../../hooks/usePermissions.js';
import { useWarnOnUnload } from '../../hooks/useWarnOnUnload.js';
import { readCoreValues } from '../../utils/coreValues.js';
import {
  FILES_TOO_BIG_TO_SEND, clearDraft, draftIsReady, evidenceMissing, evidenceText, limitLeftText, limitName, limitReachedText, loadDraft, markJustSent, missing,
  receiveFullText, receiveIsFull, refusedFilesText, ruleLimit, saveDraft, valueFilters,
} from './requestForm.js';
import { REQUEST_FILE_RULES } from './requestFilePrep.js';
import { preparingText } from './requestFileWords.js';
import { CanGrantLine, Line, NomineeAvatar, headingStyle, inlineLink, valueColours, valueIcon, type Nominee } from './nominateUi.js';
import { firstNameOf } from '../hr/points/pointsHrUi.js';
import { SR_ONLY } from '../../utils/srOnly.js';
import { RC, RewardsFrame, LoadState, EmptyCard, card, fmtPts, primaryButton, offStyle, onlyOwnerCanUse, useRewardsViewer } from './rewardsUi.js';
import { STAFF, STAFF_RADIUS } from '../../components/common/staffTheme.js';

// Nominate for happiness points, step 2 of 2 — Nomination details (UI-CONVENTIONS §5 "The form in two steps"; ADR 0045, 0054,
// 0055): who and the rule picked on step 1, what they did, the evidence, Send nomination. Opened without a person and a
// rule in the draft (a reload, a link): replaced by step 1. Change and Back go to step 1 with the picks shown; the words
// and files stay in the draft. Sent: step 1 (under this in history) replaces itself with My nominations.

const NOTE_MAX = POINTS_LIMITS.requestNoteMax;
const PICKER_THEME = { accent: RC.accent, muted: RC.muted, border: '#cbd5e1' } as const;
const PERSON_LINE = 'nominate-person-line';
const RULE_LINE = 'nominate-rule-line';
const FILES_LABEL = 'nominate-files-label';
const FILES_LINE = 'nominate-files-line';
/** The note's lines: who will read it, why Send is off for it, and Send's own reason — each its own id, as two can show at once. */
const NOTE_SEEN = 'nominate-note-seen';
const NOTE_WHY = 'nominate-note-why';
const SEND_WHY = 'nominate-send-why';
/** Why Send is off for the evidence (a Required activity with no file ready), under the picker. */
const EVIDENCE_WHY = 'nominate-evidence-why';

type LineState = { text: string; tone: 'red' | 'info' };
interface StepState { fromStep1?: boolean; value?: string | null }

export default function NominationDetailsPage() {
  const { id = '' } = useParams<{ id: string }>();
  const { isOwner } = useRewardsViewer(id);
  const owner = useQuery({ queryKey: ['points-teacher', id], queryFn: () => fetchTeacherPoints(id), enabled: !!id && !isOwner });
  const options = useQuery({ queryKey: ['points-request-options', id], queryFn: () => fetchRequestOptions(id), enabled: !!id && isOwner, ...ON_RETURN });
  const optionsLoad = useFailedLoad(options);
  return (
    <RewardsFrame title="Nomination details">
      {!isOwner ? <EmptyCard>{onlyOwnerCanUse(owner.data?.name)}</EmptyCard>
        : !options.data ? <LoadState loading={options.isLoading} error={optionsLoad.failed} busy={optionsLoad.retrying} onRetry={optionsLoad.retry} what="the colleagues and rules" />
        : <Details teacherId={id} options={options.data} reload={() => options.refetch()} />}
    </RewardsFrame>
  );
}

function Details({ teacherId, options, reload }: { teacherId: string; options: RequestOptions; reload: () => void }) {
  const { isMobile } = useIsMobile();
  const navigate = useNavigate();
  const { state } = useLocation() as { state: StepState | null };
  const qc = useQueryClient();
  const { showToast } = useToast();
  const { hasModule, hasView } = usePermissions();
  const canOpenStaffPoints = hasModule(MODULES.HR) && (hasView('HR_POINTS_GRANT') || hasView('HR_SEE_ALL_STAFF'));
  const settings = useQuery({ queryKey: ['settings'], queryFn: fetchSettings });
  const stepOne = `/teachers/${teacherId}/rewards/requests/new`;

  const [start] = useState(() => loadDraft(teacherId, options));
  const ready = draftIsReady(start);
  const { who, colleague } = start;
  const [ruleId, setRuleId] = useState(start.ruleId);
  const [note, setNote] = useState(start.note);
  const [files, setFiles] = useState<File[]>(start.files);
  const [preparing, setPreparing] = useState<readonly File[]>([]);
  const [sending, setSending] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  // A refusal's line at the person or the rule; the files' under the files; anything else above Send.
  const [personLine, setPersonLine] = useState<LineState | null>(null);
  const [ruleLine, setRuleLine] = useState<LineState | null>(null);
  const [filesLine, setFilesLine] = useState<string | null>(null);
  // The server's refusal when the activity became Required while the form was open (BR-PTS-365), until a file is added.
  const [evidenceLine, setEvidenceLine] = useState<string | null>(null);
  const filesGroup = useRef<HTMLDivElement>(null);
  const focusAdd = useRef(false);
  const [refusedCanGrant, setRefusedCanGrant] = useState(false);
  const [formError, setFormError] = useState<'unconfirmed' | string | null>(null);
  const changeRef = useRef<HTMLButtonElement>(null);
  const focusChange = useRef(false);
  useWarnOnUnload((!!note.trim() || files.length > 0 || preparing.length > 0) && !sending);
  useEffect(() => { if (ready) saveDraft(teacherId, { who, colleague, ruleId, note, files }); }, [ready, teacherId, who, colleague, ruleId, note, files]);
  useEffect(() => { if (!ready) navigate(stepOne, { replace: true }); }, [ready, navigate, stepOne]);
  useEffect(() => {
    if (!focusAdd.current || sending) return;
    focusAdd.current = false;
    // With no file there, the picker's only button is its add button.
    filesGroup.current?.querySelector<HTMLButtonElement>('button')?.focus();
  });
  useEffect(() => {
    if (!focusChange.current) return;
    focusChange.current = false;
    changeRef.current?.focus();
  });
  if (!ready) return null;

  const self = who === 'self';
  const picked = self ? null : options.colleagues.find(c => c.teacherId === colleague) ?? null;
  const name = self ? 'you' : picked?.name ?? 'them';
  const nominee: Nominee | null = self ? { kind: 'self' } : picked ? { kind: 'colleague', colleague: picked } : null;
  const personId = self ? teacherId : picked?.teacherId ?? '';
  const rule = options.rules.find(r => r.id === ruleId) ?? null;
  const limitWho = limitName(who, picked?.name ?? '');
  const limit = personId ? ruleLimit(options, personId, rule, who) : null;
  const atLimit = !!limit && limit.left === 0;
  const full = !!rule && !atLimit && receiveIsFull(options, personId, rule.id);
  const canGrant = !!picked && (picked.blocked === 'canGrant' || refusedCanGrant);
  const tooLong = note.length > NOTE_MAX;
  const leftLine = limitLeftText(limitWho, limit);

  // The panel's colours: the value picked on step 1, else the rule's first value; none → grey, no value line.
  const companyOrder = (readCoreValues(settings.data?.company_core_values) ?? []).map(v => v.name);
  const filters = rule ? valueFilters([rule], companyOrder) : [];
  const value = filters.find(f => f.name === state?.value && f.place != null) ?? filters.find(f => f.place != null) ?? null;

  const fieldSaysWhy = !rule || !nominee || atLimit || full || canGrant || tooLong || !!personLine || !!ruleLine || !!filesLine;
  const why = missing({ who, note }, name) ?? (preparing.length ? preparingText(preparing) : null);
  // Only ready files count: one still getting ready, or refused, isn't sent (BR-PTS-364).
  const noEvidence = !!rule && evidenceMissing(rule, files.length);
  const canSend = !why && !fieldSaysWhy && !noEvidence && !evidenceLine && !sending;
  // The missing words are said under the box they belong to (user, 2026-12-30); other reasons stay above Send.
  const noteWhy = why && !fieldSaysWhy && !note.trim() ? why : null;
  const sendWhy = why && !fieldSaysWhy && !noteWhy ? why : null;
  // Its own line under the picker, beside the note's if both are missing; a red file refusal takes its place.
  const evidenceReason = noEvidence ? evidenceText(who, name) : null;
  const evidenceWhy = evidenceReason && !filesLine && !evidenceLine ? evidenceReason : null;
  // A red file refusal takes the reason's place on screen; a screen reader still hears it there (Send points at the line).
  const redFileLine = filesLine ?? evidenceLine;
  const hiddenReason = redFileLine && evidenceReason && redFileLine !== evidenceReason ? evidenceReason : null;

  const change = () => {
    if (state?.fromStep1) navigate(-1); else navigate(stepOne, { replace: true });
  };
  const changeFiles = (next: File[]) => { setFiles(next); setFilesLine(null); setEvidenceLine(null); setFormError(null); };

  const refused = (e: ApiError) => {
    const code = e.code as SendRequestRefusal | undefined;
    if (e.status === 413) { setFilesLine(FILES_TOO_BIG_TO_SEND); return; }
    if (code === 'FILE_PROBLEM') { setFilesLine(refusedFilesText(files, e.message)); return; }
    // The screen's own words for it, so one refusal reads one way (the server's message is for other callers).
    if (code === 'EVIDENCE_REQUIRED') { reload(); setEvidenceLine(evidenceText(who, name)); focusAdd.current = true; return; }
    reload();
    focusChange.current = true;
    if (code === 'CAN_GRANT') { setRefusedCanGrant(true); return; }
    if (code === 'NO_DECIDER') {
      setPersonLine({ tone: 'red', text: self ? 'Nobody can decide happiness points for you at the moment.' : `No one can approve happiness points for ${name} yet. Choose someone else.` });
      return;
    }
    if (code === 'COLLEAGUE_GONE') { setPersonLine({ tone: 'red', text: `${name} has left. Choose another colleague.` }); return; }
    if (code === 'RULE_OFF') {
      setRuleLine({ tone: 'red', text: `“${rule?.label ?? 'That rule'}” no longer allows nominations. Choose another rule.` });
      setRuleId('');
      return;
    }
    if (code === 'RECEIVE_LIMIT') {
      setRuleLine({ tone: 'info', text: rule ? receiveFullText(who, picked?.name ?? '', rule.label, refusedMonth(e.body, options.month)) : e.message });
      return;
    }
    if (code === 'REQUEST_LIMIT') {
      const { limit: max, count, month } = (e.body ?? {}) as { limit?: unknown; count?: unknown; month?: unknown };
      const text = rule && typeof max === 'number' && typeof count === 'number' && typeof month === 'string'
        ? limitReachedText(limitWho, rule.label, max, month, count) : e.message;
      setRuleLine({ tone: 'red', text });
      return;
    }
    focusChange.current = false;
    setFormError(e.message);
  };

  const send = async (e: FormEvent) => {
    e.preventDefault();
    if (!canSend) return;
    setSending(true);
    setProgress(files.length ? 0 : null);
    setFormError(null);
    try {
      // For yourself, the person is the asker (ADR 0055).
      await sendPointsRequest(teacherId, { teacherId: self ? teacherId : colleague, ruleId, note: note.trim(), receiverToldNote: true }, files, files.length ? setProgress : undefined);
      clearDraft(teacherId);
      void qc.invalidateQueries({ queryKey: ['points-request-options', teacherId] });
      await qc.invalidateQueries({ queryKey: ['points-requests', teacherId] });
      showToast('Nomination sent');
      // Back one step: step 1 sees the flag and replaces itself with My nominations, so Back from there goes where
      // Nominate was opened from. Opened some other way, straight to My nominations.
      if (state?.fromStep1) { markJustSent(teacherId); navigate(-1); }
      else navigate(`/teachers/${teacherId}/rewards/requests`, { replace: true, state: { sent: true } });
    } catch (err) {
      if (wasRefused(err)) refused(err);
      else {
        // It may have gone through: say where to check, never "nothing was sent".
        setFormError('unconfirmed');
        void qc.invalidateQueries({ queryKey: ['points-requests', teacherId] });
      }
      setSending(false);
      setProgress(null);
    }
  };

  const vc = valueColours(value);
  // The edge's colour (rest, hover, focus, a problem) comes from main.tsx's staff field rules.
  const box: CSSProperties = {
    width: '100%', boxSizing: 'border-box', minHeight: isMobile ? 44 : 40, padding: '8px 12px', fontSize: isMobile ? 16 : 14,
    color: RC.heading, background: STAFF.card, border: `1px solid ${STAFF.chevron}`, borderRadius: STAFF_RADIUS.block, fontFamily: 'inherit',
  };
  const ruleSays: LineState | null = ruleLine
    ?? (rule && atLimit && limit ? { tone: 'info', text: limitReachedText(limitWho, rule.label, limit.limit, options.month, limit.used) }
      : rule && full ? { tone: 'info', text: receiveFullText(who, picked?.name ?? '', rule.label, options.month) } : null);
  const personSays = personLine ?? (!nominee ? { tone: 'red' as const, text: 'This colleague can’t be nominated now. Choose another colleague.' } : null);

  return (
    <form onSubmit={send} noValidate>
      <fieldset disabled={sending} style={{ border: 'none', margin: 0, padding: 0, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 24 }}>
        <section aria-label="Nominee" style={{ ...card, padding: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            {nominee && <NomineeAvatar nominee={nominee} size={64} />}
            <span style={{ flex: 1, minWidth: 0 }}>
              <span style={{ display: 'block', fontSize: 20, fontWeight: 800, color: RC.heading, lineHeight: 1.25, overflowWrap: 'anywhere' }}>{self ? 'You' : picked?.name ?? 'No one'}</span>
              <span style={{ display: 'block', marginTop: 2, fontSize: 13, color: RC.muted }}>{self ? 'Self-nomination' : 'Nominee'}</span>
            </span>
            <button ref={changeRef} type="button" onClick={change} style={{
              minHeight: 44, padding: '0 8px', marginRight: -8, border: 'none', background: 'none', color: RC.accent, fontSize: 15, fontWeight: 700,
              fontFamily: 'inherit', cursor: 'pointer',
            }}>Change</button>
          </div>
          {(personSays || canGrant) && (
            <div id={PERSON_LINE}>
              {canGrant && picked ? <CanGrantLine name={picked.name} teacherId={picked.teacherId} canOpenStaffPoints={canOpenStaffPoints} />
                : personSays && <Line tone={personSays.tone}>{personSays.text}</Line>}
            </div>
          )}
          {rule && (
            <div style={{ marginTop: 12, padding: '12px 14px', borderRadius: 12, background: vc.background, display: 'flex', alignItems: 'center', gap: 12 }}>
              <span style={{ flex: 1, minWidth: 0 }}>
                {value && (
                  <span style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4, fontSize: 13, fontWeight: 700, color: vc.color }}>
                    <FontAwesomeIcon icon={valueIcon(value)} style={{ fontSize: 16 }} />{value.name}
                  </span>
                )}
                {/* 15/700 so a sentence-long activity wraps to tidy lines (user, 2026-12-30). */}
                <span style={{ display: 'block', fontSize: 15, fontWeight: 700, color: RC.heading, lineHeight: 1.4, overflowWrap: 'anywhere' }}>{rule.label}</span>
              </span>
              <span style={{ flexShrink: 0, padding: '4px 10px', borderRadius: 999, background: 'rgba(255,255,255,0.7)', color: vc.color, fontSize: 13, fontWeight: 800, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
                +{fmtPts(rule.amount)} pts
              </span>
            </div>
          )}
          <div id={RULE_LINE}>
            {ruleSays ? <Line tone={ruleSays.tone}>{ruleSays.text}</Line>
              : leftLine && <span style={{ display: 'block', marginTop: 8, fontSize: 13, color: RC.muted }}>{leftLine}</span>}
          </div>
        </section>

        <div>
          <label htmlFor="nominate-note" style={{ ...headingStyle, display: 'block', marginBottom: self ? 8 : 4 }}>{self ? 'What did you do?' : `What did ${name} do?`}</label>
          {/* A must-know caveat (BR-PTS-356; ADR 0080): the moment's sheet shows these words to the person nominated. Always
              there before typing, never replaced by an error; not for yourself — the words are your own. */}
          {!self && picked && (
            <p id={NOTE_SEEN} style={{ display: 'flex', alignItems: 'center', gap: 8, margin: '0 0 8px', fontSize: 13, color: RC.muted }}>
              <FontAwesomeIcon icon={faEye} aria-hidden style={{ fontSize: 12 }} /> {firstNameOf(picked.name)} will see what you write.
            </p>
          )}
          <textarea id="nominate-note" rows={4} value={note} onChange={e => { setNote(e.target.value); setFormError(null); }}
            aria-describedby={[!self && picked ? NOTE_SEEN : null, tooLong ? 'nominate-note-hint' : noteWhy ? NOTE_WHY : null].filter(Boolean).join(' ') || undefined}
            aria-invalid={tooLong || undefined}
            style={{ ...box, display: 'block', minHeight: 96, resize: 'vertical', lineHeight: 1.45, fieldSizing: 'content', ...(tooLong ? { borderColor: RC.red } : {}) } as CSSProperties} />
          {/* No guidance line (the user, 2026-12-23); only the too-long error, or why Send is off, under the box. */}
          {tooLong && (
            <span id="nominate-note-hint" style={{ display: 'block', margin: '8px 0 0', fontSize: 13, lineHeight: 1.45, color: RC.red, fontWeight: 600 }}>
              {`Use ${NOTE_MAX} characters or fewer. This has ${note.length.toLocaleString('en-MY')}.`}
            </span>
          )}
          {noteWhy && (
            <p id={NOTE_WHY} style={{ display: 'flex', alignItems: 'center', gap: 8, margin: '8px 0 0', fontSize: 13, color: RC.muted }}>
              <FontAwesomeIcon icon={faCircleInfo} style={{ fontSize: 12 }} /> {noteWhy}
            </p>
          )}
        </div>

        <div ref={filesGroup} role="group" aria-labelledby={FILES_LABEL}
          aria-describedby={filesLine || evidenceLine ? FILES_LINE : evidenceWhy ? EVIDENCE_WHY : undefined}>
          <span id={FILES_LABEL} style={{ ...headingStyle, display: 'block', marginBottom: 8 }}>
            Evidence {rule?.evidenceRequired
              ? <span style={{ fontSize: 13, fontWeight: 700, color: STAFF.amberText }}>Required</span>
              : <span style={{ fontSize: 13, fontWeight: 400, color: RC.muted }}>Optional</span>}
          </span>
          {/* No line under it (BR-PTS-261): a limit shows only as the picker's red line when a file breaks it. */}
          <AttachmentPicker layout="rows" files={files} onChange={changeFiles} rules={REQUEST_FILE_RULES} theme={PICKER_THEME}
            disabled={sending} onBusyChange={setPreparing} addLabel="Add a photo, video or document" />
          {redFileLine && <Line id={FILES_LINE} tone="red">{redFileLine}{hiddenReason && <span style={SR_ONLY}> {hiddenReason}</span>}</Line>}
          {evidenceWhy && (
            <p id={EVIDENCE_WHY} style={{ display: 'flex', alignItems: 'center', gap: 8, margin: '8px 0 0', fontSize: 13, color: RC.muted }}>
              <FontAwesomeIcon icon={faCircleInfo} style={{ fontSize: 12 }} /> {evidenceWhy}
            </p>
          )}
          {(files.length > 0 || preparing.length > 0) && <Line tone="info">Only show or name children if parents’ consent allows it.</Line>}
        </div>
      </fieldset>

      <div style={{ marginTop: 24 }}>
        {formError === 'unconfirmed' ? (
          <p role="alert" style={{ margin: '0 0 8px', fontSize: 13, fontWeight: 600, color: RC.red }}>
            We couldn’t confirm the nomination. Check <Link to={`/teachers/${teacherId}/rewards/requests`} style={{ ...inlineLink, color: RC.red }}>My nominations</Link> before you send it again.
          </p>
        ) : formError ? (
          <p role="alert" style={{ margin: '0 0 8px', fontSize: 13, fontWeight: 600, color: RC.red }}>{formError}</p>
        ) : sendWhy && (
          <p id={SEND_WHY} style={{ display: 'flex', alignItems: 'center', gap: 8, margin: '0 0 8px', fontSize: 13, color: RC.muted }}>
            <FontAwesomeIcon icon={faCircleInfo} style={{ fontSize: 12 }} /> {sendWhy}
          </p>
        )}
        <button type="submit" disabled={!canSend} aria-describedby={(sendWhy ? [SEND_WHY] : [noteWhy && NOTE_WHY, evidenceWhy && EVIDENCE_WHY, (evidenceLine || hiddenReason) && FILES_LINE].filter(Boolean)).join(' ') || undefined}
          style={{
            // A phone: the full-width 48 pill. Wider: the same pill at its own width, 40 high (STAFF_PRIMARY_PILL's 15/800).
            ...primaryButton, ...(isMobile ? {} : { width: 'auto', minHeight: 40, padding: '0 24px' }),
            ...(canSend ? {} : sending ? { cursor: 'default' } : offStyle),
          }}>
          {sendingLabel(sending, progress, 'Send nomination')}
        </button>
      </div>
    </form>
  );
}
