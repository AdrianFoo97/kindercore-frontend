import { useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faArrowLeft, faArrowRight, faBan, faBell, faCircleCheck, faCircleExclamation, faHourglassHalf, faPen, faPlus, faRotateLeft, faTrash,
  type IconDefinition,
} from '@fortawesome/free-solid-svg-icons';
import {
  cancelEvent, datedWhen, deleteEvent, eventConflictOf, eventHistoryKey, eventKey, fetchEventHistory, fetchManagedEvent,
  invalidateSchoolEvents, type EventAudience, type EventHistoryEntry, type ManagedEvent,
} from '../../api/schoolEvents.js';
import ConfirmDialog from '../../components/common/ConfirmDialog.js';
import DeleteDialog from '../../components/common/DeleteDialog.js';
import LoadingSpinner from '../../components/common/LoadingSpinner.js';
import { useToast } from '../../components/common/Toast.js';
import { useDelayedFlag } from '../../hooks/useDelayedFlag.js';
import { useGoBack } from '../../hooks/useGoBack.js';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import { useManagerHeader } from '../manage/useManagerHeader.js';
import { todayInMalaysia } from '../../utils/malaysiaDate.js';
import { ADMIN_THEME as T, NoticeText, StateCard, cardStyle, eyebrow } from '../staffNotices/NoticeParts.js';
import { dateTimeLabel, dayLabel } from '../staffNotices/noticeDisplay.js';
import { ClashBox, EVENTS_PATH, EventStatusPill, PLANNING_PATH, useAudienceLabel } from './EventParts.js';
import MoreMenu from './MoreMenu.js';
import StageMeter from './StageMeter.js';
import StageStepper from './StageStepper.js';
import { ConfirmEventModal, EditEventModal } from './EventPopups.js';
import {
  EVENT_REASON_MAX, cancelReasonProblem, countdownLabel, isEventDay, longDatesLabel, monthLabel, monthYearLabel, planCountdown,
  shortDatesLabel, timesLabel,
} from './eventDisplay.js';

// One school event, for managers (design spec D): status, when and where, who it's for, clashes, the actions its status
// allows (Planning: Edit + Confirm…, Delete…; Confirmed: Edit, Cancel event…; Cancelled and past: none) and its
// history. The server checks every action again.

type Asking = 'confirm' | 'edit' | 'cancel' | 'delete' | null;

export default function SchoolEventDetailPage() {
  const { eventId = '' } = useParams<{ eventId: string }>();
  const goBack = useGoBack(EVENTS_PATH);
  const q = useQuery({ queryKey: eventKey(eventId), queryFn: () => fetchManagedEvent(eventId), retry: false });
  const spinner = useDelayedFlag(q.isPending);
  const { isMobile } = useIsMobile();
  // Under the phone's Manager view header its ‹ is the Back: never two back rows.
  const ownBack = !useManagerHeader();
  return (
    <div style={{ padding: isMobile ? '20px 16px 48px' : '24px 32px 48px', minHeight: '100vh', background: '#f8fafc' }}>
      <div style={{ maxWidth: 900, margin: '0 auto' }}>
        {ownBack && (
        <button type="button" onClick={goBack} style={{ minHeight: isMobile ? 44 : 36, padding: 0, border: 'none', background: 'transparent', color: T.accent, fontSize: 13, fontWeight: 700, cursor: 'pointer', marginBottom: 8 }}>
          <FontAwesomeIcon icon={faArrowLeft} /> Back
        </button>
        )}
        {q.isPending ? (spinner ? <LoadingSpinner /> : null)
          : q.isError && (q.error as { status?: number }).status === 404
            ? <StateCard t={T} title="This event isn’t available." body="It may have been deleted." action={{ label: 'Back to events', onClick: goBack }} />
          : q.isError ? <StateCard t={T} title="Couldn’t load the event." action={{ label: 'Retry', onClick: () => void q.refetch() }} />
          : <EventDetail e={q.data} />}
      </div>
    </div>
  );
}

function EventDetail({ e }: { e: ManagedEvent }) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { showToast } = useToast();
  const { isMobile } = useIsMobile();
  const forLabel = useAudienceLabel();
  const today = todayInMalaysia();
  // ?ask=confirm|cancel (an old Confirm link, the list's "Cancel event…"): open straight on that pop-up, when it's allowed.
  const [params, setParams] = useSearchParams();
  const [asking, setAsking] = useState<Asking>(() => {
    const ask = params.get('ask');
    return ask === 'confirm' && e.status === 'PLANNING' ? 'confirm' : ask === 'cancel' && e.canCancel ? 'cancel' : null;
  });
  // Read once, then off the address — a reload or Back doesn't open it again.
  useEffect(() => {
    if (!params.has('ask')) return;
    const next = new URLSearchParams(params);
    next.delete('ask');
    setParams(next, { replace: true });
  }, [params, setParams]);
  const [reason, setReason] = useState('');

  const close = () => { setAsking(null); setReason(''); };
  const done = (msg: string) => { close(); showToast(msg); void invalidateSchoolEvents(qc); };
  const fail = (err: unknown) => {
    const c = eventConflictOf(err);
    close();
    showToast(c ? `${c.updatedByName ?? 'Someone'} changed this event — check it and try again.` : err instanceof Error ? err.message : 'Couldn’t save.', 'error');
    void invalidateSchoolEvents(qc);
  };
  const cancel = useMutation({ mutationFn: () => cancelEvent(e.id, reason.trim()), onSuccess: () => done('Event cancelled'), onError: fail });
  // DeleteDialog closes itself when this resolves; on a refusal we close it and say why.
  const remove = async () => {
    try { await deleteEvent(e.id); showToast('Event deleted'); void invalidateSchoolEvents(qc); navigate(PLANNING_PATH, { replace: true }); }
    catch (err) { fail(err); }
  };

  const times = timesLabel(e);
  // A month-only event (BR-EV-34) has no days: its month stands in for them, counted in months (BR-EV-44).
  const dated = datedWhen(e);
  const countdown = dated
    ? (e.phase === 'UPCOMING' || e.phase === 'ON' || (e.status === 'PLANNING' && dated.firstDay >= today) ? countdownLabel(dated, today) : null)
    : e.overdue ? null : planCountdown(e, today);
  const people = `${e.audienceCount} staff`;
  const whenText = dated ? shortDatesLabel(dated, today) : e.month ? monthLabel(e.month, today) : '';
  const whenLine = `${whenText}${times ? ` · ${times}` : ''}${e.place ? ` · ${e.place}` : ''}`;
  const reasonProblem = asking === 'cancel' ? cancelReasonProblem(reason) : null;

  // Planning → Confirmed (user, 2026-12-03: three statuses — no Share step; staff see an event once it's confirmed).
  // A Planning event's Confirm opens the Confirm pop-up: what staff will see, then one press tells them (BR-EV-58).
  const planning = e.status === 'PLANNING';
  const primary = planning ? (
    <button type="button" onClick={() => setAsking('confirm')} style={btn(true, false, isMobile)}>Confirm…</button>
  ) : null;
  // The stage moves here while the event is live (BR-EV-40, 41); past shows Completed, cancelled none.
  const live = e.status !== 'CANCELLED' && e.phase !== 'PAST';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      {e.status === 'CANCELLED' && (
        <div style={{ padding: '12px 16px', borderRadius: 12, background: '#fef2f2', color: '#991b1b', fontSize: 14 }}>
          <FontAwesomeIcon icon={faBan} style={{ marginRight: 6 }} />Cancelled{e.updatedByName ? ` by ${e.updatedByName}` : ''}{e.cancelledAt ? ` on ${dayLabel(e.cancelledAt)}` : ''}{e.reason ? `: ${e.reason}` : '.'}
        </div>
      )}
      <div>
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12, flexWrap: isMobile ? 'wrap' : 'nowrap' }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <h1 style={{ margin: 0, fontSize: 24, fontWeight: 800, color: T.strong, overflowWrap: 'anywhere' }}>
              {e.title} <span style={{ verticalAlign: 'middle' }}><EventStatusPill status={e.status} phase={e.phase} lastDay={e.lastDay} today={today} /></span>
            </h1>
            <div style={{ fontSize: 13, color: T.muted, marginTop: 6, fontVariantNumeric: 'tabular-nums' }}>
              {whenLine}{countdown && <> · <span style={{ fontWeight: 700, color: dated && isEventDay(dated, today) ? T.accent : '#334155' }}>{countdown}</span></>}
            </div>
            {e.status === 'PLANNING' && <div style={{ fontSize: 12, color: '#64748b', marginTop: 4 }}>Only planners see it.</div>}
            {e.overdue && (
              <div style={{ fontSize: 13, fontWeight: 600, color: '#b45309', marginTop: 6 }}>
                <FontAwesomeIcon icon={faCircleExclamation} /> Not confirmed in time.{' '}
                Change the date to confirm it.
              </div>
            )}
          </div>
          {!isMobile && <Actions e={e} primary={primary} onAsk={setAsking} />}
        </div>
        {isMobile && <div style={{ marginTop: 12 }}><Actions e={e} primary={primary} onAsk={setAsking} mobile /></div>}
      </div>

      <ClashBox clashes={e.clashes} today={today} note={e.status === 'CONFIRMED' ? undefined : 'You can still confirm.'} />

      <div style={{ ...cardStyle(T), padding: isMobile ? 16 : 24 }}>
        <Fact label="When">{dated ? longDatesLabel(dated) : e.month ? `${monthYearLabel(e.month)} · month only` : ''}{times ? `, ${times}` : ''}</Fact>
        {e.place && <Fact label="Where">{e.place}</Fact>}
        <Fact label="For">{forLabel(e.audience)} · {e.audienceCount === 0 ? <span style={{ color: '#b45309' }}>no staff match yet</span> : people}</Fact>
        {e.inCharge && <Fact label="In charge">{e.inCharge.name}{e.inCharge.left ? ' (has left)' : ''}</Fact>}
        {e.stage && (
          <Fact label="Stage">
            {live ? <StageStepper eventId={e.id} stageId={e.stageId} stage={e.stage} position={null} />
              : <StageMeter stage={e.stage} position={null} />}
          </Fact>
        )}
        {e.body && <div style={{ borderTop: `1px solid ${T.border}`, marginTop: 12, paddingTop: 12 }}><NoticeText text={e.body} t={T} size={15} /></div>}
      </div>

      <section><div style={eyebrow(T)}>History</div><History eventId={e.id} /></section>

      {asking === 'edit' && <EditEventModal eventId={e.id} onClose={() => { close(); void invalidateSchoolEvents(qc); }} />}
      {asking === 'confirm' && <ConfirmEventModal eventId={e.id} title={e.title} onClose={() => { close(); void invalidateSchoolEvents(qc); }} />}
      {asking === 'cancel' && (
        <ConfirmDialog title={`Cancel “${e.title}”?`} confirmLabel="Cancel event" cancelLabel="Keep event" destructive loading={cancel.isPending} disabled={!!reasonProblem}
          message={<>
            <div>{people} are told now, with your reason. It can’t be confirmed again. To hold it later, add a new event.</div>
            <ReasonField label="Reason" value={reason} onChange={setReason} problem={reasonProblem} hint="Staff see it." />
          </>}
          onConfirm={() => cancel.mutate()} onCancel={close} />
      )}
      {asking === 'delete' && (
        <DeleteDialog entityType="event" entityName={e.title} consequence="Staff never saw it, so nobody is told." onConfirm={remove} onCancel={close} />
      )}
    </div>
  );
}

const btn = (filled: boolean, off: boolean, mobile: boolean): React.CSSProperties => ({
  minHeight: mobile ? 44 : 36, padding: '0 14px', borderRadius: 8, border: filled ? 'none' : `1px solid ${T.border}`,
  background: filled ? T.accent : '#fff', color: filled ? '#fff' : '#334155', opacity: off ? 0.5 : 1,
  fontSize: 13, fontWeight: 700, cursor: off ? 'default' : 'pointer', flex: mobile && filled ? 1 : undefined,
});

function Actions({ e, primary, onAsk, mobile = false }: { e: ManagedEvent; primary: React.ReactNode; onAsk: (a: Asking) => void; mobile?: boolean }) {
  const items: { icon: IconDefinition; label: string; onClick: () => void; danger?: boolean; gap?: boolean }[] = [
    ...(e.canCancel ? [{ icon: faBan, label: 'Cancel event…', onClick: () => onAsk('cancel'), danger: true }] : []),
    ...(e.canDelete ? [{ icon: faTrash, label: 'Delete…', onClick: () => onAsk('delete'), danger: true }] : []),
  ];
  if (!e.canEdit && !primary && !items.length) return null;
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0, flexDirection: mobile ? 'row-reverse' : 'row', width: mobile ? '100%' : undefined }}>
      {items.length > 0 && <MoreMenu items={items} />}
      {e.canEdit && <button type="button" onClick={() => onAsk('edit')} style={btn(false, false, mobile)}>Edit…</button>}
      {primary}
    </div>
  );
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div style={{ display: 'flex', gap: 16, padding: '6px 0', fontSize: 14, color: '#0f172a' }}>
      <span style={{ width: 80, flexShrink: 0, color: T.muted, fontSize: 13 }}>{label}</span>
      <span style={{ flex: 1, minWidth: 0 }}>{children}</span>
    </div>
  );
}

function ReasonField({ label, value, onChange, problem, hint }: {
  label: string; value: string; onChange: (v: string) => void; problem: { tone: 'missing' | 'wrong'; text: string } | null; hint?: string;
}) {
  const n = value.trim().length;
  return (
    <div style={{ marginTop: 12 }}>
      <label htmlFor="event-reason" style={{ display: 'block', fontSize: 13, fontWeight: 700, color: '#334155', marginBottom: 6 }}>{label}</label>
      <textarea id="event-reason" value={value} onChange={ev => onChange(ev.target.value)} rows={3} style={{
        width: '100%', boxSizing: 'border-box', padding: '10px 12px', borderRadius: 8, border: '1px solid #e2e8f0', fontSize: 14, fontFamily: 'inherit', resize: 'vertical',
      }} />
      <div style={{ display: 'flex', gap: 8, marginTop: 4, fontSize: 12 }}>
        <span style={{ flex: 1, color: problem?.tone === 'wrong' ? '#b91c1c' : '#64748b', fontWeight: problem?.tone === 'wrong' ? 600 : 400 }}>
          {problem ? problem.text : hint}
        </span>
        {n >= EVENT_REASON_MAX - 50 && <span style={{ color: '#64748b', fontVariantNumeric: 'tabular-nums' }}>{n} / {EVENT_REASON_MAX}</span>}
      </div>
    </div>
  );
}

const KIND_LOOK: Record<string, { icon: IconDefinition; verb: string }> = {
  ADDED: { icon: faPlus, verb: 'Added' }, EDITED: { icon: faPen, verb: 'Changed' }, CHANGED: { icon: faPen, verb: 'Changed' },
  CONFIRMED: { icon: faCircleCheck, verb: 'Confirmed' }, BACK_ON: { icon: faRotateLeft, verb: 'Back on, confirmed' },
  POSTPONED: { icon: faHourglassHalf, verb: 'Postponed' }, CANCELLED: { icon: faBan, verb: 'Cancelled' }, REMINDED: { icon: faBell, verb: 'Reminder sent' },
  // Old lines from before the statuses were simplified (ADR 0025) keep their look; the move itself reads plainly.
  STATUS_SIMPLIFIED: { icon: faRotateLeft, verb: 'Status updated' },
  STAGE: { icon: faArrowRight, verb: 'Stage moved' }, NOTES_CHANGED: { icon: faPen, verb: 'Notes changed' }, COPIED: { icon: faPlus, verb: 'Copied from last year' },
};

function History({ eventId }: { eventId: string }) {
  const q = useQuery({ queryKey: eventHistoryKey(eventId), queryFn: () => fetchEventHistory(eventId) });
  if (q.isPending) return <LoadingSpinner />;
  if (q.isError) return <StateCard t={T} title="Couldn’t load the history." action={{ label: 'Retry', onClick: () => void q.refetch() }} />;
  return (
    <div style={cardStyle(T)}>
      {q.data.events.map((h, i) => <HistoryRow key={h.id} h={h} divider={i > 0} />)}
    </div>
  );
}

function HistoryRow({ h, divider }: { h: EventHistoryEntry; divider: boolean }) {
  const forLabel = useAudienceLabel();
  // A kind this screen doesn't know yet still reads as words, never the raw kind.
  const look = KIND_LOOK[h.kind] ?? { icon: faPen, verb: 'Updated' };
  const d = (h.detail ?? {}) as Record<string, { from?: unknown; to?: unknown } | unknown>;
  const reason = typeof d.reason === 'string' ? d.reason : null;
  const told = typeof d.told === 'number' ? d.told : null;
  const lines: { label: string; from: string; to: string }[] = [];
  const pair = (k: string) => d[k] as { from: unknown; to: unknown } | undefined;
  // A side is [firstDay, lastDay], or { month } for a month-only event (never its stored days).
  const days = (v: unknown) => (Array.isArray(v) ? shortDatesLabel({ firstDay: String(v[0]), lastDay: String(v[1]) }, todayInMalaysia())
    : v && typeof v === 'object' && 'month' in v ? monthLabel(String((v as { month: unknown }).month), todayInMalaysia()) : '');
  const mins = (v: unknown) => (Array.isArray(v) ? timesLabel({ startMinute: v[0] as number | null, endMinute: v[1] as number | null }) ?? 'No times' : '');
  if (pair('dates')) lines.push({ label: 'Date', from: days(pair('dates')!.from), to: days(pair('dates')!.to) });
  if (pair('times')) lines.push({ label: 'Time', from: mins(pair('times')!.from), to: mins(pair('times')!.to) });
  if (pair('place')) lines.push({ label: 'Place', from: String(pair('place')!.from ?? 'No place'), to: String(pair('place')!.to ?? 'No place') });
  if (h.kind === 'STAGE') lines.push({ label: 'Stage', from: String(pair('stage')?.from ?? d.from ?? 'None'), to: String(pair('stage')?.to ?? d.to ?? '') });
  if (pair('audience')) lines.push({ label: 'For', from: forLabel(pair('audience')!.from as EventAudience), to: forLabel(pair('audience')!.to as EventAudience) });
  return (
    <div style={{ display: 'flex', gap: 10, padding: '10px 14px', borderTop: divider ? `1px solid ${T.border}` : 'none', fontSize: 13, color: '#334155' }}>
      <FontAwesomeIcon icon={look.icon} style={{ width: 14, marginTop: 3, color: T.muted }} />
      <div style={{ flex: 1, minWidth: 0 }}>
        <div>
          <strong>{look.verb}</strong>{h.byName ? ` by ${h.byName}` : ''}{told !== null ? ` · ${told} staff told` : ''}{reason ? `: ${reason}` : ''}
          <span style={{ color: T.muted }}> · {dateTimeLabel(h.at)}</span>
        </div>
        {lines.map(l => (
          <div key={l.label} style={{ fontSize: 12, color: T.muted, marginTop: 2 }}>
            {l.label} {l.from} <FontAwesomeIcon icon={faArrowRight} style={{ fontSize: 10 }} /> {l.to}
          </div>
        ))}
      </div>
    </div>
  );
}
