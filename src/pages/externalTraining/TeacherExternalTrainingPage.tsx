import { useRef } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faChevronDown, faChevronRight, faGraduationCap } from '@fortawesome/free-solid-svg-icons';
import { externalTrainingKey, fetchExternalTraining, type StaffCourse, type StaffTraining } from '../../api/externalTraining.js';
import { ON_RETURN } from '../../api/refresh.js';
import LoadingSpinner from '../../components/common/LoadingSpinner.js';
import { RefreshFailedLine, StaffStateCard, StaffStatePill } from '../../components/common/StaffStateCard.js';
import { StaffNote, StaffRow, StaffRowList, STAFF_ROW_META, STAFF_ROW_TITLE } from '../../components/common/StaffRowList.js';
import { STAFF, STAFF_H1, STAFF_H3, STAFF_RADIUS } from '../../components/common/staffTheme.js';
import { TEACHER_CONTENT_TOP } from '../../components/common/TeacherTopBar.js';
import { useFailedLoad } from '../../hooks/useFailedLoad.js';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import { useOthersStaffApp } from '../../hooks/useOthersStaffApp.js';
import { semesterText } from '../payIncentives/incentiveWords.js';
import { ViewOnlyBand } from '../rewards/rewardsUi.js';
import { recordGroups } from './trainingWords.js';
import {
  courseKindText, groupHeading, NO_LONGER_ON_LIST, statusWord, viewingTrainingText, waitingForText, whyText,
} from './staffTrainingWords.js';
import { CONTENT_MAX, STATUS_LOOK, StatusCircle } from './staffTrainingUi.js';

// Staff app → My training → External training (the designer's spec §4, §10): a period picker, then the courses grouped by
// how often they're needed (mandatory first), then "No longer on your list". The picked semester stays in the address
// (`?semester=`, replaced) so Back from a course returns to it. Someone else's app reads the same, with the band.

export default function TeacherExternalTrainingPage() {
  const { id = '' } = useParams<{ id: string }>();
  const [params, setParams] = useSearchParams();
  const semester = params.get('semester');
  const { isMobile } = useIsMobile();
  const others = useOthersStaffApp(id);
  const q = useQuery({ queryKey: externalTrainingKey(id, semester), queryFn: () => fetchExternalTraining(id, semester), enabled: !!id, ...ON_RETURN });
  const load = useFailedLoad(q);
  // The picker stays while another semester loads (or fails): its choices are the last ones read.
  const lastSemesters = useRef<string[]>([]);
  if (q.data) lastSemesters.current = q.data.semesters;
  const semesters = lastSemesters.current;

  const pick = (next: string) => setParams(p => {
    if (next === semesters[0]) p.delete('semester'); else p.set('semester', next);
    return p;
  }, { replace: true });

  return (
    <div style={{ padding: `${TEACHER_CONTENT_TOP} ${isMobile ? 16 : 32}px 32px`, minHeight: '100%', color: STAFF.ink }}>
      <div style={{ maxWidth: CONTENT_MAX, margin: '0 auto' }}>
        <h1 style={{ ...STAFF_H1, margin: '0 0 16px', paddingLeft: 4 }}>External training</h1>
        {others && q.data && <ViewOnlyBand name={q.data.firstName} preview={false} text={viewingTrainingText(q.data.firstName)} />}
        {semesters.length > 0 && (
          <div style={{ marginBottom: 24 }}>
            <SemesterPicker semesters={semesters} value={semester ?? semesters[0]} onChange={pick} />
          </div>
        )}
        {load.failed ? (
          <StaffStateCard tone="error" title="Couldn’t load your external training." body="Check your connection and try again.">
            <StaffStatePill busy={load.retrying} onClick={load.retry}>Retry</StaffStatePill>
          </StaffStateCard>
        ) : !q.data ? (
          <LoadingSpinner delay={250} label="Loading your external training" />
        ) : (
          <>
            {q.isError && (
              <div style={{ marginBottom: 12 }}>
                <RefreshFailedLine what="your external training" onRetry={() => void q.refetch()} busy={q.isFetching} />
              </div>
            )}
            <CourseGroups teacherId={id} training={q.data} picked={semester} />
          </>
        )}
      </div>
    </div>
  );
}

/** The white capsule: the period shown, a native select laid over it invisibly (16 px, so iOS doesn't zoom). */
function SemesterPicker({ semesters, value, onChange }: { semesters: string[]; value: string; onChange: (s: string) => void }) {
  return (
    <span className="kc-select-pill kc-press" style={{
      position: 'relative', display: 'inline-flex', alignItems: 'center', gap: 8, minHeight: 44, padding: '0 16px', boxSizing: 'border-box',
      borderRadius: STAFF_RADIUS.pill, background: STAFF.card, color: STAFF.plum, fontSize: 15, fontWeight: 700,
    }}>
      <span aria-hidden>{semesterText(value)}</span>
      <FontAwesomeIcon icon={faChevronDown} aria-hidden style={{ fontSize: 11, color: STAFF.dusk }} />
      <select aria-label="Semester" value={value} onChange={e => onChange(e.target.value)} className="in-frame" style={{
        position: 'absolute', inset: 0, width: '100%', height: '100%', margin: 0, opacity: 0, appearance: 'none', WebkitAppearance: 'none',
        fontSize: 16, cursor: 'pointer',
      }}>
        {semesters.map(s => <option key={s} value={s}>{semesterText(s)}</option>)}
      </select>
    </span>
  );
}

/** The groups by how often, then the history group — or the empty card. */
function CourseGroups({ teacherId, training, picked }: { teacherId: string; training: StaffTraining; picked: string | null }) {
  const isCurrent = training.semester === training.semesters[0];
  if (training.courses.length === 0) {
    return <StaffStateCard icon={faGraduationCap} title={isCurrent ? 'No outside training for your position.' : `Nothing recorded for ${semesterText(training.semester)}.`} />;
  }
  const groups = [
    ...recordGroups(training.courses.filter(c => !c.removed)).map(g => ({ heading: groupHeading(g.frequency, training.semester, isCurrent), courses: g.courses })),
    { heading: NO_LONGER_ON_LIST, courses: training.courses.filter(c => c.removed) },
  ].filter(g => g.courses.length > 0);
  const query = picked ? `?semester=${encodeURIComponent(picked)}` : '';
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      {groups.map(g => (
        <section key={g.heading}>
          <h2 style={STAFF_H3}>{g.heading}</h2>
          <StaffRowList>
            {g.courses.map((c, n) => (
              <CourseRow key={c.id} course={c} divided={n > 0} shown={training.semester}
                to={`/teachers/${teacherId}/my-training/external/${encodeURIComponent(c.id)}${query}`} />
            ))}
          </StaffRowList>
        </section>
      ))}
    </div>
  );
}

function CourseRow({ course: c, divided, shown, to }: { course: StaffCourse; divided: boolean; shown: string; to: string }) {
  return (
    <StaffRow divided={divided} to={to} lead={<StatusCircle status={c.status} />}
      trail={<FontAwesomeIcon icon={faChevronRight} aria-hidden style={{ fontSize: 12, color: STAFF.chevron, flexShrink: 0 }} />}>
      <p style={STAFF_ROW_TITLE}>{c.name}</p>
      <p style={STAFF_ROW_META}>{c.removed ? courseKindText(c) : c.mandatory ? 'Mandatory' : 'Optional'}</p>
      <p style={{ margin: '4px 0 0', fontSize: 13, fontWeight: 700, color: STATUS_LOOK[c.status].word }}>{statusWord(c, shown)}</p>
      {c.waitingFor && <p style={{ margin: '2px 0 0', fontSize: 13, fontWeight: 600, color: STAFF.amberText }}>{waitingForText(c.frequency, c.waitingFor)}</p>}
      {c.status === 'NOT_APPROVED' && c.reason && <StaffNote>{whyText(c.reason)}</StaffNote>}
    </StaffRow>
  );
}
