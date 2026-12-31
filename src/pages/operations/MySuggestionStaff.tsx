import { useId, type CSSProperties, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faBookOpen, faChevronRight, faLightbulb, faPenToSquare } from '@fortawesome/free-solid-svg-icons';
import type { ProposedStep, ReviewComment, SopTemplateRevision } from '../../api/sop-revisions.js';
import { ApiError } from '../../api/client.js';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import { useFailedLoad } from '../../hooks/useFailedLoad.js';
import LoadingSpinner from '../../components/common/LoadingSpinner.js';
import { StaffStateCard, StaffStatePill } from '../../components/common/StaffStateCard.js';
import { StaffLeadCircle, StaffRow, StaffRowList, STAFF_ROW_META, STAFF_ROW_TITLE } from '../../components/common/StaffRowList.js';
import { STAFF, STAFF_CARD, STAFF_H3, STAFF_STATUS } from '../../components/common/staffTheme.js';
import { primaryButton } from '../../components/common/staffButtons.js';
import { RewardsFrame } from '../rewards/rewardsUi.js';
import StepCompareTable, { compareSummary } from './StepCompareTable.js';
import { STATUS_TEXT, fmtDate, resubmitPath } from './mySuggestions.js';
import { STAFF_TONE } from './mySuggestionsTheme.js';
import { commentsOffTable } from './reviewComments.js';
import { useMySuggestion } from './useMySuggestion.js';
import type { CompareRow } from './sopStepCompare.js';

// One guide idea in the staff app (AUDIT page 10): the staff frame, a status pill and one line of facts, then a
// heading over one white card per section — no eyebrow, no caps, no paragraph restating the status. Phone and
// computer share the layout. The admin look is MySuggestionPage's own.

const LIST_PATH = '/operations/sops/my-suggestions?app=teacher';
const BODY: CSSProperties = { margin: 0, fontSize: 15, color: STAFF.ink, lineHeight: 1.5, overflowWrap: 'anywhere', whiteSpace: 'pre-line' };
const LABEL: CSSProperties = { margin: 0, fontSize: 13, fontWeight: 700, color: STAFF.dusk, lineHeight: 1.35, overflowWrap: 'anywhere' };
const HAIRLINE = `1px solid ${STAFF.hairline}`;

type Revision = SopTemplateRevision;

export default function MySuggestionStaff({ id }: { id: string }) {
  const navigate = useNavigate();
  const { revision, compareRows } = useMySuggestion(id);
  const { failed, retrying, retry } = useFailedLoad(revision);
  const r = revision.data;
  const gone = revision.error instanceof ApiError && (revision.error.status === 404 || revision.error.status === 403);

  if (!r) {
    return (
      <RewardsFrame>
        {gone ? (
          <StaffStateCard icon={faLightbulb} title="This guide idea isn’t available.">
            <StaffStatePill variant="outline" onClick={() => navigate(LIST_PATH)}>My guide ideas</StaffStatePill>
          </StaffStateCard>
        ) : failed ? (
          <StaffStateCard tone="error" title="Couldn’t load this guide idea." action={{ label: 'Retry', onClick: retry, busy: retrying }} />
        ) : <LoadingSpinner delay={250} />}
      </RewardsFrame>
    );
  }

  return (
    <RewardsFrame title={r.title}>
      <StatusLine r={r} />
      <div style={{ display: 'grid', gap: 24 }}>
        <Feedback r={r} offTable={compareRows ? commentsOffTable(r.reviewCommentsJson, compareRows) : r.reviewCommentsJson} />
        {r.sopTemplateId && (r.improvementReasonsJson ?? []).length > 0 && (
          <Section title="Why it needs improving">
            {(r.improvementReasonsJson ?? []).map((reason, i) => (
              <p key={i} style={{ ...BODY, padding: '12px 16px', borderTop: i ? HAIRLINE : 'none' }}>{reason}</p>
            ))}
          </Section>
        )}
        {compareRows && (
          <Section title="What you changed" aside={compareSummary(compareRows)}>
            <CompareInCard rows={compareRows} notes={r.reviewCommentsJson} sentBack={r.status === 'CHANGES_REQUESTED'} />
          </Section>
        )}
        {(!r.sopTemplateId || r.status === 'TRIAL') && (
          <Section title={r.status === 'TRIAL' ? 'The version being tried' : 'Your guide'}>
            <StepsCard goal={r.goal} steps={r.stepsJson} />
          </Section>
        )}
        {r.sopTemplateId && (
          <StaffRowList>
            <StaffRow
              divided={false}
              to={`/operations/sops/${r.sopTemplateId}?app=teacher`}
              lead={<StaffLeadCircle icon={faBookOpen} bg={STAFF.lilac} fg={STAFF.violetText} />}
              trail={<FontAwesomeIcon icon={faChevronRight} aria-hidden style={{ flexShrink: 0, color: STAFF.chevron, fontSize: 13 }} />}
            >
              <p style={STAFF_ROW_TITLE}>Open the guide</p>
              {r.status === 'APPROVED' && r.versionNumber && <p style={STAFF_ROW_META}>Now version {r.versionNumber}</p>}
            </StaffRow>
          </StaffRowList>
        )}
      </div>
    </RewardsFrame>
  );
}

/** The pill and one line of facts: who sent it back or decided, and when — or when it was sent. */
function StatusLine({ r }: { r: Revision }) {
  const status = STATUS_TEXT[r.status as keyof typeof STATUS_TEXT];
  if (!status) return null;
  const tone = STAFF_STATUS[STAFF_TONE[status.tone]];
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8, margin: '-4px 2px 24px' }}>
      {/* White, so the lilac tones still show on the lilac wash; the words carry the status. */}
      <span style={{ padding: '4px 10px', borderRadius: 999, fontSize: 13, fontWeight: 700, color: tone.fg, background: STAFF.card }}>{status.label}</span>
      <span style={{ fontSize: 13, fontWeight: 600, color: STAFF.dusk }}>{factsLine(r)}</span>
    </div>
  );
}

function factsLine(r: Revision): string {
  const decided = r.reviewedAt ? fmtDate(r.reviewedAt) : null;
  if (r.status === 'CHANGES_REQUESTED') {
    return [r.reviewedByName ? `Sent back by ${r.reviewedByName}` : 'Sent back', decided].filter(Boolean).join(' · ');
  }
  if (r.status === 'APPROVED' || r.status === 'REJECTED') {
    return [r.reviewedByName && `By ${r.reviewedByName}`, decided ?? fmtDate(r.createdAt)].filter(Boolean).join(' · ');
  }
  return `Sent ${fmtDate(r.createdAt)}`;
}

/**
 * The supervisor's words, at the top: sent back (with "Make changes" under it), the earlier feedback after a resend, or
 * the note on a guide that wasn't approved. On trial or approved there is nothing left to act on.
 */
function Feedback({ r, offTable }: { r: Revision; offTable: ReviewComment[] | null }) {
  const { isMobile } = useIsMobile();
  const who = r.reviewedByName ?? 'your supervisor';
  const note = r.reviewNote?.trim() ?? '';
  const comments = r.status === 'REJECTED' ? [] : offTable ?? [];
  const title = r.status === 'CHANGES_REQUESTED' ? `Feedback from ${who}`
    : r.status === 'PENDING' ? `Earlier feedback from ${who}`
      : r.status === 'REJECTED' ? `Note from ${who}` : null;
  const card = title && (note || comments.length > 0) && (
    <Section title={title}>
      {note && <p style={{ ...BODY, padding: 16 }}>{note}</p>}
      {comments.map((c, i) => (
        <div key={i} style={{ padding: '12px 16px', borderTop: note || i ? HAIRLINE : 'none' }}>
          <p style={{ margin: 0, fontSize: 15, fontWeight: 700, color: STAFF.plum, lineHeight: 1.35, overflowWrap: 'anywhere' }}>{c.stepTitle}</p>
          <p style={{ margin: '2px 0 0', fontSize: 14, color: STAFF.ink, lineHeight: 1.5, overflowWrap: 'anywhere', whiteSpace: 'pre-line' }}>{c.comment}</p>
        </div>
      ))}
    </Section>
  );
  if (r.status !== 'CHANGES_REQUESTED') return card || null;
  return (
    <div>
      {card}
      <Link
        to={resubmitPath(r, true)}
        className="kc-press"
        style={{ ...primaryButton, marginTop: card ? 16 : 0, ...(isMobile ? null : { display: 'inline-flex', width: 'auto', padding: '0 24px' }) }}
      >
        <FontAwesomeIcon icon={faPenToSquare} aria-hidden style={{ fontSize: 14 }} /> Make changes
      </Link>
    </div>
  );
}

/** A heading on the wash over one white card; `aside` sits at the heading's right (the comparison's summary). */
function Section({ title, aside, children }: { title: string; aside?: string; children: ReactNode }) {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId}>
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', flexWrap: 'wrap', columnGap: 12, rowGap: 4, margin: '0 2px 12px' }}>
        <h2 id={headingId} style={{ ...STAFF_H3, margin: 0 }}>{title}</h2>
        {aside && <span style={{ fontSize: 13, fontWeight: 600, color: STAFF.dusk }}>{aside}</span>}
      </div>
      <div style={STAFF_CARD}>{children}</div>
    </section>
  );
}

function CompareInCard({ rows, notes, sentBack }: { rows: CompareRow<ProposedStep>[]; notes: ReviewComment[] | null; sentBack: boolean }) {
  const { isMobile } = useIsMobile();
  return (
    <StepCompareTable
      look="staff"
      rows={rows}
      notes={notes}
      notesLabel={sentBack ? 'To change' : 'Earlier comment'}
      afterLabel="Your version"
      isMobile={isMobile}
    />
  );
}

/** The goal (when there is one), then the steps under their sections, numbered on through. */
function StepsCard({ goal, steps }: { goal: string | null; steps: ProposedStep[] }) {
  const sections: { name: string; steps: ProposedStep[] }[] = [];
  for (const st of steps) {
    const last = sections[sections.length - 1];
    if (last && last.name === st.section) last.steps.push(st); else sections.push({ name: st.section, steps: [st] });
  }
  let n = 0;
  return (
    <>
      {goal?.trim() && (
        <div style={{ padding: 16 }}>
          <p style={LABEL}>Goal</p>
          <p style={{ ...BODY, marginTop: 4 }}>{goal}</p>
        </div>
      )}
      {sections.map((sec, i) => (
        <div key={`${sec.name}-${i}`} style={{ borderTop: goal?.trim() || i ? HAIRLINE : 'none', paddingBottom: 8 }}>
          <p style={{ ...LABEL, padding: '16px 16px 8px' }}>{sec.name}</p>
          {/* role="list": Safari drops the list's meaning once its markers are gone. */}
          <ol role="list" start={n + 1} style={{ listStyle: 'none', margin: 0, padding: 0 }}>
            {sec.steps.map((st, j) => {
              n += 1;
              return (
                <li key={j} style={{ display: 'flex', gap: 12, padding: '8px 16px' }}>
                  <span style={{
                    width: 24, height: 24, flexShrink: 0, borderRadius: 999, background: STAFF.lilac, color: STAFF.violetText,
                    fontSize: 13, fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center',
                  }}>{n}</span>
                  <div style={{ minWidth: 0 }}>
                    <p style={{ margin: 0, fontSize: 15, fontWeight: 700, color: STAFF.plum, lineHeight: 1.45, overflowWrap: 'anywhere' }}>
                      {st.title}
                    </p>
                    {st.detail && <p style={{ margin: '2px 0 0', fontSize: 14, color: STAFF.ink, lineHeight: 1.5, overflowWrap: 'anywhere', whiteSpace: 'pre-line' }}>{st.detail}</p>}
                  </div>
                </li>
              );
            })}
          </ol>
        </div>
      ))}
    </>
  );
}
