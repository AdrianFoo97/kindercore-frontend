import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCheck } from '@fortawesome/free-solid-svg-icons';
import FormModal from '../../components/common/FormModal.js';
import type { PersonIncentives } from '../../api/payIncentives.js';
import { semesterText } from './incentiveWords.js';

// Grow my pay → Complete all required training → "See all": every course this semester, Mandatory then Optional, each
// Done or Not done. Removed courses are left out (as trainingProgress). Read only: just Close.

const VIOLET = '#7c3aed';

export default function CoursesSheet({ data: d, onClose }: { data: PersonIncentives; onClose: () => void }) {
  const done = new Set(d.completedCourseIds);
  const listed = d.courses.filter(c => !c.removed);
  const mandatory = listed.filter(c => c.mandatory);
  const optional = listed.filter(c => !c.mandatory);
  return (
    <FormModal title={`Courses for ${semesterText(d.semester)}`} onClose={onClose} width={440} accent={VIOLET}>
      {mandatory.length > 0 && <Group title="Mandatory" courses={mandatory} done={done} />}
      {optional.length > 0 && (
        <div style={{ marginTop: mandatory.length > 0 ? 24 : 0 }}>
          <Group title={d.minOptional > 0 ? `Optional · at least ${d.minOptional}` : 'Optional'} courses={optional} done={done} />
        </div>
      )}
    </FormModal>
  );
}

function Group({ title, courses, done }: { title: string; courses: { id: string; name: string }[]; done: Set<string> }) {
  const count = courses.filter(c => done.has(c.id)).length;
  return (
    <section>
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 12, marginBottom: 4 }}>
        <h3 style={{ margin: 0, fontSize: 14, fontWeight: 700, color: '#334155' }}>{title}</h3>
        <span style={{ fontSize: 13, color: '#64748b', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>{count} of {courses.length} done</span>
      </div>
      <ul style={{ margin: 0, padding: 0, listStyle: 'none' }}>
        {courses.map((c, i) => {
          const isDone = done.has(c.id);
          return (
            <li key={c.id} style={{
              display: 'flex', alignItems: 'center', gap: 12, minHeight: 44, padding: '8px 0',
              borderTop: i === 0 ? undefined : '1px solid #eceef2', boxSizing: 'border-box',
            }}>
              <span aria-hidden style={{
                width: 20, height: 20, borderRadius: '50%', flexShrink: 0, display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                background: isDone ? '#ecfdf5' : '#fff', color: '#047857', fontSize: 10,
                ...(isDone ? null : { border: '1.5px solid #cbd5e1', boxSizing: 'border-box' }),
              }}>
                {isDone && <FontAwesomeIcon icon={faCheck} />}
              </span>
              <span style={{ flex: 1, minWidth: 0, fontSize: 14, fontWeight: 600, color: '#1e293b', overflowWrap: 'anywhere' }}>{c.name}</span>
              <span style={{ fontSize: 13, color: isDone ? '#047857' : '#64748b', whiteSpace: 'nowrap' }}>{isDone ? 'Done' : 'Not done'}</span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
