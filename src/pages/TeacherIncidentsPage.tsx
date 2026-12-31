import { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faBookMedical, faLocationDot, faPlus } from '@fortawesome/free-solid-svg-icons';
import { useIsMobile } from '../hooks/useIsMobile.js';
import { useFailedLoad } from '../hooks/useFailedLoad.js';
import { useOthersStaffApp } from '../hooks/useOthersStaffApp.js';
import {
  fetchMyIncidents, fmtIncidentTime, todayInMalaysia, INCIDENT_STATUS_LABEL, type IncidentReport, type IncidentStatus,
} from '../api/incidents.js';
import { TEACHER_FAB_CLEARANCE } from '../components/common/TeacherFab.js';
import SegmentedControl from '../components/common/SegmentedControl.js';
import LoadingSpinner from '../components/common/LoadingSpinner.js';
import { StaffStateCard, StaffStatePill } from '../components/common/StaffStateCard.js';
import { StaffStatusLine, type StaffStep } from '../components/common/StaffStatusLine.js';
import { StaffRow, StaffRowList, STAFF_ROW_META, STAFF_ROW_TITLE } from '../components/common/StaffRowList.js';
import { StaffCreateAction } from '../components/common/StaffCreateAction.js';
import { STAFF, STAFF_RADIUS, type StaffStatusTone } from '../components/common/staffTheme.js';
import { ON_RETURN } from '../api/refresh.js';
import { SR_ONLY } from '../utils/srOnly.js';
import { RewardsFrame } from './rewards/rewardsUi.js';
import { OthersAppBand } from './staffApp/OthersAppOnly.js';

// Teacher app → My Incident Reports: what this teacher has filed and where
// each one stands (status only — the office's follow-up notes, comments and
// parent reactions stay with the office). Reached from Home.

/** The staff look of each status: its step and tone. */
const STATUS_STEP: Record<IncidentStatus, { step: StaffStep; tone: StaffStatusTone }> = {
  OPEN: { step: 1, tone: 'waiting' },
  PARENT_INFORMED: { step: 2, tone: 'moving' },
  RESOLVED: { step: 3, tone: 'done' },
};

/** Everything not yet resolved — Open and Parent informed. */
const ONGOING = 'ONGOING';
type StatusFilter = typeof ONGOING | 'RESOLVED';
const STATUS_FILTERS: { key: StatusFilter; label: string }[] = [
  { key: ONGOING, label: 'Ongoing' },
  { key: 'RESOLVED', label: INCIDENT_STATUS_LABEL.RESOLVED },
];
const EMPTY_FILTER_TITLE: Record<StatusFilter, string> = { [ONGOING]: 'Nothing ongoing.', RESOLVED: 'Nothing resolved yet.' };
const matches = (status: IncidentStatus, f: StatusFilter) => (f === ONGOING ? status !== 'RESOLVED' : status === 'RESOLVED');

/** An incident's day, read straight from its 'YYYY-MM-DD' (no time-zone shift): "10", "Dec", "Tue", 2026. */
function incidentDay(iso: string) {
  const [y, m, d] = iso.split('-').map(Number);
  const at = new Date(Date.UTC(y, m - 1, d));
  const part = (o: Intl.DateTimeFormatOptions) => at.toLocaleDateString('en-GB', { ...o, timeZone: 'UTC' });
  return { year: y, day: d, month: part({ month: 'short' }), weekday: part({ weekday: 'short' }) };
}

export default function TeacherIncidentsPage() {
  const { id } = useParams<{ id: string }>();
  // Someone else's app (View Staff App): their incident reports, read-only — nothing filed or changed as the viewer (user, 2026-12-28).
  const others = useOthersStaffApp(id);
  const navigate = useNavigate();
  const { isMobile } = useIsMobile();
  const query = useQuery({ queryKey: ['my-incidents'], queryFn: fetchMyIncidents, ...ON_RETURN });
  const load = useFailedLoad(query);
  const reports = query.data ?? [];
  // Ongoing first — the reports not yet resolved, which the teacher is still waiting on.
  const [filter, setFilter] = useState<StatusFilter>(ONGOING);
  const shown = reports.filter(r => matches(r.status, filter));
  const newReport = () => navigate(`/teachers/${id}/incidents/new`);
  const thisYear = Number(todayInMalaysia().slice(0, 4));

  return (
    // Phone: the floating "+" above the nav. Wider screens: a pill beside the title. Neither in someone else's app.
    <RewardsFrame title="Incident log" action={others ? undefined : <StaffCreateAction label="Report an incident" onClick={newReport} />}>
      {others && <OthersAppBand what="incident reports" action="report an incident" />}

      {reports.length > 0 && (
        <div style={{ marginBottom: 16 }}>
          <SegmentedControl<StatusFilter> tone="staff" ariaLabel="Show reports" value={filter} onChange={setFilter}
            segments={STATUS_FILTERS.map(f => ({ ...f, count: reports.filter(r => matches(r.status, f.key)).length }))} />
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
        <StaffStateCard icon={faBookMedical} title="No incidents reported." body="If a child gets hurt, report it here straight away.">
          {!others && <StaffStatePill variant="outline" icon={faPlus} onClick={newReport}>Report an incident</StaffStatePill>}
        </StaffStateCard>
      ) : shown.length === 0 ? (
        <StaffStateCard title={EMPTY_FILTER_TITLE[filter]} />
      ) : (
        // Not tappable: the teacher sees where each stands; the follow-up stays with the office.
        <StaffRowList>
          {shown.map((r, i) => <IncidentRow key={r.id} report={r} divided={i > 0} thisYear={thisYear} />)}
        </StaffRowList>
      )}

      {isMobile && !others && <div style={{ height: TEACHER_FAB_CLEARANCE + 16 }} />}
    </RewardsFrame>
  );
}

function IncidentRow({ report: r, divided, thisYear }: { report: IncidentReport; divided: boolean; thisYear: number }) {
  const { step, tone } = STATUS_STEP[r.status];
  const day = incidentDay(r.incidentDate);
  return (
    <StaffRow divided={divided} lead={(
      <span aria-hidden style={{
        width: 44, height: 44, borderRadius: STAFF_RADIUS.tile, background: STAFF.tileFill,
        display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
      }}>
        <span style={{ fontSize: 17, fontWeight: 800, color: STAFF.plum, lineHeight: 1, fontVariantNumeric: 'tabular-nums' }}>{day.day}</span>
        <span style={{ marginTop: 2, fontSize: 12, fontWeight: 700, color: STAFF.dusk, lineHeight: 1 }}>{day.month}</span>
      </span>
    )}>
      <p style={STAFF_ROW_TITLE}>{[...r.students.map(s => s.childName), ...(r.otherChildren ? [r.otherChildren] : [])].join(', ')}</p>
      <p style={STAFF_ROW_META}>
        {/* The tile's day and month are hidden from screen readers: the date is said here instead ("Tue 10 Dec", "4 Nov 2025"). */}
        {day.year === thisYear
          ? <>{day.weekday}<span style={SR_ONLY}> {day.day} {day.month}</span></>
          : <><span style={SR_ONLY}>{day.day} {day.month} </span>{day.year}</>}
        , {fmtIncidentTime(r.incidentTime)} ·{' '}
        <FontAwesomeIcon icon={faLocationDot} aria-hidden style={{ fontSize: 11, marginRight: 4 }} />{r.location}
      </p>
      <StaffStatusLine step={step} tone={tone} label={INCIDENT_STATUS_LABEL[r.status]} />
    </StaffRow>
  );
}
