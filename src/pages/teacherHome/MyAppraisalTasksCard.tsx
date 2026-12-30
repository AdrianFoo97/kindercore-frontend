import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faChevronRight, faClipboardCheck } from '@fortawesome/free-solid-svg-icons';
import { TASKS_KEY, fetchMyAppraisalTasks } from '../../api/appraisal-runs.js';
import { TODO_HEADING, taskLine } from '../appraisals/appraisalTasks.js';
import { CALM } from '../../api/refresh.js';
import { useSignedInUser } from '../../utils/signedInUser.js';
import { viewedStaffId } from '../../utils/staffAppWindow.js';
import { SectionHeader } from './SectionHeader.js';
import { STAFF, STAFF_CARD, STAFF_RADIUS } from '../../components/common/staffTheme.js';

// Teacher app → "Appraisals": anything waiting for this person — appraisals
// they score or sign off (supervisors, principals) and their own to read and
// confirm. Hidden when there's nothing (and for anyone the list isn't for).
// The list is the SIGNED-IN person's, so it shows only on their own Home — never when someone else (an admin through
// View Staff App, a manager) is looking at this person's Home (user, 2026-12-28).

const C = { card: STAFF.card, text: STAFF.plum, muted: STAFF.dusk, accent: STAFF.violet, accentSoft: STAFF.lilac, divider: STAFF.hairline };

/** Where a row's hairline starts: past the 40 tile and its gap (16 + 40 + 12). */
const RULE_INSET = 68;

/** `sectionLabelStyle`: a page with its own heading look (My appraisal); left out, Home's `SectionHeader`. */
export function MyAppraisalTasksCard({ teacherId, sectionLabelStyle }: { teacherId: string; sectionLabelStyle?: React.CSSProperties }) {
  // Their own Home, or the person's in a View Staff App window (the server answers as them; ADR 0067).
  const own = useSignedInUser()?.teacherId === teacherId || viewedStaffId() === teacherId;
  const { data: tasks = [] } = useQuery({ queryKey: TASKS_KEY, queryFn: fetchMyAppraisalTasks, retry: false, enabled: own, ...CALM });
  if (!own || tasks.length === 0) return null;
  return (
    <>
      {sectionLabelStyle ? <h2 style={sectionLabelStyle}>Appraisals</h2> : <SectionHeader title="Appraisals" />}
      {/* White on the wash, no border, no shadow (the staff look). Each row is one link: pressed it dims (`kc-press-row`), its ring inside the card. */}
      <div style={{ ...STAFF_CARD, marginBottom: 24 }}>
        {tasks.map((t, i) => (
          <Link key={t.id} to={`/appraisals/${t.id}?app=teacher`} className="kc-press-row kc-focus-in" style={{
            position: 'relative', display: 'flex', alignItems: 'center', gap: 12, padding: '12px 16px', minHeight: 64, boxSizing: 'border-box',
            textDecoration: 'none', color: 'inherit', background: C.card,
          }}>
            {i > 0 && <span aria-hidden style={{ position: 'absolute', top: 0, left: RULE_INSET, right: 0, height: 1, background: C.divider }} />}
            <span aria-hidden style={{ width: 40, height: 40, borderRadius: STAFF_RADIUS.pill, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', background: C.accentSoft, color: C.accent, fontSize: 16 }}>
              <FontAwesomeIcon icon={faClipboardCheck} />
            </span>
            <span style={{ flex: 1, minWidth: 0 }}>
              <span style={{ display: 'block', fontSize: 15, fontWeight: 800, color: C.text }}>{TODO_HEADING[t.todo]}</span>
              <span style={{ display: 'block', fontSize: 13, fontWeight: 600, color: C.muted, marginTop: 2 }}>{taskLine(t, t.teacherId === teacherId)}</span>
            </span>
            <FontAwesomeIcon icon={faChevronRight} aria-hidden style={{ fontSize: 12, color: STAFF.chevron }} />
          </Link>
        ))}
      </div>
    </>
  );
}
