import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faCheck, faChevronLeft, faCircleExclamation, faCircleInfo, faTriangleExclamation, faUser, faXmark,
} from '@fortawesome/free-solid-svg-icons';
import { faWhatsapp } from '@fortawesome/free-brands-svg-icons';
import {
  completeStaffOnboarding, fetchStaffOnboardingPage, markAllOnboardingDone, staffOnboardingKeys, tickHrTask, tickOwnTask,
  updateOnboardingSteps, type DatedTask, type OnboardingList, type StaffOnboardingPageData,
} from '../../api/staffOnboarding.js';
import { ApiError } from '../../api/client.js';
import PeriodList from '../../components/onboarding/PeriodList.js';
import RowMenu, { type RowMenuEntry } from '../../components/common/RowMenu.js';
import ConfirmDialog from '../../components/common/ConfirmDialog.js';
import LoadingSpinner from '../../components/common/LoadingSpinner.js';
import { useToast } from '../../components/common/Toast.js';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import { useDelayedFlag } from '../../hooks/useDelayedFlag.js';
import { useGoBack } from '../../hooks/useGoBack.js';
import { whatsappSendUrl } from '../../utils/whatsapp.js';
import { firstNameOf } from '../hr/points/pointsHrUi.js';
import { currentPeriodLabel, isUnderway, leftToComplete, shortDay, updateLine } from './periods.js';

// HR → Staff onboarding → one person (FB-109; ADR 0043; UI-CONVENTIONS §5 "Staff onboarding" → "HR's page for one
// person"): both lists by period, HR's and their own under small headings inside each. A tick saves that one task; a 409
// (the steps changed, or they finished / left meanwhile) loads the latest page. Complete onboarding only once both
// lists are done (BR-ONB-31 to 34); no confirmation.

const C = {
  strong: '#0f172a', text: '#334155', muted: '#64748b', border: '#e2e8f0', bg: '#f8fafc', band: '#f1f5f9',
  accent: '#4f5bd5', red: '#b91c1c', amber: '#b45309',
};
const LIST_NAME: Record<OnboardingList, string> = { hr: 'HR tasks', own: 'Their own tasks' };

type Dialog = { kind: 'markAll'; list: OnboardingList } | { kind: 'update' } | null;

/** A tick, put into the page's copy so the counts and Complete follow it; nothing moves (the order is the page's). */
function withTick(d: StaffOnboardingPageData, t: DatedTask, done: boolean): StaffOnboardingPageData {
  let delta = 0;
  const groups = d.groups.map(g => ({
    ...g,
    tasks: g.tasks.map(x => {
      if (x.list !== t.list || x.index !== t.index || x.done === done) return x;
      delta = done ? 1 : -1;
      return { ...x, done, overdue: !done && !!g.due && g.due < d.today };
    }),
  }));
  const tasks = groups.flatMap(g => g.tasks);
  const overdue = (list: OnboardingList) => tasks.filter(x => x.list === list && x.overdue).length;
  return {
    ...d, groups,
    summary: {
      ...d.summary,
      done: { ...d.summary.done, [t.list]: d.summary.done[t.list] + delta },
      overdue: { hr: overdue('hr'), own: overdue('own') },
    },
  };
}

/** The unticked tasks on one list, and how many of those aren't due yet (their period starts after today). */
function leftOn(d: StaffOnboardingPageData, list: OnboardingList) {
  const left = d.groups.flatMap(g => g.tasks.filter(t => t.list === list && !t.done).map(() => g));
  return { left: left.length, early: left.filter(g => !!g.start && g.start > d.today).length };
}

const noRetryOnAnswer = (count: number, e: unknown) => !(e instanceof ApiError && (e.status === 403 || e.status === 404)) && count < 3;

export default function StaffOnboardingPersonPage() {
  const { teacherId = '' } = useParams();
  const { isMobile } = useIsMobile();
  const navigate = useNavigate();
  const goBack = useGoBack('/hr/onboarding');
  const qc = useQueryClient();
  const { showToast } = useToast();
  const key = staffOnboardingKeys.person(teacherId);
  const page = useQuery({
    queryKey: key, queryFn: () => fetchStaffOnboardingPage(teacherId), enabled: !!teacherId,
    retry: noRetryOnAnswer, refetchOnWindowFocus: false,
  });
  const slow = useDelayedFlag(page.isPending);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [busy, setBusy] = useState(false);
  const [completing, setCompleting] = useState(false);
  const [completeError, setCompleteError] = useState<string | null>(null);
  const [stepsChanged, setStepsChanged] = useState(false);
  const changedBand = useRef<HTMLDivElement>(null);
  useEffect(() => { if (stepsChanged) changedBand.current?.focus(); }, [stepsChanged]);

  const d = page.data;
  const name = d?.teacher.name ?? '';
  const who = name ? firstNameOf(name) : '';

  const others = () => {
    // Exact: ['staff-onboarding'] is also the start of this page's own key, which must not refetch and re-sort under a tick.
    void qc.invalidateQueries({ queryKey: staffOnboardingKeys.list, exact: true });
    void qc.invalidateQueries({ queryKey: staffOnboardingKeys.mine(teacherId) });
  };
  const reload = () => { setStepsChanged(true); void page.refetch(); others(); };

  const onTick = async (t: DatedTask, done: boolean) => {
    if (!d) return;
    const body = { index: t.index, done, stepsKey: d.stepsKey[t.list] };
    await (t.list === 'hr' ? tickHrTask(teacherId, body) : tickOwnTask(teacherId, body));
    qc.setQueryData<StaffOnboardingPageData>(key, old => (old ? withTick(old, t, done) : old));
    others();
  };

  /** Mark all and Update steps: save, then load the page afresh (the order may change — the person asked for it). */
  const runAndReload = async (run: () => Promise<unknown>, toast: string) => {
    setBusy(true);
    try {
      await run();
      setDialog(null);
      setStepsChanged(false);
      showToast(toast);
      await page.refetch();
      others();
    } catch (e) {
      showToast(e instanceof ApiError ? e.message : 'Couldn’t save that. Try again.', 'error');
      if (needsPageReload(e)) { setDialog(null); void page.refetch(); }
    } finally {
      setBusy(false);
    }
  };

  const complete = async () => {
    setCompleting(true);
    setCompleteError(null);
    try {
      await completeStaffOnboarding(teacherId);
      others();
      void qc.invalidateQueries({ queryKey: ['planner-teachers'] });
      showToast('Onboarding complete');
      goBack();
    } catch (e) {
      setCompleteError(e instanceof ApiError ? e.message : 'Couldn’t complete onboarding. Try again.');
      if (needsPageReload(e)) void page.refetch();
    } finally {
      setCompleting(false);
    }
  };

  const backLink = (
    <button type="button" onClick={goBack} style={{
      display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: isMobile ? 44 : 28, padding: 0, border: 'none', background: 'none',
      color: isMobile ? '#475569' : C.muted, fontSize: isMobile ? 15 : 13, fontWeight: isMobile ? 600 : 500, fontFamily: 'inherit', cursor: 'pointer',
    }}>
      <FontAwesomeIcon icon={faChevronLeft} style={{ fontSize: 11 }} />Staff onboarding
    </button>
  );
  const frame = (children: React.ReactNode) => (
    <div style={{ padding: isMobile ? '12px 16px 40px' : '24px 32px 48px', minHeight: '100vh', background: C.bg }}>
      <div style={{ maxWidth: 860, margin: '0 auto' }}>{backLink}{children}</div>
    </div>
  );
  const message = (title: string, action: { label: string; onClick: () => void }) => frame(
    <Card style={{ marginTop: 16 }}>
      <div style={{ padding: 24, textAlign: 'center' }}>
        <p style={{ margin: 0, fontSize: 13, fontWeight: 600, color: C.text }}>{title}</p>
        <button type="button" onClick={action.onClick} style={{
          marginTop: 8, minHeight: isMobile ? 44 : 32, padding: '0 8px', border: 'none', background: 'none', color: C.accent,
          fontSize: 13, fontWeight: 700, fontFamily: 'inherit', cursor: 'pointer',
        }}>{action.label}</button>
      </div>
    </Card>,
  );

  const status = page.error instanceof ApiError ? page.error.status : null;
  if (status === 404) return message('This person isn’t on the staff list.', { label: 'Back to Staff onboarding', onClick: goBack });
  if (page.isError && !d) return message('Couldn’t load this onboarding.', { label: 'Retry', onClick: () => void page.refetch() });
  if (!d) {
    return frame(
      <Card style={{ marginTop: 16, minHeight: 200, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        {slow && <LoadingSpinner inline />}
      </Card>,
    );
  }
  if (d.status === 'completed') return message(`${who}’s onboarding is complete.`, { label: 'Back to Staff onboarding', onClick: goBack });
  if (d.status === 'left') return message(`${who} is no longer onboarding.`, { label: 'Back to Staff onboarding', onClick: goBack });

  const { summary } = d;
  const period = summary.period;
  const meta = [
    d.teacher.positionName,
    isUnderway(period) ? `${currentPeriodLabel(period)} · Started ${shortDay(d.dayOne)}` : currentPeriodLabel(period),
  ].filter(Boolean).join(' · ');
  const notReady = leftToComplete(summary);
  const hrEmpty = summary.total.hr === 0;
  const hr = leftOn(d, 'hr');
  const own = leftOn(d, 'own');

  // "Update to latest steps": the lists that differ from Settings. An empty HR list is offered on its own, above.
  const differing = (['hr', 'own'] as const).filter(l => d.update[l] && !(l === 'hr' && hrEmpty));
  const overdueAfter = differing.reduce((n, l) => n + (d.update[l]?.overdue ?? 0), 0);

  const markAllOff = (list: OnboardingList): string | null => {
    if (list === 'hr') return hrEmpty ? 'No HR tasks yet.' : hr.left === 0 ? 'All HR tasks are done.' : null;
    return summary.total.own === 0 ? `${who} has no tasks of their own.` : own.left === 0 ? `${who}’s own tasks are all done.` : null;
  };
  const menu: RowMenuEntry[] = [
    { icon: faUser, label: 'Open staff record', onClick: () => navigate(`/teachers/${teacherId}`) },
    {
      icon: faWhatsapp, label: `WhatsApp ${who}`, disabledReason: d.teacher.phone ? null : 'No phone number on their record.',
      onClick: () => { if (d.teacher.phone) window.open(whatsappSendUrl(d.teacher.phone), '_blank', 'noopener'); },
    },
    'separator',
    { icon: faCheck, label: 'Mark all HR tasks done…', disabledReason: markAllOff('hr'), onClick: () => setDialog({ kind: 'markAll', list: 'hr' }) },
    { icon: faCheck, label: 'Mark all their own tasks done…', disabledReason: markAllOff('own'), onClick: () => setDialog({ kind: 'markAll', list: 'own' }) },
  ];

  const completeButton = (
    <button type="button" aria-disabled={notReady || completing ? true : undefined} aria-describedby="complete-why"
      onClick={() => { if (!notReady && !completing) void complete(); }}
      style={{
        flex: isMobile ? 1 : undefined, minHeight: isMobile ? 44 : 36, padding: '0 16px', borderRadius: 8, border: 'none',
        background: notReady ? C.band : C.accent, color: notReady ? C.muted : '#fff', fontSize: 13, fontWeight: 700,
        fontFamily: 'inherit', cursor: notReady || completing ? 'default' : 'pointer', whiteSpace: 'nowrap',
      }}>
      {completing ? 'Completing…' : 'Complete onboarding'}
    </button>
  );
  const why = completeError
    ? <p id="complete-why" role="alert" style={{ margin: '8px 0 0', fontSize: 12, color: C.red }}><FontAwesomeIcon icon={faCircleExclamation} style={{ marginRight: 6 }} />{completeError}</p>
    : notReady
      ? <p id="complete-why" style={{ margin: '8px 0 0', fontSize: 12, color: C.muted }}><FontAwesomeIcon icon={faCircleInfo} style={{ marginRight: 6 }} />{notReady}</p>
      : null;

  const markAll = dialog?.kind === 'markAll' ? dialog.list : null;
  const markAllCounts = markAll === 'hr' ? hr : own;

  return frame(
    <>
      <div style={{ display: 'flex', alignItems: isMobile ? 'flex-start' : 'center', gap: 12, marginTop: 8, flexWrap: 'wrap' }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <h1 style={{ margin: 0, fontSize: isMobile ? 20 : 24, fontWeight: 800, color: C.strong }}>{name}</h1>
          {meta && <p style={{ margin: '4px 0 0', fontSize: 13, color: C.muted }}>{meta}</p>}
        </div>
        {!isMobile && <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}><RowMenu label={`Actions for ${name}`} items={menu} />{completeButton}</div>}
      </div>
      {isMobile && <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 12 }}>{completeButton}<RowMenu label={`Actions for ${name}`} items={menu} /></div>}
      {why}

      {hrEmpty && (
        <div style={{ marginTop: 16, display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <p style={{ margin: 0, fontSize: 13, fontWeight: 600, color: C.text }}>No HR tasks yet.</p>
          {d.update.hr ? (
            <OutlineButton busy={busy} onClick={() => void runAndReload(() => updateOnboardingSteps(teacherId, d.summary.total.own === 0 && d.update.own ? ['hr', 'own'] : ['hr']), 'Steps added')} mobile={isMobile}>
              {busy ? 'Adding…' : 'Add steps from Settings'}
            </OutlineButton>
          ) : (
            <>
              <OutlineButton off mobile={isMobile} describedBy="no-hr-steps">Add steps from Settings</OutlineButton>
              <p id="no-hr-steps" style={{ margin: 0, fontSize: 12, color: C.muted, flexBasis: '100%' }}>
                There are no HR steps in Settings yet. <Link to="/settings/staff-onboarding" style={{ color: C.accent, fontWeight: 600 }}>Add them ›</Link>
              </p>
            </>
          )}
        </div>
      )}

      {differing.length > 0 && (
        <Band style={{ marginTop: 16 }}>
          <span style={{ flex: 1, minWidth: 200 }}>The steps in Settings have changed since {who}’s list was made.</span>
          <OutlineButton onClick={() => setDialog({ kind: 'update' })} mobile={isMobile}>Update to latest steps</OutlineButton>
        </Band>
      )}

      {stepsChanged && (
        <div ref={changedBand} tabIndex={-1} role="status" style={{ outline: 'none' }}>
          <Band style={{ marginTop: 16 }}>
            <span style={{ flex: 1 }}>These steps have changed. Check your last tick.</span>
            <button type="button" aria-label="Dismiss" title="Dismiss" onClick={() => setStepsChanged(false)} style={{
              width: isMobile ? 44 : 28, height: isMobile ? 44 : 28, border: 'none', background: 'none', color: C.muted, cursor: 'pointer', flexShrink: 0,
            }}><FontAwesomeIcon icon={faXmark} /></button>
          </Band>
        </div>
      )}

      <div style={{ marginTop: 16 }}>
        {d.groups.length > 0
          ? <PeriodList groups={d.groups} today={d.today} accent={C.accent} listHeadings onTick={onTick} onReload={reload} />
          : !hrEmpty && <Card><p style={{ margin: 0, padding: 24, textAlign: 'center', fontSize: 13, color: C.muted }}>No onboarding tasks.</p></Card>}
      </div>

      {markAll && (
        <ConfirmDialog
          title={markAll === 'hr' ? 'Mark all HR tasks done?' : `Mark all of ${who}’s own tasks done?`}
          message={[
            markAll === 'hr'
              ? `This ticks ${markAllCounts.left} of HR’s ${markAllCounts.left === 1 ? 'task' : 'tasks'} for ${who}.`
              : `This ticks ${markAllCounts.left} ${markAllCounts.left === 1 ? 'task' : 'tasks'} on ${who}’s own list.`,
            markAllCounts.early ? `${markAllCounts.early} ${markAllCounts.early === 1 ? 'isn’t' : 'aren’t'} due yet.` : null,
          ].filter(Boolean).join(' ')}
          confirmLabel="Mark all done" loading={busy} loadingLabel="Saving…"
          onConfirm={() => void runAndReload(() => markAllOnboardingDone(teacherId, markAll), 'Tasks ticked')}
          onCancel={() => setDialog(null)}
        />
      )}
      {dialog?.kind === 'update' && (
        <ConfirmDialog
          title="Update to the latest steps?"
          message={
            <>
              {differing.map(l => <p key={l} style={{ margin: '0 0 4px' }}>{updateLine(LIST_NAME[l], d.update[l]!)}</p>)}
              <p style={{ margin: '0 0 4px' }}>Ticks stay on steps that still match.</p>
              {overdueAfter > 0 && (
                <p style={{ margin: 0, color: C.amber }}>
                  <FontAwesomeIcon icon={faTriangleExclamation} style={{ marginRight: 6 }} />
                  {overdueAfter} {overdueAfter === 1 ? 'task' : 'tasks'} will be overdue straight away.
                </p>
              )}
            </>
          }
          confirmLabel="Update steps" loading={busy} loadingLabel="Updating…"
          onConfirm={() => void runAndReload(() => updateOnboardingSteps(teacherId, [...differing]), 'Steps updated')}
          onCancel={() => setDialog(null)}
        />
      )}
    </>,
  );
}

/** The steps changed, or they finished / left meanwhile: the page is out of date. */
const needsPageReload = (e: unknown) => e instanceof ApiError && e.status === 409;

function Card({ children, style }: { children: React.ReactNode; style?: React.CSSProperties }) {
  return <div style={{ background: '#fff', border: `1px solid ${C.border}`, borderRadius: 12, overflow: 'hidden', ...style }}>{children}</div>;
}

function Band({ children, style }: { children: React.ReactNode; style?: React.CSSProperties }) {
  return (
    <div style={{
      display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', padding: '8px 16px', borderRadius: 10,
      background: C.band, fontSize: 13, color: C.text, ...style,
    }}>
      <FontAwesomeIcon icon={faCircleInfo} style={{ color: C.muted }} />
      {children}
    </div>
  );
}

function OutlineButton({ children, onClick, off = false, busy = false, mobile, describedBy }: {
  children: React.ReactNode; onClick?: () => void; off?: boolean; busy?: boolean; mobile: boolean; describedBy?: string;
}) {
  const inert = off || busy;
  return (
    <button type="button" aria-disabled={inert ? true : undefined} aria-describedby={describedBy}
      onClick={() => { if (!inert) onClick?.(); }}
      style={{
        minHeight: mobile ? 44 : 32, padding: '0 12px', borderRadius: 8, border: `1px solid ${C.border}`, background: '#fff',
        color: off ? C.muted : C.text, fontSize: 13, fontWeight: 600, fontFamily: 'inherit', cursor: inert ? 'default' : 'pointer', whiteSpace: 'nowrap',
      }}>
      {children}
    </button>
  );
}
