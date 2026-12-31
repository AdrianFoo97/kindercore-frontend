import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faLocationDot, faPlus, faWrench } from '@fortawesome/free-solid-svg-icons';
import { fetchFacilityAttachment, fetchMyFacilityIssues, type FacilityIssue } from '../../api/facilityIssues.js';
import { TEACHER_FAB_CLEARANCE } from '../../components/common/TeacherFab.js';
import PrivateAttachments from '../../components/common/PrivateAttachments.js';
import LoadingSpinner from '../../components/common/LoadingSpinner.js';
import SegmentedControl from '../../components/common/SegmentedControl.js';
import { StaffStateCard, StaffStatePill } from '../../components/common/StaffStateCard.js';
import { StaffStatusLine } from '../../components/common/StaffStatusLine.js';
import { StaffLeadCircle, StaffNote, StaffRow, StaffRowList, STAFF_ROW_META, STAFF_ROW_TITLE } from '../../components/common/StaffRowList.js';
import { StaffCreateAction } from '../../components/common/StaffCreateAction.js';
import { STAFF_RADIUS } from '../../components/common/staffTheme.js';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import { useFailedLoad } from '../../hooks/useFailedLoad.js';
import { useOthersStaffApp } from '../../hooks/useOthersStaffApp.js';
import { ON_RETURN } from '../../api/refresh.js';
import { RewardsFrame } from '../rewards/rewardsUi.js';
import { OthersAppBand } from '../staffApp/OthersAppOnly.js';
import { FACILITY_STATUS_LABEL, ageLabel, sortForQueue } from './facilityDisplay.js';
import { CATEGORY_ICON, STAFF_STATUS_STEP, URGENT_LOOK } from './facilityLook.js';

// Teacher app → Facilities: report something broken (door, leaking pipe…)
// and see where each of your reports stands, with the office's latest note.
// Reached from Home's quick actions.

/** Ongoing (Open and In progress — what's still being dealt with, shown on arrival) or Resolved. */
type Filter = 'ONGOING' | 'RESOLVED';
const isShown = (r: FacilityIssue, f: Filter) => (f === 'RESOLVED') === (r.status === 'RESOLVED');
const FILTERS: { key: Filter; label: string }[] = [
  { key: 'ONGOING', label: 'Ongoing' },
  { key: 'RESOLVED', label: FACILITY_STATUS_LABEL.RESOLVED },
];
const EMPTY_FILTER_TITLE: Record<Filter, string> = { ONGOING: 'Nothing ongoing.', RESOLVED: 'Nothing resolved yet.' };
const LEAD = { bg: '#e0f2fe', fg: '#0369a1' };

export default function TeacherFacilitiesPage() {
  const { id } = useParams<{ id: string }>();
  // Someone else's app (View Staff App): their facility reports, read-only — nothing filed or changed as the viewer (user, 2026-12-28).
  const others = useOthersStaffApp(id);
  const navigate = useNavigate();
  const { isMobile } = useIsMobile();
  const query = useQuery({
    queryKey: ['my-facility-issues'], queryFn: fetchMyFacilityIssues,
    // The office moves these from another device — always reload when opened or when the app comes back to the front.
    ...ON_RETURN,
  });
  const load = useFailedLoad(query);
  const reports = query.data ?? [];
  const [filter, setFilter] = useState<Filter>('ONGOING');
  const shown = sortForQueue(reports.filter(r => isShown(r, filter)));
  const newReport = () => navigate(`/teachers/${id}/facilities/new`);

  return (
    // Phone: the floating "+" above the nav. Wider screens: a pill beside the title. Neither in someone else's app.
    <RewardsFrame title="Facilities" action={others ? undefined : <StaffCreateAction label="Report a facility issue" onClick={newReport} />}>
      {others && <OthersAppBand what="facility reports" action="report a facility issue" />}

      {reports.length > 0 && (
        <div style={{ marginBottom: 16 }}>
          <SegmentedControl<Filter> tone="staff" ariaLabel="Show reports" value={filter} onChange={setFilter}
            segments={FILTERS.map(f => ({ ...f, count: reports.filter(r => isShown(r, f.key)).length }))} />
        </div>
      )}

      {/* States in order: error (retry) → loading → empty → filtered to nothing → content. */}
      {load.failed ? (
        <StaffStateCard tone="error" title="Couldn’t load your reports.">
          <StaffStatePill busy={load.retrying} onClick={load.retry}>Retry</StaffStatePill>
        </StaffStateCard>
      ) : query.isPending ? (
        <LoadingSpinner delay={250} />
      ) : reports.length === 0 ? (
        <StaffStateCard icon={faWrench} title="Nothing reported yet." body="Report anything broken or unsafe — a door, a leak, the aircon.">
          {!others && <StaffStatePill variant="outline" icon={faPlus} onClick={newReport}>Report a facility issue</StaffStatePill>}
        </StaffStateCard>
      ) : shown.length === 0 ? (
        <StaffStateCard title={EMPTY_FILTER_TITLE[filter]} />
      ) : (
        <StaffRowList>
          {shown.map((r, i) => <ReportRow key={r.id} report={r} divided={i > 0} />)}
        </StaffRowList>
      )}

      {isMobile && !others && <div style={{ height: TEACHER_FAB_CLEARANCE + 16 }} />}
    </RewardsFrame>
  );
}

function ReportRow({ report: r, divided }: { report: FacilityIssue; divided: boolean }) {
  const { step, tone } = STAFF_STATUS_STEP[r.status];
  // Red only for a real problem still to fix — a resolved report is no longer urgent (as the office's list).
  const urgent = r.urgency === 'URGENT' && r.status !== 'RESOLVED';
  return (
    <StaffRow divided={divided} lead={<StaffLeadCircle icon={CATEGORY_ICON[r.category]} bg={LEAD.bg} fg={LEAD.fg} />}>
      <p style={STAFF_ROW_TITLE}>{r.title}</p>
      <p style={STAFF_ROW_META}>
        <FontAwesomeIcon icon={faLocationDot} aria-hidden style={{ fontSize: 11, marginRight: 4 }} />{r.location} · {ageLabel(r.createdAt)}
      </p>
      <StaffStatusLine step={step} tone={tone} label={FACILITY_STATUS_LABEL[r.status]}>
        {urgent && (
          <span style={{
            padding: '2px 8px', borderRadius: STAFF_RADIUS.pill, background: URGENT_LOOK.bg, color: URGENT_LOOK.fg, fontSize: 12, fontWeight: 800,
          }}>Urgent</span>
        )}
      </StaffStatusLine>
      {!!r.attachments?.length && (
        <PrivateAttachments files={r.attachments} cacheKey={['facility-attachment', r.id]} load={fileId => fetchFacilityAttachment(r.id, fileId)} marginTop={12} />
      )}
      {r.statusNote && <StaffNote>{r.statusNote}</StaffNote>}
    </StaffRow>
  );
}
