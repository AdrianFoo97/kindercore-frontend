import type { ReactNode } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faArrowUpRightFromSquare, faCircleExclamation, faShuffle } from '@fortawesome/free-solid-svg-icons';
import MultiSearchSelect from '../../components/common/MultiSearchSelect.js';
import type { SearchOption } from '../../components/common/SearchSelect.js';
import type { Teacher } from '../../types/index.js';
import { TIME_CHOICES } from '../../utils/timeChoices.js';
import LeaderboardTick from './LeaderboardTickCard.js';
import { randomUnusedHexColor } from './staffColours.js';
import type { StaffDraft } from './staffRecordForm.js';
import { CheckRow, DayToggles, DefaultUnlessTicked, EC, Field, Group, Pair, editStyles } from './StaffEditParts.js';

// The staff record's Edit groups (StaffEditForm lays them out): Personal, Employment, Schedule and Pay. Each shows the
// form as it stands and reports a change through `change`; the rules (what's wrong, what Save sends) are the form's.

export type ChangeDraft = <K extends keyof StaffDraft>(key: K, value: StaffDraft[K]) => void;

interface GroupProps { form: StaffDraft; change: ChangeDraft; isMobile: boolean }

const HEX_COLOUR = /^#[0-9a-f]{6}$/i;

function minutesToTime(m: number): string {
  const h = Math.floor(m / 60), mm = m % 60, p = h >= 12 ? 'PM' : 'AM';
  return `${h === 0 ? 12 : h > 12 ? h - 12 : h}:${String(mm).padStart(2, '0')} ${p}`;
}

export function PersonalGroup({ form, change, isMobile, otherColours, autoFocusName }: GroupProps & {
  /** Everyone else's colours — "Random colour" picks one none of them has. */
  otherColours: (string | null | undefined)[];
  autoFocusName: boolean;
}) {
  const st = editStyles(isMobile);
  const randomise = () => change('color', randomUnusedHexColor(otherColours));
  return (
    <Group id="et-g-personal" title="Personal">
      <Field id="et-name" label="Name" isMobile={isMobile}>
        <input id="et-name" style={st.input} value={form.name} onChange={e => change('name', e.target.value)} autoFocus={autoFocusName} />
      </Field>
      <Pair>
        <Field id="et-phone" label="Phone number" isMobile={isMobile}>
          <input id="et-phone" style={st.input} type="tel" value={form.phone} onChange={e => change('phone', e.target.value)} placeholder="012-345 6789" />
        </Field>
        <Field id="et-dob" label="Date of birth" isMobile={isMobile}>
          <input id="et-dob" style={st.input} type="date" value={form.dob} onChange={e => change('dob', e.target.value)} max={new Date().toISOString().slice(0, 10)} />
        </Field>
      </Pair>
      <Field id="et-colour" label="Colour" isMobile={isMobile}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span aria-hidden style={{ width: st.box, height: st.box, borderRadius: 8, flexShrink: 0, boxSizing: 'border-box', border: `1px solid ${EC.border}`, background: HEX_COLOUR.test(form.color) ? form.color : EC.border }} />
          <input id="et-colour" maxLength={7} value={form.color} placeholder="#5a67d8"
            onChange={e => { const v = e.target.value.toLowerCase(); change('color', v && !v.startsWith('#') ? `#${v}` : v); }}
            style={{ ...st.input, width: 120, fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace' }} />
          {isMobile ? (
            <button type="button" onClick={randomise} aria-label="Random colour"
              style={{ width: st.box, height: st.box, flexShrink: 0, borderRadius: 8, border: `1px solid ${EC.border}`, background: '#fff', color: EC.label, cursor: 'pointer' }}>
              <FontAwesomeIcon icon={faShuffle} />
            </button>
          ) : (
            <button type="button" onClick={randomise}
              style={{ height: st.box, padding: '0 16px', fontSize: 13, fontWeight: 600, borderRadius: 8, border: `1px solid ${EC.border}`, background: '#fff', color: EC.text, fontFamily: 'inherit', cursor: 'pointer' }}>
              Random colour
            </button>
          )}
        </div>
      </Field>
    </Group>
  );
}

export function EmploymentGroup({ form, change, isMobile, today, confirmProblem, leaverReports, tickRefusal }: GroupProps & {
  today: string;
  confirmProblem: string | null;
  /** Names of the people who report to them — said before a last working day is saved (BR-STAFF-16). */
  leaverReports: string[];
  tickRefusal: Teacher['onLeaderboardRefusal'];
}) {
  const st = editStyles(isMobile);
  const who = form.name.trim();
  return (
    <Group id="et-g-employment" title="Employment">
      <Pair>
        <Field id="et-type" label="Type" isMobile={isMobile}>
          <select id="et-type" style={st.input} value={form.employmentType} onChange={e => change('employmentType', e.target.value)}>
            <option value="full-time">Full time</option>
            <option value="part-time">Part time</option>
          </select>
        </Field>
        <Field id="et-joined" label="Join date" isMobile={isMobile}>
          <input id="et-joined" style={st.input} type="date" value={form.joinedAt} onChange={e => change('joinedAt', e.target.value)} />
        </Field>
      </Pair>
      <div>
        <Pair>
          <Field id="et-confirmed" label="Confirmation date" isMobile={isMobile}>
            <input id="et-confirmed" style={{ ...st.input, borderColor: confirmProblem ? EC.red : EC.border }} type="date" max={today} value={form.confirmedAt}
              aria-invalid={!!confirmProblem} aria-describedby={confirmProblem ? 'et-confirmed-problem' : undefined} onChange={e => change('confirmedAt', e.target.value)} />
          </Field>
          <Field id="et-last-day" label="Last working day" isMobile={isMobile}>
            <input id="et-last-day" style={st.input} type="date" value={form.resignedAt} onChange={e => change('resignedAt', e.target.value)} />
          </Field>
        </Pair>
        {/* Optional; never before the join date, after the last working day or in the future (BR-STAFF-21, 22). */}
        {confirmProblem && <p id="et-confirmed-problem" role="alert" style={st.problem}>{confirmProblem}</p>}
        {form.resignedAt && <p style={st.note}>They can sign in until the end of their last working day, then not at all.</p>}
        {leaverReports.length > 0 && (
          <div role="status" style={{ marginTop: 8, padding: '8px 12px', borderRadius: 8, background: EC.amberBg, border: `1px solid ${EC.amberLine}`, fontSize: 12, color: '#78350f', lineHeight: 1.5 }}>
            <FontAwesomeIcon icon={faCircleExclamation} style={{ color: '#b45309', marginRight: 6 }} />
            <strong>{leaverReports.length} staff report to {who || 'them'}:</strong> {leaverReports.length <= 3 ? leaverReports.join(', ') : `${leaverReports.slice(0, 3).join(', ')} and ${leaverReports.length - 3} more`}.
            {' '}Once {who || 'they'} {who ? 'has' : 'have'} left they’ll show Needs changing — choose their new manager on their records.
          </div>
        )}
      </div>
      <div aria-hidden style={{ height: 1, background: EC.border }} />
      <LeaderboardTick on={form.onLeaderboard} onChange={v => change('onLeaderboard', v)} refusal={tickRefusal} isMobile={isMobile} />
    </Group>
  );
}

export function ScheduleGroup({ form, change, isMobile, showHoursMissing, schoolLunch, lunchIssue, termsLocked, branchOptions, canPlan, shadowingSlot }: GroupProps & {
  /** Say "Working hours are required" — only once the person has changed something. */
  showHoursMissing: boolean;
  schoolLunch: number;
  lunchIssue: string | null;
  /** May not change working days, hours and the lunch break. */
  termsLocked: boolean;
  branchOptions: SearchOption[];
  /** Plans the timetable — pointed to the Planner for subjects, classes and the lunch split. */
  canPlan: boolean;
  /** Shadowing (ADR 0079), after Branches — only for whoever may set it; others see no trace. */
  shadowingSlot?: ReactNode;
}) {
  const st = editStyles(isMobile);
  const start = form.workStartMinute;
  return (
    <Group id="et-g-schedule" title="Schedule">
      {showHoursMissing && (
        <p role="status" style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 600, color: '#b45309' }}>
          <FontAwesomeIcon icon={faCircleExclamation} /> Working hours are required — choose a Start and End time.
        </p>
      )}
      <Pair>
        <Field id="et-start" label="Start" isMobile={isMobile}>
          <select id="et-start" style={st.input} value={start}
            onChange={e => {
              const v = e.target.value ? Number(e.target.value) : '';
              change('workStartMinute', v);
              // An End no longer after the new Start isn't a shift: cleared, not left as a pair that can't be saved.
              if (v !== '' && form.workEndMinute !== '' && form.workEndMinute <= v) change('workEndMinute', '');
            }}>
            <option value="">--</option>
            {TIME_CHOICES.map(m => <option key={m} value={m}>{minutesToTime(m)}</option>)}
          </select>
        </Field>
        <Field id="et-end" label="End" isMobile={isMobile}>
          <select id="et-end" style={st.input} value={form.workEndMinute} onChange={e => change('workEndMinute', e.target.value ? Number(e.target.value) : '')}>
            <option value="">--</option>
            {/* Only times after Start: an End before it isn't a same-day shift. */}
            {TIME_CHOICES.filter(m => start === '' || m > start).map(m => <option key={m} value={m}>{minutesToTime(m)}</option>)}
          </select>
        </Field>
      </Pair>
      <DayToggles days={form.workDays} onChange={v => change('workDays', v)} isMobile={isMobile} />
      {/* Their lunch length (FB-126): the school's default until a different one is ticked. The split is the Planner's. */}
      <DefaultUnlessTicked id="et-lunch" label="Lunch break" isMobile={isMobile} locked={termsLocked}
        own={form.ownLunch} text={form.lunchText} defaultText={String(schoolLunch)}
        onOwn={v => { change('ownLunch', v); if (v && form.lunchText === '') change('lunchText', String(schoolLunch)); }}
        onText={v => change('lunchText', v)}
        ownWords="minutes" defaultWords="minutes (the school’s default)" tickLabel="Use a different lunch break for this person" problem={lunchIssue} />
      <Field id="et-branches" label="Branches" isMobile={isMobile}>
        <MultiSearchSelect id="et-branches" options={branchOptions} values={form.branchIds ?? []} onChange={v => change('branchIds', v)}
          placeholder="Choose branches" compact={!isMobile} disabled={termsLocked} />
      </Field>
      {shadowingSlot}
      {canPlan && (
        <p style={{ margin: 0, fontSize: 12, color: EC.muted, lineHeight: 1.5 }}>
          Subjects, classes and how lunch is split are set in the Planner.{' '}
          <a href="/tools/operations-planner" target="_blank" rel="noopener noreferrer" style={{ color: EC.accent, fontWeight: 600, textDecoration: 'none' }}>
            Open the Planner <FontAwesomeIcon icon={faArrowUpRightFromSquare} style={{ fontSize: 10 }} />
          </a>
        </p>
      )}
    </Group>
  );
}

const CONTRIBUTIONS = [['hasEpf', 'EPF'], ['hasSocso', 'SOCSO'], ['hasEis', 'EIS']] as const;

export function PayGroup({ form, change, isMobile, formula, weightIssue, limitSlot }: GroupProps & {
  /** The weight the formula gives (0 = no position yet). */
  formula: number;
  weightIssue: string | null;
  /** The medical claim limit — last; not on Add staff. */
  limitSlot?: ReactNode;
}) {
  const st = editStyles(isMobile);
  const money = (key: 'fixedSalaryAmount' | 'hourlyRate', label: string) => (
    <Field id={`et-${key}`} label={label} isMobile={isMobile}>
      <input id={`et-${key}`} style={st.input} type="text" inputMode="decimal" value={form[key]}
        onChange={e => change(key, Number(e.target.value.replace(/[^\d.]/g, '')))} />
    </Field>
  );
  return (
    <Group id="et-g-pay" title="Pay">
      <Pair>
        <Field id="et-salary-type" label="Salary type" isMobile={isMobile}>
          <select id="et-salary-type" style={st.input} value={form.salaryType} onChange={e => change('salaryType', e.target.value as StaffDraft['salaryType'])}>
            <option value="formula">Formula</option>
            <option value="fixed">Fixed</option>
            <option value="hourly">Hourly rate</option>
          </select>
        </Field>
        {form.salaryType === 'fixed' && money('fixedSalaryAmount', 'Fixed amount (RM)')}
        {form.salaryType === 'hourly' && money('hourlyRate', 'Hourly rate (RM)')}
      </Pair>
      <div>
        <span style={st.label}>Employer contributions</span>
        <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
          {CONTRIBUTIONS.map(([key, label]) => (
            <CheckRow key={key} checked={form[key]} onChange={v => change(key, v)} label={label} isMobile={isMobile} />
          ))}
        </div>
      </div>
      <CheckRow checked={form.excludeFromProfitShare} onChange={v => change('excludeFromProfitShare', v)} label="Leave out of profit share" isMobile={isMobile} />
      {!form.excludeFromProfitShare && (
        <DefaultUnlessTicked id="et-weight" label="Profit-share weight" isMobile={isMobile} inputMode="decimal"
          own={form.ownWeight} text={form.weightText} defaultText={formula.toFixed(2)}
          onOwn={v => { change('ownWeight', v); if (v && form.weightText === '') change('weightText', formula.toFixed(2)); }}
          onText={v => change('weightText', v)}
          ownWords="" defaultWords={formula === 0 ? 'no position yet' : 'from position and level'} tickLabel="Use a different weight" problem={weightIssue} />
      )}
      <CheckRow checked={form.excludeFromStaffCost} onChange={v => change('excludeFromStaffCost', v)} label="Leave out of staff cost" isMobile={isMobile} />
      {limitSlot}
    </Group>
  );
}
