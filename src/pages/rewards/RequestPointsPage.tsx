import { useEffect, useRef, useState, type CSSProperties, type FormEvent, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faChevronRight, faCircleInfo, faListCheck } from '@fortawesome/free-solid-svg-icons';
import { POINTS_LIMITS, fetchMyPointsRequests, fetchRequestOptions, fetchTeacherPoints, sendPointsRequest, type RequestOptions, type SendRequestRefusal } from '../../api/points.js';
import { type ApiError, wasRefused } from '../../api/client.js';
import AttachmentPicker from '../../components/common/AttachmentPicker.js';
import CoreValuesLine from '../../components/common/CoreValuesLine.js';
import SearchSelect from '../../components/common/SearchSelect.js';
import Segmented from '../../components/common/Segmented.js';
import { useToast } from '../../components/common/Toast.js';
import { MODULES } from '../../constants/authModules.js';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import { usePermissions } from '../../hooks/usePermissions.js';
import { useWarnOnUnload } from '../../hooks/useWarnOnUnload.js';
import { ON_RETURN } from '../../api/refresh.js';
import {
  FILES_TOO_BIG_TO_SEND, allowsWho, clearDraft, colleagueOptions, limitLeftText, limitName, limitReachedText,
  loadDraft, missing, refusedFilesText, ruleLimit, ruleOptions as forOptions, saveDraft, whoReasons, wrongWhoText, type Who,
} from './requestForm.js';
import { REQUEST_FILE_RULES } from './requestFilePrep.js';
import { preparingText } from './requestFileWords.js';
import { sendingLabel } from '../../components/common/privateFiles.js';
import { RC, RewardsFrame, LoadState, EmptyCard, card, fmtPts, primaryButton, offStyle, onlyOwnerCanUse, useRewardsViewer } from './rewardsUi.js';

// Nominate a colleague for points — "Request points" in code (ADR 0045; BR-PTS-164 to 182; UI-CONVENTIONS §5 "Points requests for a colleague").
// A request is a suggestion: someone who can grant that colleague points approves or declines it. What's typed and the
// files picked are kept for the tab (requestForm.ts), so leaving the form any way never loses them. Photos or a video are
// optional and go with the words in one send, all or nothing (ADR 0054; BR-PTS-228 to 232).

/** Past this many rules, For becomes a search box. */
const RULES_AS_SEARCH = 15;
const NOTE_MAX = POINTS_LIMITS.requestNoteMax;

/** A line at a field. `atLimit` is about the colleague and the rule together, so changing either clears it. */
type FieldLine = { text: string; tone: 'red' | 'info'; atLimit?: boolean };
const COLLEAGUE_BOX = 'request-colleague';
const COLLEAGUE_LINE = `${COLLEAGUE_BOX}-line`;
const RULE_BOX = 'request-rule';
const RULE_LINE = `${RULE_BOX}-line`;
const WHO_LABEL = 'request-who-label';
const WHO_LINE = 'request-who-line';
const FILES_LABEL = 'request-files-label';
const FILES_LINE = 'request-files-line';
const PICKER_THEME = { accent: RC.accent, muted: RC.muted, border: '#cbd5e1' } as const;

export default function RequestPointsPage() {
  const { id = '' } = useParams<{ id: string }>();
  const { isOwner } = useRewardsViewer(id);
  const owner = useQuery({ queryKey: ['points-teacher', id], queryFn: () => fetchTeacherPoints(id), enabled: !!id && !isOwner });
  const options = useQuery({ queryKey: ['points-request-options', id], queryFn: () => fetchRequestOptions(id), enabled: !!id && isOwner });

  return (
    <RewardsFrame title="Nominate for points">
      {isOwner && <MyNominationsRow teacherId={id} />}
      {!isOwner ? <EmptyCard>{onlyOwnerCanUse(owner.data?.name)}</EmptyCard>
        : !options.data ? <LoadState loading={options.isLoading} error={options.isError} onRetry={() => options.refetch()} what="the colleagues and rules" />
        : <RequestForm teacherId={id} options={options.data} reload={() => options.refetch()} />}
    </RewardsFrame>
  );
}

/** The way to their own nominations, with how many still wait (moved here from How to earn; user, 2026-12-24). */
function MyNominationsRow({ teacherId }: { teacherId: string }) {
  const mine = useQuery({ queryKey: ['points-requests', teacherId], queryFn: () => fetchMyPointsRequests(teacherId), ...ON_RETURN });
  const waiting = (mine.data ?? []).filter(r => r.status === 'WAITING').length;
  return (
    <Link to={`/teachers/${teacherId}/rewards/requests`} style={{
      ...card, display: 'flex', alignItems: 'center', gap: 12, minHeight: 56, padding: '10px 16px', marginBottom: 16,
      textDecoration: 'none', color: 'inherit', boxSizing: 'border-box',
    }}>
      <span aria-hidden style={{
        width: 36, height: 36, borderRadius: 10, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center',
        fontSize: 15, background: RC.accentSoft, color: RC.accent,
      }}>
        <FontAwesomeIcon icon={faListCheck} />
      </span>
      <span style={{ flex: 1, minWidth: 0, fontSize: 15, fontWeight: 700, color: RC.text }}>My nominations</span>
      {waiting > 0 && <span style={{ fontSize: 13, color: RC.muted, whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>{fmtPts(waiting)} waiting</span>}
      <FontAwesomeIcon icon={faChevronRight} aria-hidden style={{ fontSize: 12, color: RC.muted }} />
    </Link>
  );
}

function RequestForm({ teacherId, options, reload }: { teacherId: string; options: RequestOptions; reload: () => void }) {
  const { isMobile } = useIsMobile();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { showToast } = useToast();
  const { hasModule, hasView } = usePermissions();
  const canOpenStaffPoints = hasModule(MODULES.HR) && (hasView('HR_POINTS_GRANT') || hasView('HR_SEE_ALL_STAFF'));

  const [start] = useState(() => loadDraft(teacherId, options));
  const [who, setWho] = useState<Who>(start.who);
  const [colleague, setColleague] = useState(start.colleague);
  const [ruleId, setRuleId] = useState(start.ruleId);
  const [note, setNote] = useState(start.note);
  const [files, setFiles] = useState<File[]>(start.files);
  // Picked files still being shrunk or measured: not in `files` yet, and Send waits for them.
  const [preparing, setPreparing] = useState<readonly File[]>([]);
  const [sending, setSending] = useState(false);
  // The upload's share sent (0–1) while files go up; null for a send without files.
  const [progress, setProgress] = useState<number | null>(null);
  // A refusal's line at its field, until what it's about changes; anything else above Send.
  const [colleagueLine, setColleagueLine] = useState<FieldLine | null>(null);
  // Nobody could decide for yourself when it was sent (NO_DECIDER): red under Who until the choice changes.
  const [whoLine, setWhoLine] = useState<string | null>(null);
  const [ruleLine, setRuleLine] = useState<FieldLine | null>(null);
  // The server refused the files when sent (all or nothing): red under the tiles until the files change.
  const [filesLine, setFilesLine] = useState<string | null>(null);
  // The server said this person may grant the picked colleague themselves: shown at once, before the options reload.
  const [refusedCanGrant, setRefusedCanGrant] = useState<string | null>(null);
  const [formError, setFormError] = useState<'unconfirmed' | string | null>(null);
  const grantLink = useRef<HTMLAnchorElement>(null);
  const after = useRef<'grant' | 'colleague-line' | 'rule' | null>(null);
  useWarnOnUnload((!!note.trim() || files.length > 0 || preparing.length > 0) && !sending);
  useEffect(() => { saveDraft(teacherId, { who, colleague, ruleId, note, files }); }, [teacherId, who, colleague, ruleId, note, files]);

  const self = who === 'self';
  const whoWhy = whoReasons(options);
  // The reason under Who: the choice that can't be used (both off: the colleague one, as the spec says).
  const whoReason = whoWhy.colleague ?? whoWhy.self;
  const picked = self ? null : options.colleagues.find(c => c.teacherId === colleague) ?? null;
  // Whose count the limit reads: the colleague's, or the asker's own for Myself.
  const personId = self ? teacherId : picked?.teacherId ?? '';
  const rule = options.rules.find(r => r.id === ruleId) ?? null;
  // Only when the rules change under a saved draft: the picked rule no longer fits this Who — red, Send off.
  const ruleWrongWho = !!rule && !allowsWho(rule, who);
  // The rule's limit for this person this month (BR-PTS-220 to 226, 244); null with no limit.
  const limit = personId && !ruleWrongWho ? ruleLimit(options, personId, rule, who) : null;
  const atLimit = !!limit && limit.left === 0;
  const tooLong = note.length > NOTE_MAX;
  const canGrant = !!picked && (picked.blocked === 'canGrant' || refusedCanGrant === picked.teacherId);
  // A line at a field already says why Send is off: no second line above it.
  const fieldSaysWhy = !!whoWhy[who] || !!whoLine || canGrant || atLimit || tooLong || ruleWrongWho
    // The colleague's line only counts while the Colleague field is shown (not on Myself).
    || (!self && colleagueLine?.tone === 'red') || ruleLine?.tone === 'red' || !!filesLine;
  const why = missing({ who, colleague, ruleId, note }) ?? (preparing.length ? preparingText(preparing) : null);
  const canSend = !why && !fieldSaysWhy && !sending;
  const hasFiles = files.length > 0 || preparing.length > 0;

  // After a refusal, once its line is on screen. A Colleague line is scrolled to, not focused: focusing the box opens
  // its list over the line (and a phone's keyboard); the line's role="alert" announces it.
  useEffect(() => {
    const target = after.current;
    if (target === 'grant') {
      if (!grantLink.current) return; // drawn on a later render
      grantLink.current.focus();
    } else if (target === 'colleague-line') {
      document.getElementById(COLLEAGUE_LINE)?.scrollIntoView({ block: 'center' });
    } else if (target === 'rule') {
      const box = document.getElementById(RULE_BOX);
      if (box?.tagName === 'SELECT') box.focus(); else document.getElementById(RULE_LINE)?.scrollIntoView({ block: 'center' });
    }
    after.current = null;
  });

  const pickColleague = (value: string) => {
    setColleague(value); setColleagueLine(null); setFormError(null);
    // The limit is about this colleague and this rule.
    setRuleLine(l => (l?.atLimit ? null : l));
  };
  // A rule the new Who can't use leaves the box (the list only offers rules that fit), and comes back on switching back.
  const setAside = useRef<{ who: Who; ruleId: string } | null>(null);
  const pickRule = (value: string) => { setRuleId(value); setAside.current = null; setRuleLine(null); setFormError(null); };
  // Everything typed stays; the colleague comes back with A colleague. The limit is about this person.
  const pickWho = (value: Who) => {
    if (value === who) return;
    const current = options.rules.find(r => r.id === ruleId);
    if (current && !allowsWho(current, value)) { setAside.current = { who, ruleId }; setRuleId(''); }
    else if (!ruleId && setAside.current?.who === value) { setRuleId(setAside.current.ruleId); setAside.current = null; }
    setWho(value); setWhoLine(null); setFormError(null); setRuleLine(l => (l?.atLimit ? null : l));
  };
  const changeFiles = (next: File[]) => { setFiles(next); setFilesLine(null); setFormError(null); };

  const refused = (e: ApiError) => {
    const name = picked?.name ?? 'them';
    const limitWho = limitName(who, name);
    const code = e.code as SendRequestRefusal | undefined;
    // The files were refused (by the server, or a host's size cap before it): nothing was made, everything stays.
    if (e.status === 413) { setFilesLine(FILES_TOO_BIG_TO_SEND); return; }
    if (code === 'FILE_PROBLEM') { setFilesLine(refusedFilesText(files, e.message)); return; }
    reload();
    if (code === 'CAN_GRANT') { setRefusedCanGrant(colleague); after.current = canOpenStaffPoints ? 'grant' : 'colleague-line'; return; }
    if (code === 'NO_DECIDER' && self) { setWhoLine('Nobody can decide points for you at the moment.'); return; }
    if (code === 'NO_DECIDER') {
      setColleagueLine({ tone: 'red', text: `No one can approve points for ${name} yet. Choose someone else.` });
      after.current = 'colleague-line'; return;
    }
    if (code === 'COLLEAGUE_GONE') {
      setColleague('');
      setColleagueLine({ tone: 'red', text: `${name} has left. Choose another colleague.` });
      after.current = 'colleague-line'; return;
    }
    if (code === 'RULE_OFF') {
      setRuleId('');
      setRuleLine({ tone: 'red', text: `“${rule?.label ?? 'That rule'}” no longer allows nominations. Choose another rule.` });
      after.current = 'rule'; return;
    }
    if (code === 'REQUEST_LIMIT') {
      // Another tab's send reached it first. Worded here from the refusal's numbers, as the at-limit line is (one copy).
      const { limit: max, count, month } = (e.body ?? {}) as { limit?: unknown; count?: unknown; month?: unknown };
      const text = rule && typeof max === 'number' && typeof count === 'number' && typeof month === 'string'
        ? limitReachedText(limitWho, rule.label, max, month, count) : e.message;
      setRuleLine({ tone: 'red', text, atLimit: true });
      after.current = 'rule'; return;
    }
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
      await sendPointsRequest(teacherId, { teacherId: self ? teacherId : colleague, ruleId, note: note.trim() }, files, files.length ? setProgress : undefined);
      clearDraft(teacherId);
      void qc.invalidateQueries({ queryKey: ['points-request-options', teacherId] });
      await qc.invalidateQueries({ queryKey: ['points-requests', teacherId] });
      showToast('Nomination sent');
      // Replace, so Back from My requests goes to How to earn, not back into a sent form.
      navigate(`/teachers/${teacherId}/rewards/requests`, { replace: true, state: { sent: true } });
    } catch (err) {
      if (wasRefused(err)) refused(err);
      else {
        // It may have gone through: say where to check, never "nothing was sent" (as BR-PTS-218 for an unknown answer).
        setFormError('unconfirmed');
        void qc.invalidateQueries({ queryKey: ['points-requests', teacherId] });
      }
      setSending(false);
      setProgress(null);
    }
  };

  // Desktop boxes match SearchSelect's (40 / 14), so all three line up; phone 44 / 16.
  const box: CSSProperties = {
    width: '100%', boxSizing: 'border-box', minHeight: isMobile ? 44 : 40, padding: '8px 12px', fontSize: isMobile ? 16 : 14,
    color: RC.text, background: '#fff', border: '1px solid #cbd5e1', borderRadius: 8, fontFamily: 'inherit',
  };
  const rulesForWho = options.rules.filter(r => allowsWho(r, who));
  const rulesAsSearch = rulesForWho.length > RULES_AS_SEARCH;
  const ruleOptions = forOptions(options, personId, rulesAsSearch, fmtPts, { who, keep: ruleId });
  const limitWho = limitName(who, picked?.name ?? '');
  const ruleWrong = ruleLine?.tone === 'red' || ruleWrongWho;
  const leftLine = personId ? limitLeftText(limitWho, limit) : null;
  const colleagueName = picked?.name ?? '';

  return (
    <form onSubmit={send} noValidate style={{ ...card, padding: 16 }}>
      <fieldset disabled={sending} style={{ border: 'none', margin: 0, padding: 0, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 24 }}>
        <div role="group" aria-labelledby={WHO_LABEL} aria-describedby={whoLine || whoReason ? WHO_LINE : undefined}>
          <span id={WHO_LABEL} style={labelStyle}>Who</span>
          <div style={{ maxWidth: isMobile ? undefined : 280 }}>
            <Segmented<Who> label="Who" height={isMobile ? 44 : 36} isOn={k => k === who} onPick={pickWho}
              options={[{ key: 'self', text: 'Myself', disabled: !!whoWhy.self }, { key: 'colleague', text: 'A colleague', disabled: !!whoWhy.colleague }]} />
          </div>
          {whoLine ? <Line id={WHO_LINE} tone="red">{whoLine}</Line>
            : whoReason && <span id={WHO_LINE} style={{ display: 'block', marginTop: 8, fontSize: 13, color: RC.muted }}>{whoReason}</span>}
        </div>

        {!self && <div>
          <Label htmlFor={COLLEAGUE_BOX}>Colleague</Label>
          <SearchSelect id={COLLEAGUE_BOX} options={colleagueOptions(options.colleagues)} value={colleague} onChange={pickColleague}
            placeholder={options.colleagues.length ? 'Choose a colleague' : 'No colleagues yet.'} noMatches="No colleagues match."
            disabled={!options.colleagues.length} invalid={colleagueLine?.tone === 'red'}
            describedBy={colleagueLine || canGrant ? COLLEAGUE_LINE : undefined} />
          {canGrant ? (
            <Line id={COLLEAGUE_LINE} tone="info">
              {canOpenStaffPoints ? (
                <>You can grant {colleagueName} points yourself.{' '}
                  <Link ref={grantLink} to={`/hr/points/${colleague}`} style={inlineLink}>Grant points</Link>
                </>
              ) : <>You can grant {colleagueName} points yourself, in Staff points.</>}
            </Line>
          ) : colleagueLine && <Line id={COLLEAGUE_LINE} tone={colleagueLine.tone}>{colleagueLine.text}</Line>}
        </div>}

        <div>
          <Label htmlFor={RULE_BOX}>For</Label>
          {rulesAsSearch ? (
            <SearchSelect id={RULE_BOX} options={ruleOptions} value={ruleId} onChange={pickRule} placeholder="Choose an earning rule"
              noMatches="No rules match." invalid={ruleWrong} describedBy={RULE_LINE} />
          ) : (
            <select id={RULE_BOX} value={ruleId} onChange={e => pickRule(e.target.value)} disabled={!ruleOptions.length}
              aria-invalid={ruleWrong || undefined} aria-describedby={RULE_LINE}
              style={{ ...box, ...(ruleOptions.length ? {} : offStyle), ...(ruleWrong ? { borderColor: RC.red } : {}) }}>
              <option value="">{ruleOptions.length ? 'Choose an earning rule' : 'No earning rule allows nominations now.'}</option>
              {ruleOptions.map(o => <option key={o.value} value={o.value} disabled={o.disabled}>{o.label}</option>)}
            </select>
          )}
          <div id={RULE_LINE}>
            {ruleLine ? <Line tone={ruleLine.tone}>{ruleLine.text}</Line>
              : rule && ruleWrongWho ? <Line tone="red">{wrongWhoText(rule.label, who)}</Line>
              : rule && limit && atLimit ? <Line tone="info">{limitReachedText(limitWho, rule.label, limit.limit, options.month, limit.used)}</Line>
              : rule && (
                <>
                  <span style={{ display: 'block', marginTop: 8, fontSize: 13, color: RC.muted }}>{fmtPts(rule.amount)} points, set by the rule.</span>
                  <CoreValuesLine values={rule.coreValues} />
                  {leftLine && <span style={{ display: 'block', marginTop: 8, fontSize: 13, color: RC.muted }}>{leftLine}</span>}
                </>
              )}
          </div>
        </div>

        <div>
          <Label htmlFor="request-note">{self ? 'What you did' : 'What you saw'}</Label>
          {/* No guidance line under the label (the user, 2026-12-23: "please don't use this kind of description"); only the
              too-long error shows here. */}
          {tooLong && (
            <span id="request-note-hint" style={{ display: 'block', margin: '-4px 0 8px', fontSize: 13, lineHeight: 1.45, color: RC.red, fontWeight: 600 }}>
              {`Use ${NOTE_MAX} characters or fewer. This has ${note.length.toLocaleString('en-MY')}.`}
            </span>
          )}
          <textarea id="request-note" rows={4} value={note} onChange={e => { setNote(e.target.value); setFormError(null); }}
            aria-describedby={tooLong ? 'request-note-hint' : undefined} aria-invalid={tooLong || undefined}
            style={{ ...box, display: 'block', minHeight: 96, resize: 'vertical', lineHeight: 1.45, fieldSizing: 'content', ...(tooLong ? { borderColor: RC.red } : {}) } as CSSProperties} />
        </div>

        <div role="group" aria-labelledby={FILES_LABEL} aria-describedby={filesLine ? FILES_LINE : undefined}>
          <span id={FILES_LABEL} style={{ ...labelStyle, display: 'block' }}>
            Attachments <span style={{ fontWeight: 400, color: RC.muted }}>Optional</span>
          </span>
          {/* No hint (BR-PTS-261): a limit shows only as the picker's red line when a file breaks it. */}
          <AttachmentPicker files={files} onChange={changeFiles} rules={REQUEST_FILE_RULES} theme={PICKER_THEME}
            disabled={sending} onBusyChange={setPreparing} addLabel="Add photos, a video or a document" />
          {filesLine && <Line id={FILES_LINE} tone="red">{filesLine}</Line>}
          {/* The one line this field may have (BR-PTS-232; Q41), only once a file is added. */}
          {hasFiles && <Line tone="info">Only show or name children if parents’ consent allows it.</Line>}
        </div>
      </fieldset>

      <div style={{ marginTop: 16 }}>
        {formError === 'unconfirmed' ? (
          <p role="alert" style={{ margin: '0 0 8px', fontSize: 13, fontWeight: 600, color: RC.red }}>
            We couldn’t confirm the nomination. Check <Link to={`/teachers/${teacherId}/rewards/requests`} style={{ ...inlineLink, color: RC.red }}>My nominations</Link> before you send it again.
          </p>
        ) : formError ? (
          <p role="alert" style={{ margin: '0 0 8px', fontSize: 13, fontWeight: 600, color: RC.red }}>{formError}</p>
        ) : why && !fieldSaysWhy && (
          <p id="request-send-why" style={{ display: 'flex', alignItems: 'center', gap: 8, margin: '0 0 8px', fontSize: 13, color: RC.muted }}>
            <FontAwesomeIcon icon={faCircleInfo} style={{ fontSize: 12 }} /> {why}
          </p>
        )}
        <button type="submit" disabled={!canSend} aria-describedby={why && !fieldSaysWhy ? 'request-send-why' : undefined}
          style={{
            ...primaryButton, ...(isMobile ? {} : { width: 'auto', minHeight: 36, padding: '0 16px', fontSize: 13 }),
            ...(canSend ? {} : sending ? { cursor: 'default' } : offStyle),
          }}>
          {sendingLabel(sending, progress, 'Send nomination')}
        </button>
      </div>
    </form>
  );
}

const inlineLink: CSSProperties = { color: RC.accent, fontWeight: 700, textDecoration: 'underline' };

const labelStyle: CSSProperties = { display: 'block', marginBottom: 8, fontSize: 13, fontWeight: 600, color: '#334155' };

function Label({ htmlFor, children }: { htmlFor: string; children: string }) {
  return <label htmlFor={htmlFor} style={labelStyle}>{children}</label>;
}

/** A line under a field: red for a problem (announced), info for a fact about the choice. */
function Line({ id, tone, children }: { id?: string; tone: 'red' | 'info'; children: ReactNode }) {
  return (
    <span id={id} role={tone === 'red' ? 'alert' : undefined} style={{
      display: 'flex', alignItems: 'baseline', gap: 8, marginTop: 8, fontSize: 13, lineHeight: 1.45,
      color: tone === 'red' ? RC.red : RC.sub, fontWeight: tone === 'red' ? 600 : 400,
    }}>
      {tone === 'info' && <FontAwesomeIcon icon={faCircleInfo} style={{ fontSize: 12, flexShrink: 0 }} />}
      <span>{children}</span>
    </span>
  );
}
