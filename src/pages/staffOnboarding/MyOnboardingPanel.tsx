import { useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCircleCheck, faCircleInfo, faClipboardCheck, faXmark } from '@fortawesome/free-solid-svg-icons';
import {
  fetchMyOnboardingPage, staffOnboardingKeys, tickOwnTask, type DatedTask, type MyOnboardingPageData,
} from '../../api/staffOnboarding.js';
import PeriodCards from '../../components/onboarding/PeriodCards.js';
import { LoadState, RC, ViewOnlyBand, useRewardsViewer } from '../rewards/rewardsUi.js';
import { viewedStaffId } from '../../utils/staffAppWindow.js';
import { showsOnboarding } from '../teacherHome/myTraining.js';
import { useFailedLoad } from '../../hooks/useFailedLoad.js';
import { fullDay } from './periods.js';

// My training → Onboarding (FB-109; ADR 0043; UI-CONVENTIONS §5 "My onboarding"): the joiner's own tasks by period. Never
// an HR task, "Mark all done" or "Complete onboarding" — HR completes it. HR (in scope) may open it and tick for them —
// selfOrTeam() on the server. My training shows this segment only while they're onboarding with tasks of their own.

const VIOLET = '#7c3aed';
const TRACK = '#ede9fe';

/** The query options My training and Home's card share, so the three read one cached copy. */
export const myOnboardingQuery = (teacherId: string) => ({
  queryKey: staffOnboardingKeys.mine(teacherId), queryFn: () => fetchMyOnboardingPage(teacherId), enabled: !!teacherId,
  retry: false,
  // The order is settled when the page opens: a refetch on focus would move rows under the finger.
  refetchOnWindowFocus: false,
});

export default function MyOnboardingPanel({ teacherId }: { teacherId: string }) {
  const { isOwner, preview } = useRewardsViewer(teacherId);
  const qc = useQueryClient();
  const q = useQuery(myOnboardingQuery(teacherId));
  const load = useFailedLoad(q);
  const [changed, setChanged] = useState(false);
  // Ticks this visit, so the line and bar follow them before the next load.
  const [ticked, setTicked] = useState<Map<string, boolean>>(new Map());
  // Reset only when the steps change: patching the cache after one tick must not drop another still saving.
  useEffect(() => { setTicked(new Map()); }, [q.data?.stepsKey]);

  const onTick = async (t: DatedTask, done: boolean) => {
    if (!q.data) return;
    setTicked(m => new Map(m).set(`${t.index}`, done));
    try {
      await tickOwnTask(teacherId, { index: t.index, done, stepsKey: q.data.stepsKey });
    } catch (e) {
      setTicked(m => { const n = new Map(m); n.delete(`${t.index}`); return n; });
      throw e;
    }
    // The tick into the cached copy too (same order, so nothing moves): switching segment and back keeps it.
    qc.setQueryData<MyOnboardingPageData>(staffOnboardingKeys.mine(teacherId), d => d && {
      ...d, groups: d.groups.map(g => ({ ...g, tasks: g.tasks.map(x => (x.index === t.index ? { ...x, done } : x)) })),
    });
    qc.invalidateQueries({ queryKey: staffOnboardingKeys.list, exact: true });
    qc.invalidateQueries({ queryKey: staffOnboardingKeys.person(teacherId) });
    // Stale for the Home card, without refetching (and re-sorting) this list.
    qc.invalidateQueries({ queryKey: staffOnboardingKeys.mine(teacherId), refetchType: 'none' });
  };
  const onReload = () => { setChanged(true); q.refetch(); };

  const band = !isOwner && (
    <ViewOnlyBand name={q.data?.name} preview={preview}
      text={`This is ${q.data?.name ? `${q.data.name}’s` : 'their'} onboarding. Ticks you make here are saved for them.`} />
  );
  if (!q.data) {
    return <>{band}<LoadState loading={q.isLoading} error={load.failed} busy={load.retrying} onRetry={load.retry} what={isOwner ? 'your onboarding' : 'their onboarding'} /></>;
  }
  // Finished, left or no tasks of their own: My training drops the segment, so there's nothing to say here.
  if (!showsOnboarding(q.data)) return null;
  return (
    <>
      {band}
      {changed && <ChangedBand onClose={() => setChanged(false)} />}
      <Progress data={q.data} ticked={ticked} />
      <div style={{ marginTop: 24 }}>
        <PeriodCards groups={q.data.groups} today={q.data.today} onTick={onTick} onReload={onReload}
          readOnly={!!viewedStaffId() /* View Staff App: their list as they see it, nothing ticked (ADR 0067) */} />
      </div>
    </>
  );
}

/** A card: "4 of 6 tasks complete", the percentage and a bar (user's mock-up, 2026-12-30); ahead of the start, "You start on
 * 4 January 2027" under it; all done: the green band. */
function Progress({ data, ticked }: { data: MyOnboardingPageData; ticked: Map<string, boolean> }) {
  const tasks = data.groups.flatMap(g => g.tasks);
  const done = tasks.filter(t => ticked.get(`${t.index}`) ?? t.done).length;
  const total = tasks.length;
  const allDone = done === total;
  const band = useRef<HTMLDivElement>(null);
  const wasAllDone = useRef(allDone);
  useEffect(() => {
    // Only the tick that finishes the list scrolls up to the band — not a visit to an already-finished list.
    if (allDone && !wasAllDone.current) {
      const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      band.current?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' });
    }
    wasAllDone.current = allDone;
  }, [allDone]);

  if (allDone) {
    return (
      <div ref={band} role="status" style={{
        display: 'flex', alignItems: 'flex-start', gap: 10, padding: '12px 16px', borderRadius: 12,
        background: '#ecfdf5', color: RC.green, fontSize: 15, fontWeight: 600, lineHeight: 1.45,
      }}>
        <FontAwesomeIcon icon={faCircleCheck} style={{ marginTop: 3 }} />
        <span>All done. HR will complete your onboarding.</span>
      </div>
    );
  }
  const pct = Math.round((done / total) * 100);
  return (
    <div style={{
      display: 'flex', alignItems: 'center', gap: 14, padding: 16, borderRadius: 18, background: '#fff',
      border: '1px solid #eceef2', boxShadow: '0 1px 2px rgba(15,23,42,0.04)',
    }}>
      <span aria-hidden style={{ width: 48, height: 48, borderRadius: 14, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#f5f3ff', color: VIOLET, fontSize: 22 }}>
        <FontAwesomeIcon icon={faClipboardCheck} />
      </span>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
          <span style={{ flex: 1, minWidth: 0, fontSize: 16, fontWeight: 800, color: '#0f172a' }}>{done} of {total} tasks complete</span>
          <span style={{ fontSize: 20, fontWeight: 800, color: VIOLET, fontVariantNumeric: 'tabular-nums' }}>{pct}%</span>
        </div>
        {!data.started && <div style={{ marginTop: 2, fontSize: 13, color: RC.muted }}>You start on {fullDay(data.dayOne)}</div>}
        {/* The words above say the same; the bar is only a picture of them. */}
        <div aria-hidden style={{ height: 8, borderRadius: 999, background: TRACK, marginTop: 10, overflow: 'hidden' }}>
          <div style={{ width: `${pct}%`, height: '100%', borderRadius: 999, background: VIOLET, transition: 'width 350ms cubic-bezier(.2,.8,.2,1)' }} />
        </div>
      </div>
    </div>
  );
}

/** The steps changed while the page was open: the latest list has loaded (UI-CONVENTIONS §5 "Ticking"). */
function ChangedBand({ onClose }: { onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { ref.current?.focus(); ref.current?.scrollIntoView({ block: 'nearest' }); }, []);
  return (
    <div ref={ref} tabIndex={-1} role="status" style={{
      display: 'flex', alignItems: 'center', gap: 10, padding: '4px 4px 4px 16px', marginBottom: 16, borderRadius: 12,
      background: '#f1f5f9', color: RC.sub, fontSize: 13, lineHeight: 1.45, outline: 'none',
    }}>
      <FontAwesomeIcon icon={faCircleInfo} style={{ color: RC.muted }} />
      <span style={{ flex: 1, padding: '8px 0' }}>These steps have changed. Check your last tick.</span>
      <button type="button" aria-label="Dismiss" onClick={onClose} style={{
        width: 44, height: 44, border: 'none', background: 'none', color: RC.muted, cursor: 'pointer', fontSize: 14,
      }}>
        <FontAwesomeIcon icon={faXmark} />
      </button>
    </div>
  );
}
