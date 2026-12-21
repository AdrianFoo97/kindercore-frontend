import { useEffect, useRef, useState, type CSSProperties, type FormEvent, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCircleInfo } from '@fortawesome/free-solid-svg-icons';
import { POINTS_LIMITS, fetchRequestOptions, fetchTeacherPoints, sendPointsRequest, type RequestOptions, type SendRequestRefusal } from '../../api/points.js';
import { type ApiError, wasRefused } from '../../api/client.js';
import CoreValuesLine from '../../components/common/CoreValuesLine.js';
import SearchSelect from '../../components/common/SearchSelect.js';
import { useToast } from '../../components/common/Toast.js';
import { MODULES } from '../../constants/authModules.js';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import { usePermissions } from '../../hooks/usePermissions.js';
import { useWarnOnUnload } from '../../hooks/useWarnOnUnload.js';
import { clearDraft, colleagueOptions, limitLeftText, limitReachedText, loadDraft, missing, ruleLimit, ruleOptions as forOptions, saveDraft } from './requestForm.js';
import { RC, RewardsFrame, LoadState, EmptyCard, card, fmtPts, primaryButton, offStyle, onlyOwnerCanUse, useRewardsViewer } from './rewardsUi.js';

// Request points for a colleague (ADR 0045; BR-PTS-164 to 182; UI-CONVENTIONS §5 "Points requests for a colleague").
// A request is a suggestion: someone who can grant that colleague points approves or declines it. What's typed is kept
// for the tab (requestForm.ts), so leaving the form any way never loses it.

/** Past this many rules, For becomes a search box. */
const RULES_AS_SEARCH = 15;
const NOTE_MAX = POINTS_LIMITS.requestNoteMax;

/** A line at a field. `atLimit` is about the colleague and the rule together, so changing either clears it. */
type FieldLine = { text: string; tone: 'red' | 'info'; atLimit?: boolean };
const COLLEAGUE_BOX = 'request-colleague';
const COLLEAGUE_LINE = `${COLLEAGUE_BOX}-line`;
const RULE_BOX = 'request-rule';
const RULE_LINE = `${RULE_BOX}-line`;

export default function RequestPointsPage() {
  const { id = '' } = useParams<{ id: string }>();
  const { isOwner } = useRewardsViewer(id);
  const owner = useQuery({ queryKey: ['points-teacher', id], queryFn: () => fetchTeacherPoints(id), enabled: !!id && !isOwner });
  const options = useQuery({ queryKey: ['points-request-options', id], queryFn: () => fetchRequestOptions(id), enabled: !!id && isOwner });

  return (
    <RewardsFrame title="Request points">
      {!isOwner ? <EmptyCard>{onlyOwnerCanUse(owner.data?.name)}</EmptyCard>
        : !options.data ? <LoadState loading={options.isLoading} error={options.isError} onRetry={() => options.refetch()} what="the colleagues and rules" />
        : <RequestForm teacherId={id} options={options.data} reload={() => options.refetch()} />}
    </RewardsFrame>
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
  const [colleague, setColleague] = useState(start.colleague);
  const [ruleId, setRuleId] = useState(start.ruleId);
  const [note, setNote] = useState(start.note);
  const [sending, setSending] = useState(false);
  // A refusal's line at its field, until what it's about changes; anything else above Send.
  const [colleagueLine, setColleagueLine] = useState<FieldLine | null>(null);
  const [ruleLine, setRuleLine] = useState<FieldLine | null>(null);
  // The server said this person may grant the picked colleague themselves: shown at once, before the options reload.
  const [refusedCanGrant, setRefusedCanGrant] = useState<string | null>(null);
  const [formError, setFormError] = useState<'unconfirmed' | string | null>(null);
  const grantLink = useRef<HTMLAnchorElement>(null);
  const after = useRef<'grant' | 'colleague-line' | 'rule' | null>(null);
  useWarnOnUnload(!!note.trim() && !sending);
  useEffect(() => { saveDraft(teacherId, { colleague, ruleId, note }); }, [teacherId, colleague, ruleId, note]);

  const picked = options.colleagues.find(c => c.teacherId === colleague) ?? null;
  const rule = options.rules.find(r => r.id === ruleId) ?? null;
  // The rule's request limit for this colleague this month (BR-PTS-220 to 226); null with no limit.
  const limit = picked ? ruleLimit(options, picked.teacherId, rule) : null;
  const atLimit = !!limit && limit.left === 0;
  const tooLong = note.length > NOTE_MAX;
  const canGrant = !!picked && (picked.blocked === 'canGrant' || refusedCanGrant === picked.teacherId);
  // A line at a field already says why Send is off: no second line above it.
  const fieldSaysWhy = canGrant || atLimit || tooLong || colleagueLine?.tone === 'red' || ruleLine?.tone === 'red';
  const why = missing({ colleague, ruleId, note });
  const canSend = !why && !fieldSaysWhy && !sending;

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
  const pickRule = (value: string) => { setRuleId(value); setRuleLine(null); setFormError(null); };

  const refused = (e: ApiError) => {
    const name = picked?.name ?? 'them';
    const code = e.code as SendRequestRefusal | undefined;
    reload();
    if (code === 'CAN_GRANT') { setRefusedCanGrant(colleague); after.current = canOpenStaffPoints ? 'grant' : 'colleague-line'; return; }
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
      setRuleLine({ tone: 'red', text: `“${rule?.label ?? 'That rule'}” can’t be requested any more. Choose another rule.` });
      after.current = 'rule'; return;
    }
    if (code === 'REQUEST_LIMIT') {
      // Another tab's send reached it first. Worded here from the refusal's numbers, as the at-limit line is (one copy).
      const { limit: max, count, month } = (e.body ?? {}) as { limit?: unknown; count?: unknown; month?: unknown };
      const text = rule && typeof max === 'number' && typeof count === 'number' && typeof month === 'string'
        ? limitReachedText(name, rule.label, max, month, count) : e.message;
      setRuleLine({ tone: 'red', text, atLimit: true });
      after.current = 'rule'; return;
    }
    setFormError(e.message);
  };

  const send = async (e: FormEvent) => {
    e.preventDefault();
    if (!canSend) return;
    setSending(true);
    setFormError(null);
    try {
      await sendPointsRequest(teacherId, { teacherId: colleague, ruleId, note: note.trim() });
      clearDraft(teacherId);
      void qc.invalidateQueries({ queryKey: ['points-request-options', teacherId] });
      await qc.invalidateQueries({ queryKey: ['points-requests', teacherId] });
      showToast('Request sent');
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
    }
  };

  // Desktop boxes match SearchSelect's (40 / 14), so all three line up; phone 44 / 16.
  const box: CSSProperties = {
    width: '100%', boxSizing: 'border-box', minHeight: isMobile ? 44 : 40, padding: '8px 12px', fontSize: isMobile ? 16 : 14,
    color: RC.text, background: '#fff', border: '1px solid #cbd5e1', borderRadius: 8, fontFamily: 'inherit',
  };
  const rulesAsSearch = options.rules.length > RULES_AS_SEARCH;
  const ruleOptions = forOptions(options, picked?.teacherId ?? '', rulesAsSearch, fmtPts);
  const colleagueName = picked?.name ?? '';
  const ruleWrong = ruleLine?.tone === 'red';
  const leftLine = picked ? limitLeftText(colleagueName, limit) : null;

  return (
    <form onSubmit={send} noValidate style={{ ...card, padding: 16 }}>
      <fieldset disabled={sending} style={{ border: 'none', margin: 0, padding: 0, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 24 }}>
        <div>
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
        </div>

        <div>
          <Label htmlFor={RULE_BOX}>For</Label>
          {rulesAsSearch ? (
            <SearchSelect id={RULE_BOX} options={ruleOptions} value={ruleId} onChange={pickRule} placeholder="Choose an earning rule"
              noMatches="No rules match." invalid={ruleWrong} describedBy={RULE_LINE} />
          ) : (
            <select id={RULE_BOX} value={ruleId} onChange={e => pickRule(e.target.value)} disabled={!options.rules.length}
              aria-invalid={ruleWrong || undefined} aria-describedby={RULE_LINE}
              style={{ ...box, ...(options.rules.length ? {} : offStyle), ...(ruleWrong ? { borderColor: RC.red } : {}) }}>
              <option value="">{options.rules.length ? 'Choose an earning rule' : 'No earning rule can be requested now.'}</option>
              {ruleOptions.map(o => <option key={o.value} value={o.value} disabled={o.disabled}>{o.label}</option>)}
            </select>
          )}
          <div id={RULE_LINE}>
            {ruleLine ? <Line tone={ruleLine.tone}>{ruleLine.text}</Line>
              : rule && limit && atLimit ? <Line tone="info">{limitReachedText(colleagueName, rule.label, limit.limit, options.month, limit.used)}</Line>
              : rule && (
                <>
                  <span style={{ display: 'block', marginTop: 8, fontSize: 13, color: RC.muted }}>{fmtPts(rule.amount)} points, set by the rule.</span>
                  <CoreValuesLine names={rule.coreValues.map(v => v.name)} />
                  {leftLine && <span style={{ display: 'block', marginTop: 8, fontSize: 13, color: RC.muted }}>{leftLine}</span>}
                </>
              )}
          </div>
        </div>

        <div>
          <Label htmlFor="request-note">What you saw</Label>
          <span id="request-note-hint" style={{ display: 'block', margin: '-4px 0 8px', fontSize: 13, lineHeight: 1.45, color: tooLong ? RC.red : RC.muted, fontWeight: tooLong ? 600 : 400 }}>
            {tooLong
              ? `Use ${NOTE_MAX} characters or fewer. This has ${note.length.toLocaleString('en-MY')}.`
              : 'Describe what your colleague did. Having no incidents, complaints or sick days isn’t a reason. Don’t name a child.'}
          </span>
          <textarea id="request-note" rows={4} value={note} onChange={e => { setNote(e.target.value); setFormError(null); }}
            aria-describedby="request-note-hint" aria-invalid={tooLong || undefined}
            style={{ ...box, display: 'block', minHeight: 96, resize: 'vertical', lineHeight: 1.45, fieldSizing: 'content', ...(tooLong ? { borderColor: RC.red } : {}) } as CSSProperties} />
        </div>
      </fieldset>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 16, fontSize: 13, lineHeight: 1.45, color: RC.sub }}>
        <span>If it’s approved, {picked ? <strong>{colleagueName}</strong> : 'your colleague'} will see that you suggested it.</span>
        <span>About a child’s safety? Use the <Link to={`/teachers/${teacherId}/incidents/new`} style={inlineLink}>Incident Log</Link>.</span>
      </div>

      <div style={{ marginTop: 16 }}>
        {formError === 'unconfirmed' ? (
          <p role="alert" style={{ margin: '0 0 8px', fontSize: 13, fontWeight: 600, color: RC.red }}>
            We couldn’t confirm the request. Check <Link to={`/teachers/${teacherId}/rewards/requests`} style={{ ...inlineLink, color: RC.red }}>My requests</Link> before you send it again.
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
          {sending ? 'Sending…' : 'Send request'}
        </button>
      </div>
    </form>
  );
}

const inlineLink: CSSProperties = { color: RC.accent, fontWeight: 700, textDecoration: 'underline' };

function Label({ htmlFor, children }: { htmlFor: string; children: string }) {
  return <label htmlFor={htmlFor} style={{ display: 'block', marginBottom: 8, fontSize: 13, fontWeight: 600, color: '#334155' }}>{children}</label>;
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
