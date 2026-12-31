import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faChevronRight, faLightbulb, faPenToSquare, faPlus } from '@fortawesome/free-solid-svg-icons';
import TeacherFab, { TEACHER_FAB_CLEARANCE } from '../../components/common/TeacherFab.js';
import { fetchRevisions, type SopTemplateRevision } from '../../api/sop-revisions.js';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import { STATUS_TEXT, fmtDate, kindLabel, parseSuggestionTab, sentSuggestions, suggestionsOn, type SuggestionTab } from './mySuggestions.js';
import SegmentedControl from '../../components/common/SegmentedControl.js';
import { C, STAFF_TONE, TONE, card, pageStyle, theme } from './mySuggestionsTheme.js';
import { feedbackSummary } from './reviewComments.js';
import LoadingSpinner from '../../components/common/LoadingSpinner.js';
import { StaffStateCard, StaffStatePill } from '../../components/common/StaffStateCard.js';
import { StaffLeadCircle, StaffNote, StaffRow, StaffRowList, STAFF_ROW_META, STAFF_ROW_TITLE } from '../../components/common/StaffRowList.js';
import { StaffCreateAction } from '../../components/common/StaffCreateAction.js';
import { STAFF, STAFF_RADIUS, STAFF_STATUS } from '../../components/common/staffTheme.js';
import { useFailedLoad, type FailedLoad } from '../../hooks/useFailedLoad.js';
import { RewardsFrame } from '../rewards/rewardsUi.js';
import { TEACHER_NAV_TOP } from '../../components/common/TeacherMobileNav.js';

const SUGGEST_NEW_PATH = '/operations/sops/propose';

/** /operations/sops/my-suggestions — every How-To Guide suggestion this person sent, and where it stands. */
export default function MySuggestionsPage() {
  const [params, setParams] = useSearchParams();
  const teacher = params.get('app') === 'teacher';
  const { isMobile } = useIsMobile();
  const t = theme(teacher);
  const query = useQuery({
    queryKey: ['sop-revisions', 'mine'],
    queryFn: () => fetchRevisions(),
  });
  const { data = [], isLoading, isError, refetch } = query;
  const load = useFailedLoad(query);
  const mine = sentSuggestions(data);
  // The tab lives in the URL (?tab=done) so Back returns to it.
  const tab = parseSuggestionTab(params.get('tab'));
  const setTab = (next: SuggestionTab) => setParams(prev => {
    const p = new URLSearchParams(prev);
    if (next === 'progress') p.delete('tab'); else p.set('tab', next);
    return p;
  }, { replace: true });
  const inProgress = suggestionsOn(mine, 'progress');
  const done = suggestionsOn(mine, 'done');
  const shown = tab === 'progress' ? inProgress : done;
  const suffix = teacher ? '?app=teacher' : '';
  const navigate = useNavigate();
  const suggestNew = () => navigate(`${SUGGEST_NEW_PATH}${suffix}`);

  if (teacher) {
    return (
      <TeacherSuggestions tab={tab} setTab={setTab} inProgress={inProgress} done={done} pending={query.isPending} load={load}
        onSuggestNew={suggestNew} />
    );
  }

  return (
    // Extra room at the bottom on a phone so the floating "+" never covers the last suggestion.
    <div style={{ ...pageStyle(teacher, isMobile), ...(isMobile ? { paddingBottom: 32 + TEACHER_FAB_CLEARANCE } : {}) }}>
      <div style={{ maxWidth: 760, margin: '0 auto' }}>
        {/* Same "magazine" title as the teacher app's other screens (Incident Log, Facilities, Requests). */}
        <h1 style={{ margin: '0 0 16px', paddingLeft: 4, fontSize: isMobile ? 30 : 24, fontWeight: 800, letterSpacing: '-0.02em' }}>My guide ideas</h1>

        {/* Suggesting a new guide lives here, with its follow-up — the floating "+" on a phone
            (same as Incident Log / Facilities / Requests), a full-width button on wider screens. */}
        {isMobile ? (
          <TeacherFab label="Suggest a new guide" onClick={() => navigate(`${SUGGEST_NEW_PATH}${suffix}`)} />
        ) : (
          <button type="button" onClick={() => navigate(`${SUGGEST_NEW_PATH}${suffix}`)} style={{
            display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, width: '100%', minHeight: 44, padding: 12,
            border: 'none', borderRadius: 12, background: t.accent, color: '#fff', fontSize: 15, fontWeight: 700,
            fontFamily: 'inherit', cursor: 'pointer', marginBottom: 16,
          }}>
            <FontAwesomeIcon icon={faPlus} style={{ fontSize: 13 }} /> Suggest a new guide
          </button>
        )}

        {isLoading && <p style={{ color: C.muted, fontSize: 14 }}><LoadingSpinner /></p>}
        {isError && (
          <p role="alert" style={{ color: C.no, fontSize: 14 }}>
            Couldn’t load your guide ideas.{' '}
            <button type="button" onClick={() => refetch()} style={{ border: 'none', background: 'none', padding: 0, color: t.accent, fontWeight: 700, fontSize: 14, fontFamily: 'inherit', cursor: 'pointer' }}>Try again</button>
          </p>
        )}

        {!isLoading && !isError && mine.length === 0 && (
          <div style={{ ...card, textAlign: 'center', padding: '32px 16px' }}>
            <FontAwesomeIcon icon={faLightbulb} style={{ fontSize: 24, color: t.accent }} />
            <p style={{ fontSize: 15, fontWeight: 700, margin: '12px 0 4px' }}>No guide ideas yet</p>
            <p style={{ fontSize: 14, color: C.muted, margin: 0, lineHeight: 1.5 }}>
              {`Open a guide and tap Suggest an Edit to improve it, or ${isMobile ? 'tap +' : 'use the button above'} to suggest a new guide.`}
            </p>
          </div>
        )}

        {/* Two tabs — In progress (what's sent back to you sits at the top) and Done.
            Each card still shows its exact status. */}
        {!isLoading && !isError && mine.length > 0 && (
          <>
            <div style={{ marginBottom: 16 }}>
              <SegmentedControl<SuggestionTab> ariaLabel="Show guide ideas" accent={t.accent} value={tab} onChange={setTab}
                segments={[
                  { key: 'progress', label: 'In progress', count: inProgress.length },
                  { key: 'done', label: 'Done', count: done.length },
                ]} />
            </div>
            {shown.length === 0 ? (
              <p style={{ ...card, margin: 0, textAlign: 'center', padding: '24px 16px', fontSize: 14, color: C.muted }}>
                {tab === 'progress' ? 'Nothing in progress — every idea you sent has been decided.' : 'Nothing decided yet.'}
              </p>
            ) : (
              <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 8 }}>
                {shown.map(r => <SuggestionRow key={r.id} r={r} to={`/operations/sops/my-suggestions/${r.id}${suffix}`} />)}
              </ul>
            )}
          </>
        )}
      </div>    </div>
  );
}

function SuggestionRow({ r, to }: { r: SopTemplateRevision; to: string }) {
  const status = STATUS_TEXT[r.status as keyof typeof STATUS_TEXT];
  const tone = TONE[status?.tone ?? 'review'];
  // The overall note, or "2 step comments" when the feedback is all on steps.
  const summary = feedbackSummary(r.reviewNote, r.reviewCommentsJson);
  return (
    <li>
      <Link to={to} style={{ ...card, display: 'flex', alignItems: 'center', gap: 12, textDecoration: 'none', color: 'inherit', minHeight: 44 }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 15, fontWeight: 700, color: C.text, overflowWrap: 'anywhere' }}>{r.title}</div>
          <div style={{ fontSize: 13, color: C.muted, marginTop: 2 }}>{kindLabel(r)} · sent {fmtDate(r.createdAt)}</div>
          {/* The supervisor's feedback, when it's sent back or not approved. */}
          {(r.status === 'REJECTED' || r.status === 'CHANGES_REQUESTED') && summary && (
            <div style={{ fontSize: 13, color: C.body, marginTop: 6, lineHeight: 1.4, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {r.reviewNote ? `“${summary}”` : summary}
            </div>
          )}
          {status && (
            <span style={{ display: 'inline-block', marginTop: 8, padding: '2px 10px', borderRadius: 999, fontSize: 12, fontWeight: 700, color: tone.fg, background: tone.bg }}>
              {status.label}
            </span>
          )}
        </div>
        <FontAwesomeIcon icon={faChevronRight} aria-hidden style={{ color: '#94a3b8', fontSize: 13 }} />
      </Link>
    </li>
  );
}

const TEACHER_EMPTY_TAB: Record<SuggestionTab, string> = { progress: 'Nothing in progress.', done: 'Nothing decided yet.' };
const IDEA_LEAD = { bg: '#fef3c7', fg: '#a16207' };
/**
 * Room under the list for the floating "+" on a phone. This route has no tab bar (so no shell padding for it), but the
 * "+" still floats at the bar's height: leave its height above that — its 16 gap, its 54, then 16 clear — less the
 * frame's own 24.
 */
const FAB_ROOM = `calc(${TEACHER_NAV_TOP} + ${16 + 54 + 16 - 24}px)`;

/** The teacher app's look (?app=teacher): the staff frame, one card of rows, the staff states. Admin keeps the page above. */
function TeacherSuggestions({ tab, setTab, inProgress, done, pending, load, onSuggestNew }: {
  tab: SuggestionTab; setTab: (next: SuggestionTab) => void; inProgress: SopTemplateRevision[]; done: SopTemplateRevision[];
  pending: boolean; load: FailedLoad; onSuggestNew: () => void;
}) {
  const { isMobile } = useIsMobile();
  const shown = tab === 'progress' ? inProgress : done;
  const anySent = inProgress.length + done.length > 0;
  return (
    // Phone: the floating "+" above the nav. Wider screens: a pill beside the title.
    <RewardsFrame title="My guide ideas" action={<StaffCreateAction label="Suggest a new guide" onClick={onSuggestNew} />}>
      {anySent && (
        <div style={{ marginBottom: 16 }}>
          <SegmentedControl<SuggestionTab> tone="staff" ariaLabel="Show guide ideas" value={tab} onChange={setTab}
            segments={[
              { key: 'progress', label: 'In progress', count: inProgress.length },
              { key: 'done', label: 'Done', count: done.length },
            ]} />
        </div>
      )}

      {/* States in order: error (retry) → loading → empty → filtered to nothing → content. */}
      {load.failed ? (
        <StaffStateCard tone="error" title="Couldn’t load your guide ideas.">
          <StaffStatePill busy={load.retrying} onClick={load.retry}>Retry</StaffStatePill>
        </StaffStateCard>
      ) : pending ? (
        <LoadingSpinner delay={250} />
      ) : !anySent ? (
        <StaffStateCard icon={faLightbulb} title="No guide ideas yet." body="To improve a guide, open it and choose Suggest an improvement.">
          <StaffStatePill variant="outline" icon={faPlus} onClick={onSuggestNew}>Suggest a new guide</StaffStatePill>
        </StaffStateCard>
      ) : shown.length === 0 ? (
        <StaffStateCard title={TEACHER_EMPTY_TAB[tab]} />
      ) : (
        <StaffRowList>
          {shown.map((r, i) => <TeacherSuggestionRow key={r.id} r={r} divided={i > 0} to={`/operations/sops/my-suggestions/${r.id}?app=teacher`} />)}
        </StaffRowList>
      )}

      {isMobile && <div style={{ height: FAB_ROOM }} />}
    </RewardsFrame>
  );
}

function TeacherSuggestionRow({ r, divided, to }: { r: SopTemplateRevision; divided: boolean; to: string }) {
  const status = STATUS_TEXT[r.status as keyof typeof STATUS_TEXT];
  const tone = STAFF_STATUS[STAFF_TONE[status?.tone ?? 'review']];
  const kind = kindLabel(r);
  // The overall note, or "2 step comments" when the feedback is all on steps.
  const summary = feedbackSummary(r.reviewNote, r.reviewCommentsJson);
  return (
    <StaffRow divided={divided} to={to}
      lead={<StaffLeadCircle icon={kind === 'Improvement' ? faPenToSquare : faLightbulb} bg={IDEA_LEAD.bg} fg={IDEA_LEAD.fg} />}
      trail={<FontAwesomeIcon icon={faChevronRight} aria-hidden style={{ flexShrink: 0, color: STAFF.chevron, fontSize: 13 }} />}>
      <p style={STAFF_ROW_TITLE}>{r.title}</p>
      <p style={STAFF_ROW_META}>{kind} · sent {fmtDate(r.createdAt)}</p>
      {/* The supervisor's feedback, when it's sent back or not approved. */}
      {(r.status === 'REJECTED' || r.status === 'CHANGES_REQUESTED') && summary && (
        <StaffNote lines={2}>{r.reviewNote ? `“${summary}”` : summary}</StaffNote>
      )}
      {status && (
        <span style={{
          display: 'inline-block', marginTop: 8, padding: '4px 10px', borderRadius: STAFF_RADIUS.pill,
          fontSize: 13, fontWeight: 700, lineHeight: 1.2, color: tone.fg, background: tone.bg,
        }}>{status.label}</span>
      )}
    </StaffRow>
  );
}
