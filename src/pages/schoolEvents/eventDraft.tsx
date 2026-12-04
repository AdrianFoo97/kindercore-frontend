import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCircleExclamation, faShieldHalved, faTriangleExclamation } from '@fortawesome/free-solid-svg-icons';
import {
  eventCheckKey, eventConflictOf, fetchEventCheck, fetchInChargeOptions, inChargeOptionsKey, type EventConflict, type EventInput, type ManagedEvent,
} from '../../api/schoolEvents.js';
import { fetchDepartments } from '../../api/salary.js';
import { fetchSettings } from '../../api/settings.js';
import { FormSwitch } from '../../components/common/FormRow.js';
import SegmentedControl from '../../components/common/SegmentedControl.js';
import SearchSelect from '../../components/common/SearchSelect.js';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import { todayInMalaysia } from '../../utils/malaysiaDate.js';
import { branchesFrom } from '../branches/useBranch.js';
import AudienceField, { someStaffEmpty } from '../staffNotices/AudienceField.js';
import { ADMIN_THEME as T } from '../staffNotices/NoticeParts.js';
import { dateTimeLabel } from '../staffNotices/noticeDisplay.js';
import { ClashMark } from './EventParts.js';
import { EVENT_TEXT_MAX, EVENT_TITLE_MAX, eventFormProblem, hhmmOf, isWholeMonth, longDayLabel, minuteOf, type FormProblem } from './eventDisplay.js';

// One school event being filled in — the state, the rules and the fields — shared by the add / edit page and the list's
// Set date and Confirm pop-ups (design: UI-CONVENTIONS §5/§6; BR-EV-5..8, 11, 12, 34, 58), so each asks the same way
// and says the same reasons. What was typed is never changed; the first problem is why the main button is off
// (grey = missing, red = wrong). Two managers at once: a 409 keeps what was typed and offers "use their version".

/** new: name + when (+ optional times). edit: everything. setDate: the when only. confirm: everything Confirm needs. */
export type DraftMode = 'new' | 'edit' | 'setDate' | 'confirm';

const EMPTY: EventInput = {
  title: '', body: null, place: null, firstDay: '', lastDay: '', startMinute: null, endMinute: null,
  audience: { everyone: true, branchIds: [], departmentIds: [] }, inChargeTeacherId: null, month: null,
};
const inputOf = (e: ManagedEvent): EventInput => ({
  title: e.title, body: e.body || null, place: e.place, firstDay: e.firstDay ?? '', lastDay: e.lastDay ?? '', startMinute: e.startMinute,
  endMinute: e.endMinute, audience: e.audience, inChargeTeacherId: e.inCharge?.id ?? null, month: e.month,
});

type When = 'dates' | 'month';

/** An audience as the server keeps it: Everyone holds no ids; ids in a fixed order. */
const sameAudience = (a: EventInput['audience'], b: EventInput['audience']) => {
  const norm = (x: EventInput['audience']) => JSON.stringify([x.everyone, x.everyone ? [] : [...x.branchIds].sort(), x.everyone ? [] : [...x.departmentIds].sort()]);
  return norm(a) === norm(b);
};
const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
/** Years a month can be picked in: this year and the next two (a saved one outside them is offered too). */
const YEARS_AHEAD = 2;

/**
 * The whole form state an event gives — the values and the toggles that come from them (first load and "use their
 * version"). A new event from Planning starts as a month in that year.
 */
const formStateOf = (e: ManagedEvent | null, year: string | null) => ({
  f: e ? inputOf(e) : year ? { ...EMPTY, month: `${year}-??` } : EMPTY,
  when: (e ? (e.month ? 'month' : 'dates') : year ? 'month' : 'dates') as When,
  severalDays: !!e && !!e.firstDay && e.firstDay !== e.lastDay,
  timesOn: !!e && e.startMinute !== null,
});

/** `popup`: shown in tabs that may never be opened — after a 409 only what was changed is kept (see `failed`). */
export function useEventDraft(event: ManagedEvent | null, mode: DraftMode, opts: { fromYear?: string | null; popup?: boolean } = {}) {
  const today = todayInMalaysia();
  const initial = formStateOf(event, opts.fromYear ?? null);
  const [started, setStarted] = useState<ManagedEvent | null>(event);
  const [f, setF] = useState<EventInput>(() => initial.f);
  const [when, setWhen] = useState<When>(initial.when);
  const [severalDays, setSeveralDays] = useState(() => initial.severalDays);
  const [lastTouched, setLastTouched] = useState(severalDays);
  const [timesOn, setTimesOn] = useState(() => initial.timesOn);
  const [conflict, setConflict] = useState<EventConflict | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  /** The values as last loaded — what "changed by me" is measured against after a 409. */
  const [base, setBase] = useState<EventInput>(() => initial.f);
  const [baseTimesOn, setBaseTimesOn] = useState(() => initial.timesOn);
  const set = (patch: Partial<EventInput>) => setF(cur => ({ ...cur, ...patch }));
  useEffect(() => { setSaveError(null); }, [f]);
  const resetTo = (e: ManagedEvent) => {
    const s = formStateOf(e, null);
    setF(s.f); setBase(s.f); setBaseTimesOn(s.timesOn); setWhen(s.when); setSeveralDays(s.severalDays); setLastTouched(s.severalDays); setTimesOn(s.timesOn);
  };
  const touched = (k: keyof EventInput) => JSON.stringify(f[k]) !== JSON.stringify(base[k]);
  /**
   * The pop-ups send the whole record but show only part of it: after a 409 they take the other manager's version and
   * keep only what this person changed — never putting back fields they never saw (review, 2026-12-03).
   */
  const mergeTheirs = (e: ManagedEvent) => {
    const theirs = formStateOf(e, null);
    const keys = Object.keys(theirs.f) as (keyof EventInput)[];
    setF(Object.fromEntries(keys.map(k => [k, touched(k) ? f[k] : theirs.f[k]])) as unknown as EventInput);
    setBase(theirs.f); setBaseTimesOn(theirs.timesOn);
    if (!touched('month') && !touched('firstDay') && !touched('lastDay')) { setWhen(theirs.when); setSeveralDays(theirs.severalDays); setLastTouched(theirs.severalDays); }
    if (!touched('startMinute') && !touched('endMinute') && timesOn === baseTimesOn) setTimesOn(theirs.timesOn);
  };
  // One day: the last day simply follows the first until it's set by hand.
  const setFirst = (firstDay: string) => set({ firstDay, ...(!severalDays || !lastTouched ? { lastDay: firstDay } : {}) });
  const toggleSeveralDays = () => { const on = !severalDays; setSeveralDays(on); if (!on) set({ lastDay: f.firstDay }); };
  const touchLast = (lastDay: string) => { setLastTouched(true); set({ lastDay }); };

  const locked = !!started?.firstDayLocked;
  const planning = !!started && started.status === 'PLANNING';
  const confirming = mode === 'confirm';
  // A month only before it's firm (BR-EV-34): new or Planning, not when confirming. Switching keeps what was typed in the other.
  const monthAllowed = (!started || planning) && !confirming;
  const byMonth = monthAllowed && when === 'month';
  // What's sent: a month (no days, no times) or the dates (times only when switched on).
  const input: EventInput = byMonth
    ? { ...f, firstDay: '', lastDay: '', startMinute: null, endMinute: null, month: f.month ?? '' }
    : { ...f, month: null, ...(timesOn ? {} : { startMinute: null, endMinute: null }) };
  // The pop-ups always check the date against today (design): an overdue event shows "can't be before today" at once.
  const datesChanged = mode === 'setDate' || confirming || !started
    || (byMonth ? input.month !== started.month : f.firstDay !== started.firstDay || f.lastDay !== started.lastDay || !!started.month);
  // Confirm needs a place; once Confirmed, the place can change but not be cleared (BR-EV-11).
  const placeRequired = confirming || (!!started?.place && started.status === 'CONFIRMED');
  // What a save would tell staff (Confirmed only): a when / where change; staff new to the audience are told it's on.
  const confirmed = started?.status === 'CONFIRMED';
  const whenChanged = confirmed && !!started && (datesChanged || input.startMinute !== started.startMinute || input.endMinute !== started.endMinute || (input.place?.trim() || null) !== (started.place ?? null));
  const audienceChanged = confirmed && !!started && !sameAudience(f.audience, started.audience);
  // Anything different from the event as last loaded (the toggles included) — Edit's Save stays off until then.
  const asSent = (x: EventInput, month: boolean, times: boolean) => JSON.stringify(month
    ? { ...x, firstDay: '', lastDay: '', startMinute: null, endMinute: null }
    : { ...x, month: null, ...(times ? {} : { startMinute: null, endMinute: null }) });
  const dirty = asSent(input, byMonth, timesOn) !== asSent(base, monthAllowed && !!base.month, baseTimesOn);
  const problem: FormProblem | null = eventFormProblem(input, { today, started: locked, datesChanged, timesOn: !byMonth && timesOn, placeRequired, confirming });

  // The live check (400 ms after the last change): the audience's staff count and the clashes for these dates.
  const [checkKey, setCheckKey] = useState('');
  useEffect(() => {
    const t = setTimeout(() => setCheckKey(JSON.stringify([input.month, input.firstDay, input.lastDay, f.audience])), 400);
    return () => clearTimeout(t);
  }, [input.month, input.firstDay, input.lastDay, f.audience]);
  const canCheck = !!checkKey && !someStaffEmpty(f.audience);
  const check = useQuery({
    queryKey: eventCheckKey(`${checkKey}|${started?.id ?? ''}`), enabled: canCheck, placeholderData: prev => prev,
    // A month only once both selects are set (a half-chosen one is never sent); by month with none yet: the count only.
    queryFn: () => fetchEventCheck(byMonth
      ? { firstDay: '', lastDay: '', month: isWholeMonth(input.month) ? input.month : null, audience: f.audience, excludeId: started?.id }
      : { firstDay: input.firstDay, lastDay: input.lastDay || input.firstDay, audience: f.audience, excludeId: started?.id }),
  });

  /**
   * A failed save: a 409 says who changed it — the page keeps everything typed (it shows every field); a pop-up keeps only
   * what this person changed (mergeTheirs). Anything else, in words.
   */
  const failed = (e: unknown, fallback: string) => {
    const c = eventConflictOf(e);
    if (c) {
      if (mode === 'setDate' || mode === 'confirm' || opts.popup) mergeTheirs(c.event);
      setConflict(c); setStarted(c.event);
    } else setSaveError(e instanceof Error ? e.message : fallback);
  };

  return {
    mode, today, started, f, set, setFirst, when, setWhen, severalDays, toggleSeveralDays, touchLast, timesOn, setTimesOn, resetTo,
    locked, planning, confirming, monthAllowed, byMonth, input, datesChanged, placeRequired, problem, check, canCheck, whenChanged, audienceChanged, dirty,
    conflict, setConflict, saveError, failed,
  };
}
export type EventDraft = ReturnType<typeof useEventDraft>;

/** The form's shared look: labels above, full-width fields (16 px on a phone, so iOS doesn't zoom). */
export function useFieldStyles() {
  const { isMobile } = useIsMobile();
  const label: React.CSSProperties = { display: 'block', fontSize: 13, fontWeight: 700, color: '#334155', marginBottom: 6 };
  const field: React.CSSProperties = {
    width: '100%', boxSizing: 'border-box', padding: '10px 12px', borderRadius: 8, border: '1px solid #e2e8f0', background: '#fff',
    fontSize: isMobile ? 16 : 14, fontFamily: 'inherit', color: '#0f172a',
  };
  const link: React.CSSProperties = { minHeight: 36, padding: 0, border: 'none', background: 'transparent', color: T.accent, fontSize: 13, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' };
  return { isMobile, label, field, link };
}

export function Hint({ text, tone = 'missing' }: { text: string; tone?: 'missing' | 'wrong' }) {
  return (
    <div style={{ marginTop: 6, fontSize: 12, fontWeight: tone === 'wrong' ? 600 : 400, color: tone === 'wrong' ? '#b91c1c' : '#64748b' }}>
      {tone === 'wrong' && <FontAwesomeIcon icon={faCircleExclamation} />} {text}
    </div>
  );
}

/** A red problem beside its own field (grey "missing" ones are said once, by the main button). */
const FieldProblem = ({ d, field }: { d: EventDraft; field: FormProblem['field'] }) =>
  d.problem && d.problem.field === field && d.problem.tone === 'wrong' ? <Hint text={d.problem.text} tone="wrong" /> : null;

/** Someone else saved first (409): what was typed stays; save again to keep it, or take theirs. */
export function ConflictNote({ d }: { d: EventDraft }) {
  const { link, isMobile } = useFieldStyles();
  if (!d.conflict) return null;
  const c = d.conflict;
  const again = d.confirming ? 'Confirm again' : 'Save again';
  return (
    <div role="alert" style={{ padding: '12px 16px', borderRadius: 8, background: '#fffbeb', border: '1px solid #fcd34d', color: '#78350f', fontSize: 14, lineHeight: 1.5 }}>
      <FontAwesomeIcon icon={faTriangleExclamation} style={{ marginRight: 6 }} />
      <strong>{c.updatedByName ? `${c.updatedByName} changed this event on ${dateTimeLabel(c.updatedAt)}.` : 'Someone else changed this event while you were editing.'}</strong>{' '}
      Your changes aren’t saved yet. {again} to keep yours, or{' '}
      <button type="button" onClick={() => { d.resetTo(c.event); d.setConflict(null); }} style={{ ...link, minHeight: isMobile ? 44 : 0, color: '#92400e' }}>use their version</button>.
    </div>
  );
}

export function SaveError({ d }: { d: EventDraft }) {
  return d.saveError ? <div role="alert" style={{ fontSize: 13, fontWeight: 600, color: '#b91c1c' }}><FontAwesomeIcon icon={faCircleExclamation} /> {d.saveError}</div> : null;
}

export function NameField({ d }: { d: EventDraft }) {
  const { label, field } = useFieldStyles();
  return (
    <div>
      <label htmlFor="event-title" style={label}>Name</label>
      <input id="event-title" style={field} value={d.f.title} onChange={e => d.set({ title: e.target.value })} />
      {d.f.title.trim().length > EVENT_TITLE_MAX - 20 && <div style={{ fontSize: 12, color: '#64748b', textAlign: 'right', marginTop: 4 }}>{d.f.title.trim().length} / {EVENT_TITLE_MAX}</div>}
      <FieldProblem d={d} field="title" />
    </div>
  );
}

/**
 * When: "Exact dates | Month only" (while a month is allowed), the date(s) or the month, a `hint` and the one-line clash
 * mark under them (`clash`), then the optional times for dates (user, 2026-12-03: "allow to set time as well
 * (optional)") — `times={false}` leaves them to TimesField, placed after the fields Confirm needs (design).
 */
export function WhenFields({ d, clash = false, times = true, hint }: { d: EventDraft; clash?: boolean; times?: boolean; hint?: string }) {
  const { isMobile, label, field, link } = useFieldStyles();
  const clashes = clash && d.canCheck && !d.byMonth ? d.check.data?.clashes ?? [] : [];
  return (
    <>
      {d.monthAllowed && (
        <div>
          <span style={label}>When</span>
          {/* Month first — planning starts from a month, then the exact dates (user, 2026-12-03: "swap the tab order"). */}
          <SegmentedControl<When> ariaLabel="When" accent={T.accent} value={d.when} onChange={d.setWhen}
            segments={[{ key: 'month', label: 'Month only' }, { key: 'dates', label: 'Exact dates' }]} />
        </div>
      )}
      {d.byMonth ? (
        <div>
          <MonthPicker value={d.f.month} today={d.today} saved={d.started?.month ?? null} onChange={month => d.set({ month })} />
          <FieldProblem d={d} field="dates" />
        </div>
      ) : (
        <div>
          {d.locked && (
            <>
              <span style={label}>First day</span>
              <div style={{ fontSize: 14, color: '#0f172a' }}>{longDayLabel(d.f.firstDay)}</div>
              <Hint text="It has started, so the first day can’t change." />
            </>
          )}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, marginTop: d.locked ? 12 : 0 }}>
            {!d.locked && (
              <div style={{ flex: isMobile ? '1 1 100%' : '0 0 200px' }}>
                <label htmlFor="event-first" style={label}>{d.severalDays ? 'First day' : 'Date'}</label>
                <input id="event-first" type="date" min={d.today} style={field} value={d.f.firstDay} onChange={e => d.setFirst(e.target.value)} />
              </div>
            )}
            {d.severalDays && (
              <div style={{ flex: isMobile ? '1 1 100%' : '0 0 200px' }}>
                <label htmlFor="event-last" style={label}>Last day</label>
                <input id="event-last" type="date" min={d.f.firstDay || d.today} style={field} value={d.f.lastDay} onChange={e => d.touchLast(e.target.value)} />
              </div>
            )}
          </div>
          {hint && <Hint text={hint} />}
          {!d.locked && (
            <button type="button" style={{ ...link, minHeight: isMobile ? 44 : 36 }} onClick={d.toggleSeveralDays}>{d.severalDays ? 'One day only' : 'Runs over several days'}</button>
          )}
          <FieldProblem d={d} field="dates" />
          {clashes.length > 0 && <div style={{ marginTop: 4, fontSize: 13, opacity: d.check.isFetching ? 0.6 : 1 }}><ClashMark clashes={clashes} /></div>}
        </div>
      )}
      {times && <TimesField d={d} />}
    </>
  );
}

/** Start and end, the same each day — optional, for dates only (a month has no times). */
export function TimesField({ d }: { d: EventDraft }) {
  const { isMobile, label, field } = useFieldStyles();
  return (
    <>
      {!d.byMonth && (
        <div>
          <FormSwitch on={d.timesOn} onChange={d.setTimesOn} title="Set times" hint="Start and end, the same each day." trailing={isMobile} />
          {d.timesOn && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, marginTop: 10 }}>
              <div style={{ flex: isMobile ? '1 1 140px' : '0 0 160px' }}>
                <label htmlFor="event-start" style={label}>Start</label>
                <input id="event-start" type="time" style={field} value={hhmmOf(d.f.startMinute)} onChange={e => d.set({ startMinute: minuteOf(e.target.value) })} />
              </div>
              <div style={{ flex: isMobile ? '1 1 140px' : '0 0 160px' }}>
                <label htmlFor="event-end" style={label}>End (optional)</label>
                <input id="event-end" type="time" style={field} value={hhmmOf(d.f.endMinute)} onChange={e => d.set({ endMinute: minuteOf(e.target.value) })} />
              </div>
            </div>
          )}
          <FieldProblem d={d} field="times" />
        </div>
      )}
    </>
  );
}

export function PlaceField({ d }: { d: EventDraft }) {
  const { label, field } = useFieldStyles();
  return (
    <div>
      <label htmlFor="event-place" style={label}>Place{d.placeRequired ? '' : ' (optional)'}</label>
      <input id="event-place" style={field} placeholder="e.g. Hall, Branch A" value={d.f.place ?? ''} onChange={e => d.set({ place: e.target.value || null })} />
      <FieldProblem d={d} field="place" />
    </div>
  );
}

export function InChargeField({ d }: { d: EventDraft }) {
  const { label } = useFieldStyles();
  const staff = useQuery({ queryKey: inChargeOptionsKey, queryFn: fetchInChargeOptions });
  const left = d.started?.inCharge?.left && d.f.inChargeTeacherId === d.started.inCharge.id ? d.started.inCharge : null;
  return (
    <div>
      <label htmlFor="event-in-charge" style={label}>Person in charge (optional)</label>
      <SearchSelect id="event-in-charge" placeholder="Choose a staff member" value={d.f.inChargeTeacherId ?? ''}
        options={[
          ...(left ? [{ value: left.id, label: left.name, hint: 'Has left' }] : []),
          ...(staff.data?.staff ?? []).map(p => ({ value: p.id, label: p.name, hint: p.positionName ?? undefined })),
        ]}
        onChange={v => d.set({ inChargeTeacherId: v || null })} />
      {left && <Hint text={`${left.name} has left. You can keep them or choose someone else.`} />}
    </div>
  );
}

export function DetailsField({ d, rows = 6 }: { d: EventDraft; rows?: number }) {
  const { label, field } = useFieldStyles();
  const n = d.f.body?.length ?? 0;
  return (
    <div>
      <label htmlFor="event-body" style={label}>Details (optional)</label>
      <textarea id="event-body" rows={rows} style={{ ...field, resize: 'vertical', lineHeight: 1.5 }} value={d.f.body ?? ''} onChange={e => d.set({ body: e.target.value || null })} />
      {n > EVENT_TEXT_MAX - 500 && <div style={{ fontSize: 12, color: '#64748b', textAlign: 'right', marginTop: 4 }}>{n.toLocaleString('en-US')} / {EVENT_TEXT_MAX.toLocaleString('en-US')}</div>}
      <FieldProblem d={d} field="body" />
    </div>
  );
}

/** Staff only — the privacy line under the details. */
export function PrivacyNote() {
  return (
    <div style={{ fontSize: 12, color: '#475569', lineHeight: 1.5 }}>
      <FontAwesomeIcon icon={faShieldHalved} style={{ color: '#64748b', marginRight: 6 }} />Staff only. Leave out children’s names, photos and personal details.
    </div>
  );
}

/** Who it's for, with the live staff count. */
export function AudienceBlock({ d, heading = true }: { d: EventDraft; heading?: boolean }) {
  const { label } = useFieldStyles();
  const settings = useQuery({ queryKey: ['settings'], queryFn: fetchSettings });
  const departments = useQuery({ queryKey: ['departments'], queryFn: fetchDepartments });
  const branches = branchesFrom(settings.data as Record<string, unknown>);
  return (
    <AudienceField idPrefix="event" accent={T.accent} labelStyle={label} audience={d.f.audience} onChange={patch => d.set({ audience: { ...d.f.audience, ...patch } })}
      branches={branches} departments={departments.data ?? []} emptyAllowed heading={heading}
      count={{ value: d.canCheck ? d.check.data?.audienceCount ?? null : null, stale: d.check.isPlaceholderData, fetching: d.check.isFetching }} />
  );
}

/**
 * Month only (BR-EV-34; two native selects — browsers' month inputs aren't dependable). Months already past this year
 * can't be picked; a saved month that has passed (e.g. a late copy) is shown first, marked, so it's never lost.
 */
function MonthPicker({ value, today, saved, onChange }: { value: string | null; today: string; saved: string | null; onChange: (month: string) => void }) {
  const { isMobile, label, field } = useFieldStyles();
  const thisYear = Number(today.slice(0, 4));
  const thisMonth = today.slice(0, 7);
  const [y, m] = (value ?? '').split('-');
  const years = [...new Set([...Array.from({ length: YEARS_AHEAD + 1 }, (_, i) => thisYear + i), ...(y && /^\d{4}$/.test(y) ? [Number(y)] : [])])].sort();
  const savedPassed = !!saved && saved < thisMonth;
  const pick = (year: string, month: string) => onChange(`${year || thisYear}-${month || '??'}`);
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
      <div style={{ flex: isMobile ? '1 1 140px' : '0 0 200px' }}>
        <label htmlFor="event-month" style={label}>Month</label>
        <select id="event-month" style={field} value={m && m !== '??' ? m : ''} onChange={e => pick(y, e.target.value)}>
          <option value="" disabled>Choose a month</option>
          {MONTH_NAMES.map((name, i) => {
            const mm = String(i + 1).padStart(2, '0');
            const passed = `${y || thisYear}-${mm}` < thisMonth;
            const isSaved = savedPassed && saved === `${y}-${mm}`;
            return <option key={mm} value={mm} disabled={passed && !isSaved}>{name}{isSaved ? ' (needs changing)' : passed ? ' (passed)' : ''}</option>;
          })}
        </select>
      </div>
      <div style={{ flex: isMobile ? '1 1 100px' : '0 0 120px' }}>
        <label htmlFor="event-year" style={label}>Year</label>
        <select id="event-year" style={field} value={y && /^\d{4}$/.test(y) ? y : String(thisYear)} onChange={e => pick(e.target.value, m)}>
          {years.map(year => <option key={year} value={year}>{year}</option>)}
        </select>
      </div>
    </div>
  );
}
