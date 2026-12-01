import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCircleExclamation, faCircleInfo, faShieldHalved, faTriangleExclamation } from '@fortawesome/free-solid-svg-icons';
import {
  createEvent, editEvent, eventCheckKey, eventConflictOf, eventKey, fetchEventCheck, fetchInChargeOptions, fetchManagedEvent, inChargeOptionsKey,
  invalidateSchoolEvents, type EventConflict, type EventInput, type ManagedEvent,
} from '../../api/schoolEvents.js';
import { fetchDepartments } from '../../api/salary.js';
import { fetchSettings } from '../../api/settings.js';
import { FormSwitch } from '../../components/common/FormRow.js';
import LoadingSpinner from '../../components/common/LoadingSpinner.js';
import SearchSelect from '../../components/common/SearchSelect.js';
import { useToast } from '../../components/common/Toast.js';
import { useGoBack } from '../../hooks/useGoBack.js';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import { todayInMalaysia } from '../../utils/malaysiaDate.js';
import { branchesFrom } from '../branches/useBranch.js';
import AudienceField, { someStaffEmpty } from '../staffNotices/AudienceField.js';
import { ADMIN_THEME as T, StateCard } from '../staffNotices/NoticeParts.js';
import { dateTimeLabel } from '../staffNotices/noticeDisplay.js';
import { ClashBox, EVENTS_PATH, eventPath } from './EventParts.js';
import { EVENT_TEXT_MAX, EVENT_TITLE_MAX, eventFormProblem, hhmmOf, longDayLabel, minuteOf } from './eventDisplay.js';

// Add / edit a school event (design spec C; BR-EV-5..8, 12–15). Labels above, 640 column. Save stays off with the reason
// (grey = missing, red = wrong) and what was typed is never changed. The clash list and staff count are live and never
// block. A Confirmed event whose date, time or place changes (or that gains staff) says it will tell staff first.
// Two managers at once: the later save gets 409 — the form says who changed it and keeps what was typed.

const EMPTY: EventInput = {
  title: '', body: null, place: null, firstDay: '', lastDay: '', startMinute: null, endMinute: null,
  audience: { everyone: true, branchIds: [], departmentIds: [] }, inChargeTeacherId: null,
};
const inputOf = (e: ManagedEvent): EventInput => ({
  title: e.title, body: e.body || null, place: e.place, firstDay: e.firstDay, lastDay: e.lastDay, startMinute: e.startMinute,
  endMinute: e.endMinute, audience: e.audience, inChargeTeacherId: e.inCharge?.id ?? null,
});

/** The whole form state an event gives — the values and the toggles that come from them (first load and "use their version"). */
const formStateOf = (e: ManagedEvent | null) => ({
  f: e ? inputOf(e) : EMPTY,
  severalDays: !!e && e.firstDay !== e.lastDay,
  timesOn: !!e && e.startMinute !== null,
});

/** An audience as the server keeps it: Everyone holds no ids; ids in a fixed order. */
const sameAudience = (a: EventInput['audience'], b: EventInput['audience']) => {
  const norm = (x: EventInput['audience']) => JSON.stringify([x.everyone, x.everyone ? [] : [...x.branchIds].sort(), x.everyone ? [] : [...x.departmentIds].sort()]);
  return norm(a) === norm(b);
};

export default function SchoolEventFormPage() {
  const { eventId } = useParams<{ eventId?: string }>();
  const { isMobile } = useIsMobile();
  const existing = useQuery({ queryKey: eventKey(eventId ?? ''), queryFn: () => fetchManagedEvent(eventId!), enabled: !!eventId, retry: false });
  return (
    <div style={{ padding: isMobile ? '20px 16px 48px' : '28px 32px 48px', minHeight: '100vh', background: '#f8fafc' }}>
      <div style={{ maxWidth: 640, margin: '0 auto' }}>
        <h1 style={{ margin: '0 0 20px', fontSize: 24, fontWeight: 800, color: '#334155', letterSpacing: '-0.02em' }}>{eventId ? 'Edit event' : 'New event'}</h1>
        {eventId && existing.isPending ? <LoadingSpinner />
          : eventId && existing.isError ? <StateCard t={T} title="This event isn’t available." body="It may have been deleted." />
          : eventId && existing.data && !existing.data.canEdit
            ? <StateCard t={T} title={existing.data.status === 'CANCELLED' ? 'A cancelled event can’t be changed.' : 'A past event can’t be changed.'} />
          : <EventForm key={eventId ?? 'new'} event={existing.data ?? null} />}
      </div>
    </div>
  );
}

function EventForm({ event }: { event: ManagedEvent | null }) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const goBack = useGoBack(event ? eventPath(event.id) : EVENTS_PATH);
  const { showToast } = useToast();
  const { isMobile } = useIsMobile();
  const today = todayInMalaysia();
  const settings = useQuery({ queryKey: ['settings'], queryFn: fetchSettings });
  const departments = useQuery({ queryKey: ['departments'], queryFn: fetchDepartments });
  const staff = useQuery({ queryKey: inChargeOptionsKey, queryFn: fetchInChargeOptions });
  const branches = branchesFrom(settings.data as Record<string, unknown>);

  const [started, setStarted] = useState<ManagedEvent | null>(event);
  const [f, setF] = useState<EventInput>(() => formStateOf(event).f);
  const [severalDays, setSeveralDays] = useState(() => formStateOf(event).severalDays);
  const [lastTouched, setLastTouched] = useState(severalDays);
  const [timesOn, setTimesOn] = useState(() => formStateOf(event).timesOn);
  const resetTo = (e: ManagedEvent) => {
    const s = formStateOf(e);
    setF(s.f); setSeveralDays(s.severalDays); setLastTouched(s.severalDays); setTimesOn(s.timesOn);
  };
  const [busy, setBusy] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [conflict, setConflict] = useState<EventConflict | null>(null);
  const set = (patch: Partial<EventInput>) => setF(cur => ({ ...cur, ...patch }));
  useEffect(() => { setSaveError(null); }, [f]);

  // One day: the last day simply follows the first until it's set by hand.
  const setFirst = (firstDay: string) => set({ firstDay, ...(!severalDays || !lastTouched ? { lastDay: firstDay } : {}) });
  const locked = !!started?.firstDayLocked;
  const confirmed = started?.status === 'CONFIRMED';
  const datesChanged = !started || f.firstDay !== started.firstDay || f.lastDay !== started.lastDay;
  const problem = eventFormProblem(timesOn ? f : { ...f, startMinute: null, endMinute: null }, { today, started: locked, datesChanged, timesOn });
  const input: EventInput = timesOn ? f : { ...f, startMinute: null, endMinute: null };

  // The live check (400 ms after the last change): the audience's staff count and the clashes for these dates.
  const [checkKey, setCheckKey] = useState('');
  useEffect(() => {
    const t = setTimeout(() => setCheckKey(JSON.stringify([f.firstDay, f.lastDay, f.audience])), 400);
    return () => clearTimeout(t);
  }, [f.firstDay, f.lastDay, f.audience]);
  // The count runs as soon as there's an audience; the clashes need a date (the server skips them without one).
  const canCheck = !!checkKey && !someStaffEmpty(f.audience);
  const check = useQuery({
    queryKey: eventCheckKey(`${checkKey}|${started?.id ?? ''}`), enabled: canCheck, placeholderData: prev => prev,
    queryFn: () => fetchEventCheck({ firstDay: f.firstDay, lastDay: f.lastDay || f.firstDay, audience: f.audience, excludeId: started?.id }),
  });

  // What a save would tell staff (Confirmed only): a when / where change, or staff new to the audience.
  const whenChanged = confirmed && !!started && (datesChanged || input.startMinute !== started.startMinute || input.endMinute !== started.endMinute || (input.place?.trim() || null) !== (started.place ?? null));
  const audienceChanged = confirmed && !!started && !sameAudience(f.audience, started.audience);
  // Only a when / where change surely tells staff; an audience change tells only anyone new to it.
  const tellsStaff = whenChanged;
  const told = check.data?.audienceCount ?? started?.audienceCount ?? 0;
  const inChargeLeft = !!started?.inCharge?.left && f.inChargeTeacherId === started.inCharge.id;

  async function save() {
    if (problem) return;
    setBusy(true); setSaveError(null);
    try {
      if (!started) {
        const { id } = await createEvent(input);
        showToast('Event added');
        void invalidateSchoolEvents(qc);
        navigate(eventPath(id), { replace: true });
        return;
      }
      await editEvent(started.id, input, started.version);
      showToast(tellsStaff ? 'Saved — staff told' : 'Saved');
      void invalidateSchoolEvents(qc);
      goBack();
    } catch (e) {
      const c = eventConflictOf(e);
      if (c) { setConflict(c); setStarted(c.event); }
      else setSaveError(e instanceof Error ? e.message : 'Couldn’t save the event.');
    } finally { setBusy(false); }
  }

  const label: React.CSSProperties = { display: 'block', fontSize: 13, fontWeight: 700, color: '#334155', marginBottom: 6 };
  const field: React.CSSProperties = {
    width: '100%', boxSizing: 'border-box', padding: '10px 12px', borderRadius: 8, border: '1px solid #e2e8f0', background: '#fff',
    fontSize: isMobile ? 16 : 14, fontFamily: 'inherit', color: '#0f172a',
  };
  const hint = (text: string, tone: 'missing' | 'wrong' = 'missing') => (
    <div style={{ marginTop: 6, fontSize: 12, fontWeight: tone === 'wrong' ? 600 : 400, color: tone === 'wrong' ? '#b91c1c' : '#64748b' }}>
      {tone === 'wrong' && <FontAwesomeIcon icon={faCircleExclamation} />} {text}
    </div>
  );
  const fieldProblem = (field: string) => (problem && problem.field === field && problem.tone === 'wrong' ? hint(problem.text, 'wrong') : null);
  const link: React.CSSProperties = { minHeight: 36, padding: 0, border: 'none', background: 'transparent', color: T.accent, fontSize: 13, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {conflict && (
        <div role="alert" style={{ padding: '12px 14px', borderRadius: 12, background: '#fffbeb', border: '1px solid #fcd34d', color: '#78350f', fontSize: 14, lineHeight: 1.5 }}>
          <FontAwesomeIcon icon={faTriangleExclamation} style={{ marginRight: 6 }} />
          <strong>{conflict.updatedByName ? `${conflict.updatedByName} changed this event on ${dateTimeLabel(conflict.updatedAt)}.` : 'Someone else changed this event while you were editing.'}</strong>{' '}
          Your changes aren’t saved yet. Save again to keep yours, or{' '}
          <button type="button" onClick={() => { resetTo(conflict.event); setConflict(null); }} style={{ ...link, minHeight: 0, color: '#92400e' }}>use their version</button>.
        </div>
      )}

      <div>
        <label htmlFor="event-title" style={label}>Name</label>
        <input id="event-title" style={field} value={f.title} onChange={e => set({ title: e.target.value })} />
        {f.title.trim().length > EVENT_TITLE_MAX - 20 && <div style={{ fontSize: 12, color: '#64748b', textAlign: 'right', marginTop: 4 }}>{f.title.trim().length} / {EVENT_TITLE_MAX}</div>}
        {fieldProblem('title')}
      </div>

      <div>
        {locked ? (
          <>
            <span style={label}>First day</span>
            <div style={{ fontSize: 14, color: '#0f172a' }}>{longDayLabel(f.firstDay)}</div>
            {hint('It has started, so the first day can’t change.')}
          </>
        ) : null}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, marginTop: locked ? 12 : 0 }}>
          {!locked && (
            <div style={{ flex: isMobile ? '1 1 100%' : '0 0 200px' }}>
              <label htmlFor="event-first" style={label}>{severalDays ? 'First day' : 'Date'}</label>
              <input id="event-first" type="date" min={today} style={field} value={f.firstDay} onChange={e => setFirst(e.target.value)} />
            </div>
          )}
          {severalDays && (
            <div style={{ flex: isMobile ? '1 1 100%' : '0 0 200px' }}>
              <label htmlFor="event-last" style={label}>Last day</label>
              <input id="event-last" type="date" min={f.firstDay || today} style={field} value={f.lastDay}
                onChange={e => { setLastTouched(true); set({ lastDay: e.target.value }); }} />
            </div>
          )}
        </div>
        {!locked && (
          <button type="button" style={link} onClick={() => { const on = !severalDays; setSeveralDays(on); if (!on) set({ lastDay: f.firstDay }); }}>
            {severalDays ? 'One day only' : 'Runs over several days'}
          </button>
        )}
        {fieldProblem('dates')}
        {started?.status === 'POSTPONED' && datesChanged && hint('Staff see the new date once you confirm it.')}
      </div>

      <div>
        <FormSwitch on={timesOn} onChange={setTimesOn} title="Set times" hint="Start and end, the same each day." trailing={isMobile} />
        {timesOn && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, marginTop: 10 }}>
            <div style={{ flex: isMobile ? '1 1 140px' : '0 0 160px' }}>
              <label htmlFor="event-start" style={label}>Start</label>
              <input id="event-start" type="time" style={field} value={hhmmOf(f.startMinute)} onChange={e => set({ startMinute: minuteOf(e.target.value) })} />
            </div>
            <div style={{ flex: isMobile ? '1 1 140px' : '0 0 160px' }}>
              <label htmlFor="event-end" style={label}>End (optional)</label>
              <input id="event-end" type="time" style={field} value={hhmmOf(f.endMinute)} onChange={e => set({ endMinute: minuteOf(e.target.value) })} />
            </div>
          </div>
        )}
        {fieldProblem('times')}
      </div>

      <div>
        <label htmlFor="event-place" style={label}>Place (optional)</label>
        <input id="event-place" style={field} placeholder="e.g. Hall, Branch A" value={f.place ?? ''} onChange={e => set({ place: e.target.value || null })} />
        {fieldProblem('place')}
      </div>

      <div>
        <label htmlFor="event-in-charge" style={label}>Person in charge (optional)</label>
        <SearchSelect id="event-in-charge" placeholder="Choose a staff member" value={f.inChargeTeacherId ?? ''}
          options={[
            ...(inChargeLeft && started?.inCharge ? [{ value: started.inCharge.id, label: started.inCharge.name, hint: 'Has left' }] : []),
            ...(staff.data?.staff ?? []).map(p => ({ value: p.id, label: p.name, hint: p.positionName ?? undefined })),
          ]}
          onChange={v => set({ inChargeTeacherId: v || null })} />
        {inChargeLeft && hint(`${started?.inCharge?.name} has left. You can keep them or choose someone else.`)}
      </div>

      <div>
        <label htmlFor="event-body" style={label}>Details (optional)</label>
        <textarea id="event-body" style={{ ...field, minHeight: 140, resize: 'vertical', lineHeight: 1.5 }} value={f.body ?? ''} onChange={e => set({ body: e.target.value || null })} />
        {(f.body?.length ?? 0) > EVENT_TEXT_MAX - 500 && <div style={{ fontSize: 12, color: '#64748b', textAlign: 'right', marginTop: 4 }}>{(f.body?.length ?? 0).toLocaleString('en-US')} / {EVENT_TEXT_MAX.toLocaleString('en-US')}</div>}
        {fieldProblem('body')}
      </div>

      <AudienceField idPrefix="event" accent={T.accent} labelStyle={label} audience={f.audience} onChange={patch => set({ audience: { ...f.audience, ...patch } })}
        branches={branches} departments={departments.data ?? []} emptyAllowed
        count={{ value: canCheck ? check.data?.audienceCount ?? null : null, stale: check.isPlaceholderData, fetching: check.isFetching }} />

      {canCheck && check.isError
        ? <div style={{ fontSize: 13, color: '#64748b' }}>Couldn’t check for clashes. <button type="button" style={{ ...link, minHeight: 0 }} onClick={() => void check.refetch()}>Retry</button></div>
        : canCheck && check.data && <ClashBox clashes={check.data.clashes} today={today} dimmed={check.isFetching} note="You can still save." />}

      <div style={{ padding: '12px 14px', borderRadius: 8, background: '#f1f5f9', color: '#334155', fontSize: 13, lineHeight: 1.5 }}>
        <div><FontAwesomeIcon icon={faShieldHalved} style={{ color: '#64748b', marginRight: 6 }} />Staff only — parents see nothing. Leave out children’s names, photos and personal details.</div>
        <div style={{ marginTop: 4 }}><FontAwesomeIcon icon={faCircleInfo} style={{ color: '#64748b', marginRight: 6 }} />Field trips, extra hours and rest-day work are arranged outside the app. This only tells staff the date.</div>
      </div>

      {(whenChanged || audienceChanged) && !problem && (
        <div role="status" style={{ padding: '12px 14px', borderRadius: 8, background: '#fffbeb', border: '1px solid #fcd34d', color: '#78350f', fontSize: 13, lineHeight: 1.5 }}>
          <FontAwesomeIcon icon={faTriangleExclamation} style={{ color: '#b45309', marginRight: 6 }} />
          {whenChanged
            ? <><strong>{told} staff will be told about the change.</strong> It shows as Changed, with what it was before, and is unread again.{audienceChanged && ' Anyone new to the audience is told it’s on.'}</>
            : <strong>Anyone new to the audience is told it’s on.</strong>}
        </div>
      )}

      {saveError && <div role="alert" style={{ fontSize: 13, fontWeight: 600, color: '#b91c1c' }}><FontAwesomeIcon icon={faCircleExclamation} /> {saveError}</div>}
      {problem && <div style={{ fontSize: 13, fontWeight: problem.tone === 'wrong' ? 600 : 400, color: problem.tone === 'wrong' ? '#b91c1c' : '#64748b' }}>
        <FontAwesomeIcon icon={problem.tone === 'wrong' ? faCircleExclamation : faCircleInfo} /> {problem.text}
      </div>}

      <div style={{ display: 'flex', justifyContent: isMobile ? 'stretch' : 'flex-end', gap: 10 }}>
        {!isMobile && <button type="button" onClick={goBack} style={{ minHeight: 40, padding: '0 16px', borderRadius: 8, border: '1px solid #e2e8f0', background: '#fff', color: '#334155', fontSize: 14, fontWeight: 600, cursor: 'pointer' }}>Cancel</button>}
        <button type="button" onClick={() => void save()} disabled={!!problem || busy} style={{
          flex: isMobile ? 1 : undefined, minHeight: isMobile ? 48 : 40, padding: '0 18px', borderRadius: 8, border: 'none',
          background: T.accent, color: '#fff', fontSize: 14, fontWeight: 700,
          opacity: problem || busy ? 0.5 : 1, cursor: problem || busy ? 'default' : 'pointer',
        }}>
          {busy ? (started ? 'Saving…' : 'Adding…') : !started ? 'Add event' : tellsStaff ? 'Save and tell staff' : 'Save'}
        </button>
      </div>
    </div>
  );
}
