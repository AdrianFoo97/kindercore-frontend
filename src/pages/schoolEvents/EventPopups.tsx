import { useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faBell } from '@fortawesome/free-solid-svg-icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { confirmEventWith, editEvent, eventKey, fetchManagedEvent, invalidateSchoolEvents, type ManagedEvent } from '../../api/schoolEvents.js';
import FormModal, { type FormModalPrimary } from '../../components/common/FormModal.js';
import LoadingSpinner from '../../components/common/LoadingSpinner.js';
import { useToast } from '../../components/common/Toast.js';
import { useDelayedFlag } from '../../hooks/useDelayedFlag.js';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import { dateTimeLabel } from '../staffNotices/noticeDisplay.js';
import { monthLabel, remindersLeftLabel, type FormProblem } from './eventDisplay.js';
import type { EventConflict } from '../../api/schoolEvents.js';
import {
  AudienceBlock, ConflictNote, DetailsField, InChargeField, NameField, PlaceField, PrivacyNote, SaveError, TimesField, WhenFields, useEventDraft, type EventDraft,
} from './eventDraft.js';

// School events' pop-ups (user, 2026-12-03: "set date should use a pop up", "same for confirm", "edit should show pop up
// as well"; design: UI-CONVENTIONS §5/§6). Each opens at once and loads the event inside; the page behind keeps its
// place and folded months. Set date: the when only — a plain Save. Confirm: one press saves what was filled in and tells
// staff (BR-EV-58). Edit: every field, in the same tabs as Confirm; on a Confirmed event, says first who a save tells.
// Never a second dialog on top.

/**
 * Loading / gone / can't be done now — the states before the form (design: open at once, load inside). `needs`:
 * 'planning' for Set date and Confirm; 'editable' for Edit (not cancelled, not past).
 */
function useLoadedEvent(id: string, needs: 'planning' | 'editable' = 'planning') {
  const q = useQuery({ queryKey: eventKey(id), queryFn: () => fetchManagedEvent(id), retry: false });
  const spinner = useDelayedFlag(q.isPending);
  const refusal = !q.data ? null
    : needs === 'editable' ? (q.data.canEdit ? null : q.data.status === 'CANCELLED' ? 'A cancelled event can’t be changed.' : 'A past event can’t be changed.')
    : q.data.status === 'PLANNING' ? null : q.data.status === 'CONFIRMED' ? 'Already confirmed.' : 'This event was cancelled.';
  const state = q.isPending ? (spinner ? <LoadingSpinner /> : null)
    : q.isError && (q.error as { status?: number }).status === 404 ? <Message text="This event isn’t available." />
    : q.isError ? <Message text="Couldn’t load the event." retry={() => void q.refetch()} />
    : refusal ? <Message text={refusal} />
    : null;
  return { event: q.data && !refusal ? q.data : null, state, loading: q.isPending };
}

function Message({ text, retry }: { text: string; retry?: () => void }) {
  return (
    <div style={{ fontSize: 14, color: '#334155' }}>
      {text}{retry && <> <button type="button" onClick={retry} style={{ padding: 0, border: 'none', background: 'none', color: '#5a67d8', fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit', fontSize: 14 }}>Retry</button></>}
    </div>
  );
}

export function SetDateModal({ eventId, title, onClose }: { eventId: string; title: string; onClose: () => void }) {
  const { event, state } = useLoadedEvent(eventId);
  if (!event) return <FormModal title="Set date" subtitle={title} width={480} onClose={onClose}>{state}</FormModal>;
  return <SetDateForm event={event} onClose={onClose} />;
}

function SetDateForm({ event, onClose }: { event: ManagedEvent; onClose: () => void }) {
  const qc = useQueryClient();
  const { showToast } = useToast();
  const d = useEventDraft(event, 'setDate');
  const [busy, setBusy] = useState(false);
  // Save is on whenever the form is valid (user, 2026-12-03: "why cannot save") — with nothing changed it just closes:
  // nothing is sent and no "Date saved" for a save that did nothing.
  const changed = whenKey(d.input) !== whenKey(d.started ?? event);
  if (d.conflict && d.conflict.event.status !== 'PLANNING') return <TakenFirst title="Set date" conflict={d.conflict} onClose={onClose} />;
  const save = async () => {
    if (d.problem || !d.started) return;
    if (!changed) { onClose(); return; }
    setBusy(true);
    try {
      await editEvent(d.started.id, d.input, d.started.version);
      void invalidateSchoolEvents(qc);
      showToast('Date saved');
      onClose();
    } catch (e) { d.failed(e, 'Couldn’t save the date. Try again.'); }
    finally { setBusy(false); }
  };
  return (
    <FormModal title="Set date" subtitle={event.title} width={480} onClose={onClose}
      primary={{ label: busy ? 'Saving…' : 'Save', onClick: () => void save(), busy, disabled: !!d.problem, hint: d.problem?.text }}
      problemText={d.problem?.tone === 'missing' ? d.problem.text : null} problemTone="info">
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <ConflictNote d={d} />
        <WhenFields d={d} clash />
        <SaveError d={d} />
      </div>
    </FormModal>
  );
}

type Tab = 'basics' | 'details' | 'who';
/** Which tab holds each field — a problem marks its tab. */
const TAB_OF: Record<FormProblem['field'], Tab> = { title: 'basics', dates: 'basics', times: 'basics', place: 'basics', body: 'details', audience: 'who' };
const TAB_LABEL: Record<Tab, string> = { basics: 'Basics', details: 'Details', who: 'Who it’s for' };

/** The when, as one comparable value (a month, or the days, and the times). */
const whenKey = (w: { month: string | null; firstDay: string | null; lastDay: string | null; startMinute: number | null; endMinute: number | null }) =>
  JSON.stringify(w.month ? [w.month] : [w.firstDay || null, w.lastDay || null, w.startMinute ?? null, w.endMinute ?? null]);

/**
 * Before the form: while loading, the same title, tabs, buttons and height as the form, so it doesn't jump (design);
 * gone or refused, the reason with Close only.
 */
function TabsModalShell({ title, primaryLabel, state, loading, onClose }: { title: string; primaryLabel: string; state: React.ReactNode; loading: boolean; onClose: () => void }) {
  if (!loading) return <FormModal title={title} width={560} onClose={onClose}>{state}</FormModal>;
  const pane = <div style={{ minHeight: 360 }}>{state}</div>;
  return (
    <FormModal title={title} width={560} onClose={onClose} primary={{ label: primaryLabel, onClick: () => {}, disabled: true }}
      tabs={{ value: 'basics', onChange: () => {}, items: [{ key: 'basics', label: 'Basics', content: pane }, { key: 'details', label: 'Details', content: null }, { key: 'who', label: TAB_LABEL.who, content: null }] }} />
  );
}

/**
 * The whole event in three tabs — Basics (name, when, place, then times: what Confirm needs first), Details, Who it's
 * for — one Save for all (Confirm and Edit). A problem on another tab is said in words with a "Go to …" link; a failed
 * save goes back to Basics, where the 409 note sits.
 */
function EventTabsModal({ d, title, primary, notice, whenHint, tab, setTab, onClose }: {
  d: EventDraft; title: string; primary: FormModalPrimary; notice: React.ReactNode; whenHint?: string;
  tab: Tab; setTab: (t: Tab) => void; onClose: () => void;
}) {
  const problemTab = d.problem ? TAB_OF[d.problem.field] : null;
  const marked = (t: Tab) => problemTab === t && d.problem?.tone === 'wrong';
  const problemText = d.problem && (d.problem.tone === 'missing' || problemTab !== tab) ? (
    <span>{d.problem.text}{problemTab && problemTab !== tab && <> <button type="button" onClick={() => setTab(problemTab)} style={linkButton}>Go to {TAB_LABEL[problemTab]}</button></>}</span>
  ) : null;
  return (
    <FormModal title={title} width={560} onClose={onClose} notice={notice} primary={{ ...primary, disabled: !!d.problem, hint: d.problem?.text }}
      problemText={problemText} problemTone={d.problem?.tone === 'wrong' ? 'error' : 'info'}
      tabs={{
        value: tab, onChange: k => setTab(k as Tab),
        items: [
          {
            key: 'basics', label: TAB_LABEL.basics, problem: marked('basics'),
            content: (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                <ConflictNote d={d} />
                <NameField d={d} />
                <WhenFields d={d} clash times={false} hint={whenHint} />
                <PlaceField d={d} />
                <TimesField d={d} />
                <SaveError d={d} />
              </div>
            ),
          },
          {
            key: 'details', label: TAB_LABEL.details, problem: marked('details'),
            content: (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                <InChargeField d={d} />
                <DetailsField d={d} rows={5} />
                <PrivacyNote />
              </div>
            ),
          },
          { key: 'who', label: TAB_LABEL.who, problem: marked('who'), content: <AudienceBlock d={d} heading={false} /> },
        ],
      }} />
  );
}

const linkButton: React.CSSProperties = { padding: 0, border: 'none', background: 'none', color: '#5a67d8', fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit', fontSize: 12 };

/** Save or confirm, then close with a toast — a failure stays open, back on Basics with the reason. */
/** `unchanged`: nothing to send — Save just closes (no toast, no request). */
function useSubmit(d: EventDraft, send: () => Promise<void>, toast: string, fallback: string, onClose: () => void, setTab: (t: Tab) => void, unchanged = false) {
  const qc = useQueryClient();
  const { showToast } = useToast();
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    if (d.problem || !d.started) return;
    if (unchanged) { onClose(); return; }
    setBusy(true);
    try {
      await send();
      void invalidateSchoolEvents(qc);
      showToast(toast);
      onClose();
    } catch (e) { d.failed(e, fallback); setTab('basics'); }
    finally { setBusy(false); }
  };
  return { busy, submit };
}

export function ConfirmEventModal({ eventId, onClose }: { eventId: string; title?: string; onClose: () => void }) {
  const { event, state, loading } = useLoadedEvent(eventId);
  return event ? <ConfirmForm event={event} onClose={onClose} /> : <TabsModalShell title="Confirm event" primaryLabel="Confirm" state={state} loading={loading} onClose={onClose} />;
}

function ConfirmForm({ event, onClose }: { event: ManagedEvent; onClose: () => void }) {
  const d = useEventDraft(event, 'confirm');
  const [tab, setTab] = useState<Tab>('basics');
  const { busy, submit } = useSubmit(d, () => confirmEventWith(d.started!.id, d.input, d.started!.version), 'Event confirmed', 'Couldn’t confirm the event. Try again.', onClose, setTab);
  if (d.conflict && d.conflict.event.status !== 'PLANNING') return <TakenFirst title="Confirm event" conflict={d.conflict} onClose={onClose} />;
  // Beside the button: who's told now and the reminders still to come (what the old Confirm dialog said).
  const count = d.canCheck ? d.check.data?.audienceCount ?? null : null;
  const reminders = d.input.firstDay && !d.byMonth ? remindersLeftLabel(d.input.firstDay, d.today) : null;
  const notice = d.canCheck && d.check.isError
    ? <>Couldn’t count staff. <button type="button" onClick={() => void d.check.refetch()} style={linkButton}>Retry</button></>
    : count === null ? null
    : <>
      <FontAwesomeIcon icon={faBell} style={{ color: '#64748b', marginRight: 6 }} />
      {count === 0 ? 'No staff match yet, so nobody is told.'
        : <><strong style={{ color: '#334155' }}>{count} staff {count === 1 ? 'is' : 'are'} told now.</strong>{reminders ? <span style={{ color: '#64748b' }}> {reminders[0].toUpperCase()}{reminders.slice(1)}.</span> : ''}</>}
    </>;
  return (
    <EventTabsModal d={d} title="Confirm event" tab={tab} setTab={setTab} onClose={onClose} notice={notice}
      primary={{ label: busy ? 'Confirming…' : 'Confirm', onClick: () => void submit(), busy }}
      whenHint={event.month && !d.f.firstDay ? `Planned for ${monthLabel(event.month, d.today)}.` : undefined} />
  );
}

export function EditEventModal({ eventId, onClose }: { eventId: string; onClose: () => void }) {
  const { event, state, loading } = useLoadedEvent(eventId, 'editable');
  return event ? <EditForm event={event} onClose={onClose} /> : <TabsModalShell title="Edit event" primaryLabel="Save" state={state} loading={loading} onClose={onClose} />;
}

function EditForm({ event, onClose }: { event: ManagedEvent; onClose: () => void }) {
  // A pop-up: after a 409 it keeps only what this person changed — tabs never opened count as unseen (review).
  const d = useEventDraft(event, 'edit', { popup: true });
  const { isMobile } = useIsMobile();
  const [tab, setTab] = useState<Tab>('basics');
  const { busy, submit } = useSubmit(d, () => editEvent(d.started!.id, d.input, d.started!.version), d.whenChanged ? 'Saved — staff told' : 'Saved', 'Couldn’t save the event. Try again.', onClose, setTab, !d.dirty);
  // Confirmed or cancelled meanwhile: what this form was for has changed under it — say so (Close only).
  if (d.conflict && d.conflict.event.status !== event.status) return <TakenFirst title="Edit event" conflict={d.conflict} onClose={onClose} />;
  // Beside the button: on a Confirmed event, who a save tells (BR-EV-13, 15) — said before, never after; one line.
  const told = d.check.data?.audienceCount ?? d.started?.audienceCount ?? 0;
  const notice = !(d.whenChanged || d.audienceChanged) || d.problem ? null : <>
    <FontAwesomeIcon icon={faBell} style={{ color: '#b45309', marginRight: 6 }} />
    <strong style={{ color: '#334155' }}>{d.whenChanged
      ? (told ? `${told} staff are told about the change.` : 'No staff match, so nobody is told.')
      : 'Anyone new to the audience is told it’s on.'}</strong>
  </>;
  // The phone sheet's title bar has room for one short word; the strip under it says who's told.
  const label = busy ? 'Saving…' : d.whenChanged && !isMobile ? 'Save and tell staff' : 'Save';
  return (
    <EventTabsModal d={d} title="Edit event" tab={tab} setTab={setTab} onClose={onClose} notice={notice}
      primary={{ label, onClick: () => void submit(), busy }} />
  );
}

/** Someone else confirmed (or cancelled) it first — nothing left to do here (Close only). */
function TakenFirst({ title, conflict, onClose }: { title: string; conflict: EventConflict; onClose: () => void }) {
  const what = conflict.event.status === 'CONFIRMED' ? 'confirmed' : 'cancelled';
  return (
    <FormModal title={title} width={480} onClose={onClose}>
      <div style={{ fontSize: 14, color: '#334155' }}>{conflict.updatedByName ?? 'Someone'} {what} this event on {dateTimeLabel(conflict.updatedAt)}.</div>
    </FormModal>
  );
}
