import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCircleExclamation, faCircleInfo, faUsers } from '@fortawesome/free-solid-svg-icons';
import MultiSearchSelect from '../../components/common/MultiSearchSelect.js';
import SegmentedControl, { type SegmentedTone } from '../../components/common/SegmentedControl.js';

// "Who it's for" — Everyone, or branches and / or departments, with the live staff count. The notice form and the event
// form share it (design spec C). Notices can't be posted to nobody (red, blocks); an event may match nobody yet
// (`emptyAllowed`: a grey note, doesn't block — BR-EV-8). The parent runs the count query.

export interface Audience { everyone: boolean; branchIds: string[]; departmentIds: string[] }

export const someStaffEmpty = (a: Audience) => !a.everyone && !a.branchIds.length && !a.departmentIds.length;

export default function AudienceField({ idPrefix, accent, labelStyle, audience, onChange, branches, departments, count, emptyAllowed = false, heading = true, tone = 'default' }: {
  idPrefix: string; accent: string; labelStyle: React.CSSProperties; audience: Audience; onChange: (patch: Partial<Audience>) => void;
  branches: { id: string; name: string }[]; departments: { departmentId: string; name: string }[];
  /** The live count: the number, and whether it's an older one shown while it recounts. */
  count: { value: number | null; stale: boolean; fetching: boolean };
  emptyAllowed?: boolean;
  /** Show the "Who it’s for" label (off inside a tab of that name). */
  heading?: boolean;
  /** The Everyone / Some staff control's look: 'staff' in the staff app. */
  tone?: SegmentedTone;
}) {
  const empty = someStaffEmpty(audience);
  return (
    <div>
      {/* Off inside a tab already named "Who it's for" — the control keeps the name for screen readers. */}
      {heading && <span style={labelStyle}>Who it’s for</span>}
      <SegmentedControl ariaLabel="Who it’s for" accent={accent} tone={tone} value={audience.everyone ? 'all' : 'some'}
        segments={[{ key: 'all', label: 'Everyone' }, { key: 'some', label: 'Some staff' }]}
        onChange={k => onChange({ everyone: k === 'all' })} />
      {!audience.everyone && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 10 }}>
          {branches.length > 1 && (
            <div>
              <label htmlFor={`${idPrefix}-branches`} style={{ ...labelStyle, fontWeight: 600 }}>Branches</label>
              {/* "Any branch" only once a department is picked — before that it would read as everyone. */}
              <MultiSearchSelect id={`${idPrefix}-branches`} accent={accent} placeholder={audience.departmentIds.length ? 'Any branch' : 'Choose branches'}
                values={audience.branchIds} options={branches.map(b => ({ value: b.id, label: b.name }))} onChange={v => onChange({ branchIds: v })} />
            </div>
          )}
          <div>
            <label htmlFor={`${idPrefix}-depts`} style={{ ...labelStyle, fontWeight: 600 }}>Departments</label>
            <MultiSearchSelect id={`${idPrefix}-depts`} accent={accent} placeholder={audience.branchIds.length ? 'Any department' : 'Choose departments'}
              values={audience.departmentIds} options={departments.map(d => ({ value: d.departmentId, label: d.name }))} onChange={v => onChange({ departmentIds: v })} />
          </div>
          {empty && <div style={{ fontSize: 12, color: '#64748b' }}>Choose at least one branch or department.</div>}
        </div>
      )}
      {!empty && count.value !== null && (count.value === 0 && !count.stale ? (
        emptyAllowed
          ? <div style={{ marginTop: 8, fontSize: 13, color: '#64748b' }}><FontAwesomeIcon icon={faCircleInfo} /> No staff match yet, so nobody would be told. You can still save.</div>
          : <div style={{ marginTop: 8, fontSize: 13, fontWeight: 600, color: '#b91c1c' }}><FontAwesomeIcon icon={faCircleExclamation} /> No staff match. Choose another branch or department.</div>
      ) : (
        <div style={{ marginTop: 8, fontSize: 13, fontWeight: 600, color: '#475569', fontVariantNumeric: 'tabular-nums', opacity: count.fetching ? 0.5 : 1 }}>
          <FontAwesomeIcon icon={faUsers} style={{ fontSize: 12 }} /> {count.value} staff
        </div>
      ))}
    </div>
  );
}
