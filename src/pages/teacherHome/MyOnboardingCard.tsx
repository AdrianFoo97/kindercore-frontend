import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCircleExclamation } from '@fortawesome/free-solid-svg-icons';
import { staffOnboardingKeys, tickOwnTask, type DatedTask } from '../../api/staffOnboarding.js';
import { viewedStaffId } from '../../utils/staffAppWindow.js';
import { needsReload } from '../../components/onboarding/PeriodList.js';
import ChecklistLinkButton from '../../components/onboarding/ChecklistLinkButton.js';
import ChecklistStepInfo from '../../components/onboarding/ChecklistStepInfo.js';
import { useToast } from '../../components/common/Toast.js';
import { homeCardTasks } from '../staffOnboarding/periods.js';
import { myOnboardingQuery } from '../staffOnboarding/MyOnboardingPanel.js';

// Teacher Home → "My onboarding" (FB-109; UI-CONVENTIONS §5 "Home card"): only what's due now and unticked when Home
// opened, earliest due first, Any time last; the rest is "N more later" on My training → Onboarding. A tick saves that one task; a
// ticked row stays, ticked, until Home is opened again. Not loaded, no tasks, or complete: no card (most staff have none).

const C = {
  border: '#eceef2', hairline: '#eef0f3', text: '#334155', muted: '#64748b', red: '#b91c1c', accent: '#7c3aed',
};

export function MyOnboardingCard({ teacherId, sectionLabelStyle }: { teacherId: string; sectionLabelStyle: React.CSSProperties }) {
  const qc = useQueryClient();
  const { showToast } = useToast();
  // What the card lists is settled when Home opens (no refetch on focus); the same copy My training reads.
  const { data } = useQuery(myOnboardingQuery(teacherId));
  const [ticked, setTicked] = useState<Map<number, boolean>>(new Map());
  const [gone, setGone] = useState(false);
  const pending = useRef(new Set<number>());
  const [failed, setFailed] = useState<Set<number>>(new Set());
  useEffect(() => { setTicked(new Map()); }, [data]);

  // Which rows show, and the "more later" count, as of this load.
  const view = useMemo(() => (data ? homeCardTasks(data) : null), [data]);

  if (!data || !view || gone || data.status !== 'onboarding') return null;
  const all = data.groups.flatMap(g => g.tasks);
  if (all.length === 0) return null;
  const doneOf = (t: DatedTask) => ticked.get(t.index) ?? t.done;
  if (all.every(t => t.done)) return null;

  const tick = async (t: DatedTask, done: boolean) => {
    if (pending.current.has(t.index)) return; // a second press waits for the answer
    pending.current.add(t.index);
    const next = new Map(ticked).set(t.index, done);
    setTicked(next);
    setFailed(s => { const n = new Set(s); n.delete(t.index); return n; });
    try {
      await tickOwnTask(teacherId, { index: t.index, done, stepsKey: data.stepsKey });
      qc.invalidateQueries({ queryKey: staffOnboardingKeys.list, exact: true });
      qc.invalidateQueries({ queryKey: staffOnboardingKeys.person(teacherId) });
      // Stale for My training, without refetching (and re-sorting) this card.
      qc.invalidateQueries({ queryKey: staffOnboardingKeys.mine(teacherId), refetchType: 'none' });
      // The last task of all: the card goes.
      if (all.every(x => next.get(x.index) ?? x.done)) { setGone(true); showToast('All tasks done'); }
    } catch (e) {
      setTicked(m => { const n = new Map(m); n.delete(t.index); return n; });
      // The steps changed (or onboarding finished): load the latest, quietly. Anything else: the tick just goes back.
      if (needsReload(e)) qc.invalidateQueries({ queryKey: staffOnboardingKeys.mine(teacherId) });
      else setFailed(s => new Set(s).add(t.index));
    } finally {
      pending.current.delete(t.index);
    }
  };

  // View Staff App: their card as they see it, nothing ticked (ADR 0067).
  const readOnly = !!viewedStaffId();
  const moreLater = view.laterCount > 0 ? `${view.laterCount} more later` : null;

  return (
    <section aria-labelledby="home-onboarding" style={{ marginBottom: 24 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <h2 id="home-onboarding" style={{ ...sectionLabelStyle, margin: '0 2px' }}>My onboarding</h2>
        <Link to={`/teachers/${teacherId}/my-training?tab=onboarding`} style={{
          minHeight: 44, display: 'inline-flex', alignItems: 'center', padding: '0 8px', marginRight: -8,
          fontSize: 13, fontWeight: 700, color: C.accent, textDecoration: 'none',
        }}>
          See all
        </Link>
      </div>
      <div style={{ background: '#fff', border: `1px solid ${C.border}`, borderRadius: 18, padding: '4px 16px' }}>
        {view.rows.length === 0 ? (
          <div style={{ padding: '12px 0' }}>
            <p style={{ margin: 0, fontSize: 15, color: C.text }}>
              {data.started ? 'Nothing due now.' : `Nothing due yet. You start on ${view.startsOn}.`}
            </p>
            {moreLater && data.started && <p style={{ margin: '4px 0 0', fontSize: 13, color: C.muted }}>{moreLater}</p>}
          </div>
        ) : (
          <>
            {view.rows.map((r, i) => {
              const done = doneOf(r.task);
              return (
                <div key={`${r.task.index}-${r.task.task}`} style={{ padding: '4px 0', borderTop: i ? `1px solid ${C.hairline}` : 'none' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <label style={{ display: 'flex', alignItems: 'flex-start', gap: 12, flex: 1, minWidth: 0, minHeight: 48, padding: '12px 0', cursor: readOnly ? 'default' : 'pointer' }}>
                      <input type="checkbox" checked={done} disabled={readOnly} onChange={e => tick(r.task, e.target.checked)}
                        aria-label={r.overdue ? `${r.task.task}, overdue, ${r.dueLong}` : undefined}
                        style={{ width: 24, height: 24, margin: 0, flexShrink: 0, accentColor: C.accent, cursor: readOnly ? 'default' : 'pointer' }} />
                      <span style={{ minWidth: 0 }}>
                        <span style={{ display: 'block', fontSize: 15, color: done ? C.muted : C.text, lineHeight: 1.4 }}>{r.task.task}</span>
                        {r.dueLine && (
                          <span style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 2, fontSize: 12, color: r.overdue ? C.red : C.muted }}>
                            {r.overdue && <FontAwesomeIcon icon={faCircleExclamation} />}
                            {r.dueLine}
                          </span>
                        )}
                      </span>
                    </label>
                    {r.task.description && <ChecklistStepInfo text={r.task.description} size="lg" />}
                  </div>
                  {failed.has(r.task.index) && (
                    <div role="alert" style={{ paddingLeft: 36, paddingBottom: 4, display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', fontSize: 12, color: C.red }}>
                      <FontAwesomeIcon icon={faCircleExclamation} /> Couldn’t save that tick.
                      <button type="button" onClick={() => void tick(r.task, !done)}
                        style={{ border: 'none', background: 'none', padding: 0, minHeight: 44, font: 'inherit', fontWeight: 700, color: C.accent, cursor: 'pointer' }}>
                        Try again
                      </button>
                    </div>
                  )}
                  {r.task.linkLabel && r.task.linkUrl && (
                    <div style={{ paddingLeft: 36, paddingBottom: 8 }}>
                      <ChecklistLinkButton label={r.task.linkLabel} url={r.task.linkUrl} accent={C.accent} size="lg" />
                    </div>
                  )}
                </div>
              );
            })}
            {moreLater && <p style={{ margin: 0, padding: '8px 0 12px', borderTop: `1px solid ${C.hairline}`, fontSize: 13, color: C.muted }}>{moreLater}</p>}
          </>
        )}
      </div>
    </section>
  );
}

