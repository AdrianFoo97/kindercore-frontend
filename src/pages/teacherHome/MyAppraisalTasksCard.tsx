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

// Teacher app → "Appraisals": anything waiting for this person — appraisals
// they score or sign off (supervisors, principals) and their own to read and
// confirm. Hidden when there's nothing (and for anyone the list isn't for).
// The list is the SIGNED-IN person's, so it shows only on their own Home — never when someone else (an admin through
// View Staff App, a manager) is looking at this person's Home (user, 2026-12-28).

const C = { card: '#ffffff', border: '#ddd6fe', text: '#334155', muted: '#64748b', accent: '#7c3aed', accentSoft: '#f5f3ff', divider: '#eef0f3' };

/** `sectionLabelStyle`: a page with its own heading look (My Appraisal); left out, Home's `SectionHeader`. */
export function MyAppraisalTasksCard({ teacherId, sectionLabelStyle }: { teacherId: string; sectionLabelStyle?: React.CSSProperties }) {
  // Their own Home, or the person's in a View Staff App window (the server answers as them; ADR 0067).
  const own = useSignedInUser()?.teacherId === teacherId || viewedStaffId() === teacherId;
  const { data: tasks = [] } = useQuery({ queryKey: TASKS_KEY, queryFn: fetchMyAppraisalTasks, retry: false, enabled: own, ...CALM });
  if (!own || tasks.length === 0) return null;
  return (
    <>
      {sectionLabelStyle ? <h2 style={sectionLabelStyle}>Appraisals</h2> : <SectionHeader title="Appraisals" />}
      {/* On the wash with its hairline only — no shadow (§3). Each row is one link: pressed it dims (`kc-press-row`), its ring inside the card. */}
      <div style={{ background: C.card, border: `1px solid ${C.border}`, borderRadius: 16, overflow: 'hidden', marginBottom: 24 }}>
        {tasks.map((t, i) => (
          <Link key={t.id} to={`/appraisals/${t.id}?app=teacher`} className="kc-press-row kc-focus-in" style={{
            display: 'flex', alignItems: 'center', gap: 12, padding: '12px 16px', minHeight: 44, textDecoration: 'none', color: 'inherit',
            background: C.card, borderTop: i ? `1px solid ${C.divider}` : 'none',
          }}>
            <span aria-hidden style={{ width: 36, height: 36, borderRadius: 12, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', background: C.accentSoft, color: C.accent, fontSize: 15 }}>
              <FontAwesomeIcon icon={faClipboardCheck} />
            </span>
            <span style={{ flex: 1, minWidth: 0 }}>
              <span style={{ display: 'block', fontSize: 14, fontWeight: 800, color: C.text }}>{TODO_HEADING[t.todo]}</span>
              <span style={{ display: 'block', fontSize: 13, fontWeight: 600, color: C.muted, marginTop: 2 }}>{taskLine(t, t.teacherId === teacherId)}</span>
            </span>
            <FontAwesomeIcon icon={faChevronRight} style={{ fontSize: 13, color: C.muted }} />
          </Link>
        ))}
      </div>
    </>
  );
}
