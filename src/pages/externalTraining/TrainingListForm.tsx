import { useId, useState, type CSSProperties } from 'react';
import { faArrowDown, faArrowUp, faCircleInfo, faTrash } from '@fortawesome/free-solid-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import MultiSearchSelect from '../../components/common/MultiSearchSelect.js';
import type { SearchOption } from '../../components/common/SearchSelect.js';
import { SR_ONLY } from '../../utils/srOnly.js';
import {
  invalidateTrainingCourses, saveTrainingCourses, type CoursePositions, type Frequency, type TrainingList,
} from '../../api/externalTraining.js';
import { amountProblem, amountUnfinished, senOf } from '../medicalClaims/claimWords.js';
import { MoneyBox, fieldStyle } from '../medicalClaims/claimUi.js';
import { coursesProblem, moved, senInput, type CourseDraft } from '../payIncentives/incentiveWords.js';
import { AddButton, FormCard, HR, IconButton, SaveRow, labelStyle, useSaver } from '../payIncentives/payIncentivesUi.js';
import { ALL_POSITIONS, COUNTS_TOWARD, FREQUENCY_CHOICES, countedOptionalText, frequencyChangeText } from './trainingWords.js';

// Settings → Training & qualification → External training (external-training.md BR-TRN-1 to 10; the designer's spec
// §1): the one course list — each course's name, positions, how often and kind, and, with pay access, whether it counts
// toward the training allowance, the allowance a semester and the minimum of optional courses. Saved whole. Someone with
// pay but not "Manage the training list" sees the courses read-only and changes only the allowance parts; someone without
// pay never sees them (the server sends none).

interface TrainingDraft extends CourseDraft { frequency: Frequency; positionIds: CoursePositions; countsToAllowance: boolean }

let nextKey = 0;
const newKey = () => `course-${++nextKey}`;

const READ_ONLY_NOTE = 'Only someone who manages the training list can change the courses.';

export default function TrainingListForm({ saved, isMobile, wide }: {
  saved: TrainingList; isMobile: boolean;
  /** Room for one line per course with column heads (a desktop from 1200 px); else a block per course. */
  wide: boolean;
}) {
  const ids = useId();
  const { manageList, seePay } = saved.access;
  const positions: SearchOption[] = saved.positions.map(p => ({ value: p.id, label: p.name }));
  const [amount, setAmount] = useState(senInput(saved.allowanceSen ?? 0));
  const [min, setMin] = useState(String(saved.minOptional ?? 0));
  const [courses, setCourses] = useState<TrainingDraft[]>(() => saved.courses.map(c => ({
    key: c.id, id: c.id, name: c.name, mandatory: c.mandatory, frequency: c.frequency, positionIds: c.positionIds,
    countsToAllowance: c.countsToAllowance ?? false,
  })));
  const saver = useSaver('Couldn’t save the training. Check it before trying again.', invalidateTrainingCourses);

  const edit = (next: TrainingDraft[]) => { setCourses(next); saver.clearFailure(); };
  const set = (key: string, patch: Partial<TrainingDraft>) => edit(courses.map(c => (c.key === key ? { ...c, ...patch } : c)));

  const counted = courses.filter(c => !c.mandatory && c.countsToAllowance).length;
  // No optional course counts: none can be needed, and the box shows 0 (off).
  const minUsed = counted === 0 ? '0' : min;
  const amountWrong = seePay ? amountProblem(amount, 0, 'Enter the allowance.') : null;
  const problem = amountWrong ?? coursesProblem(courses, seePay ? minUsed : null);
  const blank = (c: TrainingDraft) => !c.name.trim() || (Array.isArray(c.positionIds) && c.positionIds.length === 0);
  const missing = !!problem && (courses.some(blank)
    || (seePay && (amount.trim() === '' || amountUnfinished(amount) || minUsed.trim() === '')));
  const notice = manageList ? frequencyChangeText(saved.courses, courses) : null;

  const save = () => {
    const sen = senOf(amount);
    if (problem || (seePay && sen === null)) return;
    void saver.run(() => saveTrainingCourses({
      courses: courses.map(c => ({
        ...(c.id ? { id: c.id } : {}), name: c.name.trim(), mandatory: c.mandatory, frequency: c.frequency, positionIds: c.positionIds,
        ...(seePay ? { countsToAllowance: c.countsToAllowance } : {}),
      })),
      ...(seePay ? { allowanceSen: sen!, minOptional: Number(minUsed.trim()) } : {}),
    }));
  };
  const add = () => edit([...courses, {
    key: newKey(), name: '', mandatory: true, frequency: 'SEMESTER', positionIds: 'ALL', countsToAllowance: seePay,
  }]);

  const columns = ['minmax(180px, 1fr)', '200px', '150px', '130px', ...(seePay ? ['72px'] : []), ...(manageList ? ['104px'] : [])].join(' ');
  const rowProps = { courses, positions, isMobile, manageList, seePay, set, edit, ids };

  return (
    <FormCard title="External training" isMobile={isMobile} onSubmit={save} maxWidth={960} note={manageList ? undefined : READ_ONLY_NOTE}>
      {courses.length === 0 ? (
        <p style={{ margin: 0, fontSize: 13, color: HR.muted }}>No courses yet.</p>
      ) : wide ? (
        <div style={{ display: 'grid', gap: 8 }}>
          <div aria-hidden style={{ display: 'grid', gridTemplateColumns: columns, gap: 8, fontSize: 12, fontWeight: 600, color: HR.muted }}>
            <span>Course</span><span>For</span><span>How often</span><span>Kind</span>
            {seePay && <span title={COUNTS_TOWARD} style={{ textAlign: 'center' }}>Allowance</span>}
          </div>
          {courses.map((c, i) => <CourseLine key={c.key} course={c} index={i} columns={columns} {...rowProps} />)}
        </div>
      ) : (
        <div style={{ display: 'grid', gap: 12 }}>
          {courses.map((c, i) => <CourseBlock key={c.key} course={c} index={i} {...rowProps} />)}
        </div>
      )}
      {manageList && <AddButton text="Add course" isMobile={isMobile} onClick={add} />}

      {seePay && (
        <div style={{ display: 'grid', gap: 12, paddingTop: 16, borderTop: `1px solid ${HR.border}` }}>
          <h3 style={{ margin: 0, fontSize: 13, fontWeight: 600, color: HR.strong }}>Training allowance</h3>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', columnGap: 48, rowGap: 12 }}>
            <div style={isMobile ? { width: '100%' } : undefined}>
              <label htmlFor={`${ids}-amount`} style={{ ...labelStyle, fontWeight: 500, color: HR.muted }}>A semester</label>
              <MoneyBox id={`${ids}-amount`} value={amount} onChange={v => { setAmount(v); saver.clearFailure(); }} isMobile={isMobile}
                width={isMobile ? undefined : 160} invalid={!!amountWrong && !amountUnfinished(amount) && amount.trim() !== ''} />
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', fontSize: 13, color: HR.strong }}>
              <label htmlFor={`${ids}-min`} style={{ fontWeight: 600 }}>At least</label>
              <input id={`${ids}-min`} inputMode="numeric" autoComplete="off" value={minUsed} readOnly={counted === 0}
                aria-disabled={counted === 0 || undefined} onChange={e => { if (counted === 0) return; setMin(e.target.value); saver.clearFailure(); }}
                style={{
                  ...fieldStyle(isMobile), width: 72, textAlign: 'center', fontVariantNumeric: 'tabular-nums',
                  ...(counted === 0 ? { background: '#f1f5f9', color: HR.muted, cursor: 'default' } : {}),
                }} />
              <span>{countedOptionalText(counted)}</span>
            </div>
          </div>
        </div>
      )}

      {notice && (
        <p style={{ display: 'flex', alignItems: 'flex-start', gap: 6, margin: 0, fontSize: 13, color: HR.text }}>
          <FontAwesomeIcon icon={faCircleInfo} style={{ fontSize: 12, marginTop: 3, color: HR.muted }} />{notice}
        </p>
      )}
      <SaveRow problem={problem} missing={missing} failure={saver.failure} busy={saver.busy} isMobile={isMobile} />
    </FormCard>
  );
}

interface RowProps {
  course: TrainingDraft; index: number; courses: TrainingDraft[]; positions: SearchOption[]; isMobile: boolean;
  manageList: boolean; seePay: boolean; ids: string;
  set: (key: string, patch: Partial<TrainingDraft>) => void; edit: (next: TrainingDraft[]) => void;
}

/** A course's controls, laid out by the line (wide) or the block (phone, narrow) around them. */
function courseControls({ course: c, index: i, courses, positions, isMobile, manageList, ids, set, edit }: RowProps) {
  const off = !manageList;
  const select = (disabled: boolean): CSSProperties => ({
    // Less padding than a text box: "Once a semester" and the native arrow fit half a phone's width.
    ...fieldStyle(isMobile), width: '100%', minWidth: 0, padding: '0 4px 0 10px', cursor: disabled ? 'default' : 'pointer',
    ...(disabled ? { background: '#f8fafc', color: HR.muted } : {}),
  });
  const positionsId = `${ids}-${c.key}-for`;
  const noPositions = Array.isArray(c.positionIds) && c.positionIds.length === 0;
  const label = c.name.trim() || `course ${i + 1}`;
  return {
    name: (
      <input aria-label={`Course ${i + 1} name`} value={c.name} placeholder="Course name" autoComplete="off" readOnly={off}
        onChange={e => set(c.key, { name: e.target.value })}
        style={{ ...fieldStyle(isMobile), width: '100%', minWidth: 0, ...(off ? { background: '#f8fafc', color: HR.muted, cursor: 'default' } : {}) }} />
    ),
    positions: (
      <div style={{ minWidth: 0 }}>
        <label htmlFor={positionsId} style={SR_ONLY}>{`Positions for ${label}`}</label>
        <MultiSearchSelect id={positionsId} options={positions} placeholder="Choose positions" compact={!isMobile} disabled={off}
          values={Array.isArray(c.positionIds) ? c.positionIds : []} onChange={v => set(c.key, { positionIds: v })}
          allLabel={ALL_POSITIONS} allPicked={c.positionIds === 'ALL'} onAllChange={on => set(c.key, { positionIds: on ? 'ALL' : [] })}
          invalid={noPositions} noMatches="No position matches." />
      </div>
    ),
    frequency: (
      <select aria-label={`How often for ${label}`} value={c.frequency} disabled={off} style={select(off)}
        onChange={e => set(c.key, { frequency: e.target.value as Frequency })}>
        {FREQUENCY_CHOICES.map(f => <option key={f.value} value={f.value}>{f.text}</option>)}
      </select>
    ),
    kind: (
      <select aria-label={`Kind of ${label}`} value={c.mandatory ? 'mandatory' : 'optional'} disabled={off} style={select(off)}
        onChange={e => set(c.key, { mandatory: e.target.value === 'mandatory' })}>
        <option value="mandatory">Mandatory</option>
        <option value="optional">Optional</option>
      </select>
    ),
    tickLabel: `${COUNTS_TOWARD}: ${label}`,
    buttons: manageList && (
      <div style={{ display: 'flex', gap: 4 }}>
        <IconButton icon={faArrowUp} label="Move up" disabled={i === 0} isMobile={isMobile} onClick={() => edit(moved(courses, i, -1))} />
        <IconButton icon={faArrowDown} label="Move down" disabled={i === courses.length - 1} isMobile={isMobile} onClick={() => edit(moved(courses, i, 1))} />
        <IconButton icon={faTrash} label="Remove course" danger isMobile={isMobile} onClick={() => edit(courses.filter(x => x.key !== c.key))} />
      </div>
    ),
  };
}

const TICK: CSSProperties = { width: 18, height: 18, margin: 0, accentColor: HR.accent, cursor: 'pointer' };

function CourseLine(props: RowProps & { columns: string }) {
  const controls = courseControls(props);
  const c = props.course;
  return (
    <div style={{ display: 'grid', gridTemplateColumns: props.columns, gap: 8, alignItems: 'center' }}>
      {controls.name}{controls.positions}{controls.frequency}{controls.kind}
      {props.seePay && (
        <span style={{ display: 'flex', justifyContent: 'center' }}>
          <input type="checkbox" aria-label={controls.tickLabel} title={controls.tickLabel} checked={c.countsToAllowance}
            onChange={e => props.set(c.key, { countsToAllowance: e.target.checked })} style={TICK} />
        </span>
      )}
      {controls.buttons}
    </div>
  );
}

/** A phone (or narrow window): name, For, then How often and Kind side by side, the tick as a full row, the buttons. */
function CourseBlock(props: RowProps) {
  const controls = courseControls(props);
  const { course: c, isMobile, index, courses } = props;
  return (
    <div style={{ display: 'grid', gap: 8, paddingBottom: 12, borderBottom: index < courses.length - 1 ? `1px solid ${HR.border}` : 'none' }}>
      {controls.name}
      {controls.positions}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>{controls.frequency}{controls.kind}</div>
      {props.seePay && (
        <label style={{ display: 'flex', alignItems: 'center', gap: 10, minHeight: isMobile ? 44 : 32, fontSize: isMobile ? 15 : 13, color: HR.strong, cursor: 'pointer' }}>
          <input type="checkbox" checked={c.countsToAllowance} onChange={e => props.set(c.key, { countsToAllowance: e.target.checked })}
            style={{ ...TICK, width: 20, height: 20 }} />
          {COUNTS_TOWARD}
        </label>
      )}
      {controls.buttons}
    </div>
  );
}
