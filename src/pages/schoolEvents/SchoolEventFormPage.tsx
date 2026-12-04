import { useState } from 'react';
import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCircleExclamation, faCircleInfo, faTriangleExclamation } from '@fortawesome/free-solid-svg-icons';
import { createEvent, editEvent, eventKey, fetchManagedEvent, invalidateSchoolEvents, type ManagedEvent } from '../../api/schoolEvents.js';
import LoadingSpinner from '../../components/common/LoadingSpinner.js';
import { useToast } from '../../components/common/Toast.js';
import { useGoBack } from '../../hooks/useGoBack.js';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import { todayInMalaysia } from '../../utils/malaysiaDate.js';
import { ADMIN_THEME as T, StateCard } from '../staffNotices/NoticeParts.js';
import { ClashBox, PLANNING_PATH, eventPath } from './EventParts.js';
import {
  AudienceBlock, ConflictNote, DetailsField, InChargeField, NameField, PlaceField, PrivacyNote, SaveError, WhenFields, useEventDraft,
} from './eventDraft.js';

// Add / edit a school event (design spec C; BR-EV-5..8, 12–15, 58). Labels above, 640 column. A new event asks only the
// name and when (+ optional times); editing shows everything — for a Planning event all optional, so the details can be
// written ahead and Confirm opens filled in (user, 2026-12-03). Save stays off with the reason; the clash list and staff
// count are live and never block. A Confirmed event whose date, time or place changes says it will tell staff first.
// Confirming is the Confirm pop-up (list or event page) — an old "?confirm=1" address goes there.

export default function SchoolEventFormPage() {
  const { eventId } = useParams<{ eventId?: string }>();
  const { isMobile } = useIsMobile();
  const [params] = useSearchParams();
  const existing = useQuery({ queryKey: eventKey(eventId ?? ''), queryFn: () => fetchManagedEvent(eventId!), enabled: !!eventId, retry: false });
  if (eventId && params.get('confirm') === '1') return <Navigate to={`${eventPath(eventId)}?ask=confirm`} replace />;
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
  const goBack = useGoBack(event ? eventPath(event.id) : PLANNING_PATH);
  const { showToast } = useToast();
  const { isMobile } = useIsMobile();
  const [params] = useSearchParams();
  const thisYear = Number(todayInMalaysia().slice(0, 4));
  // From Planning: a new event starts as a month in that year — or this year, when the year shown is already past.
  const askedYear = params.get('when') === 'month' && /^\d{4}$/.test(params.get('year') ?? '') ? Number(params.get('year')) : null;
  const fromYear = askedYear === null ? null : String(Math.max(askedYear, thisYear));
  const d = useEventDraft(event, event ? 'edit' : 'new', { fromYear });
  const { started, input, problem, check } = d;
  const [busy, setBusy] = useState(false);

  const { whenChanged, audienceChanged } = d;
  const told = check.data?.audienceCount ?? started?.audienceCount ?? 0;

  async function save() {
    if (problem) return;
    setBusy(true);
    try {
      if (!started) {
        const { id } = await createEvent(input);
        showToast('Event added');
        void invalidateSchoolEvents(qc);
        navigate(eventPath(id), { replace: true });
        return;
      }
      await editEvent(started.id, input, started.version);
      void invalidateSchoolEvents(qc);
      showToast(whenChanged ? 'Saved — staff told' : 'Saved');
      goBack();
    } catch (e) { d.failed(e, 'Couldn’t save the event.'); }
    finally { setBusy(false); }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <ConflictNote d={d} />
      <NameField d={d} />
      <WhenFields d={d} />

      {started && <>
        <PlaceField d={d} />
        <InChargeField d={d} />
        <DetailsField d={d} />
        <AudienceBlock d={d} />
        {d.canCheck && check.isError
          ? <div style={{ fontSize: 13, color: '#64748b' }}>Couldn’t check for clashes. <button type="button" onClick={() => void check.refetch()} style={{ minHeight: 0, padding: 0, border: 'none', background: 'transparent', color: T.accent, fontSize: 13, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' }}>Retry</button></div>
          : d.canCheck && check.data && <ClashBox clashes={check.data.clashes} today={d.today} dimmed={check.isFetching} note="You can still save." />}
        <div style={{ padding: '12px 14px', borderRadius: 8, background: '#f1f5f9' }}>
          <PrivacyNote />
          <div style={{ marginTop: 4, fontSize: 12, color: '#475569', lineHeight: 1.5 }}><FontAwesomeIcon icon={faCircleInfo} style={{ color: '#64748b', marginRight: 6 }} />Field trips, extra hours and rest-day work are arranged outside the app. This only tells staff the date.</div>
        </div>
      </>}

      {(whenChanged || audienceChanged) && !problem && (
        <div role="status" style={{ padding: '12px 14px', borderRadius: 8, background: '#fffbeb', border: '1px solid #fcd34d', color: '#78350f', fontSize: 13, lineHeight: 1.5 }}>
          <FontAwesomeIcon icon={faTriangleExclamation} style={{ color: '#b45309', marginRight: 6 }} />
          {whenChanged
            ? <><strong>{told} staff will be told about the change.</strong> It shows as Changed, with what it was before, and is unread again.{audienceChanged && ' Anyone new to the audience is told it’s on.'}</>
            : <strong>Anyone new to the audience is told it’s on.</strong>}
        </div>
      )}

      <SaveError d={d} />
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
          {busy ? (started ? 'Saving…' : 'Adding…') : !started ? 'Add event' : whenChanged ? 'Save and tell staff' : 'Save'}
        </button>
      </div>
    </div>
  );
}
