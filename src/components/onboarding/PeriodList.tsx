import { Fragment, useEffect, useRef, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCheck, faChevronRight, faCircleCheck, faCircleExclamation } from '@fortawesome/free-solid-svg-icons';
import type { DatedTask, OnboardingGroup, OnboardingList } from '../../api/staffOnboarding.js';
import { ApiError } from '../../api/client.js';
import { groupId, longDay, opensOpen, periodCount, periodDates, periodName } from '../../pages/staffOnboarding/periods.js';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import ChecklistLinkButton from './ChecklistLinkButton.js';
import ChecklistStepInfo from './ChecklistStepInfo.js';

// Onboarding tasks by period (FB-109; ADR 0043; UI-CONVENTIONS §5 "Staff onboarding"), for HR's page and My onboarding.
// One white card, a hairline between periods; each period folds. The server gives the periods, their dates and their
// order; this keeps them as they were when the page opened — a tick turns a count green but nothing moves or folds
// under the finger. A tick saves that one task at once: it shows straight away, a second press waits for the answer,
// and a failed save puts it back with "Try again" on the row.

const C = { border: '#e2e8f0', text: '#334155', muted: '#64748b', red: '#b91c1c', green: '#047857' };

export type TickOutcome = 'saved' | 'reload';

const keyOf = (t: Pick<DatedTask, 'list' | 'index'>) => `${t.list}:${t.index}`;

/** A 409 the page answers by loading the latest list (the steps changed, or onboarding finished / they left). */
export const needsReload = (e: unknown) => e instanceof ApiError && e.status === 409;

/** The tick's animation: the box gives a small bounce and the tick grows in; a focus ring for the keyboard. Off when reduced motion is asked for. */
export const TICK_CSS = `
.kc-tick-input:focus-visible + .kc-tick-box { outline: 2px solid #7c3aed; outline-offset: 2px; }
@keyframes kc-tick-pop { 0% { transform: scale(1); } 35% { transform: scale(0.82); } 70% { transform: scale(1.12); } 100% { transform: scale(1); } }
@keyframes kc-tick-mark { 0% { transform: scale(0) rotate(-20deg); opacity: 0; } 60% { transform: scale(1.2) rotate(0); opacity: 1; } 100% { transform: scale(1); } }
.kc-tick-pop { animation: kc-tick-pop 320ms cubic-bezier(.3,.7,.4,1.4); }
.kc-tick-mark { animation: kc-tick-mark 280ms 60ms cubic-bezier(.3,.7,.4,1.4) both; }
@media (prefers-reduced-motion: reduce) { .kc-tick-pop, .kc-tick-mark { animation: none; } }
`;

export default function PeriodList({ groups, today, accent, touch = false, listHeadings = false, onTick, onReload, readOnly = false }: {
  groups: OnboardingGroup[];
  today: string;
  accent: string;
  /** The staff app: bigger rows, boxes and headings. */
  touch?: boolean;
  /** HR's page: "HR tasks" and "Their own tasks" inside each period. */
  listHeadings?: boolean;
  onTick: (task: DatedTask, done: boolean) => Promise<void>;
  /** A tick was refused with 409 — load the latest list. */
  onReload: () => void;
  readOnly?: boolean;
}) {
  const { isMobile } = useIsMobile();
  const big = touch || isMobile;
  const { open, setOpen, failed, tick, shownGroup } = usePeriodTicks(groups, onTick, onReload, readOnly);

  return (
    <div style={{ background: '#fff', border: `1px solid ${C.border}`, borderRadius: touch ? 18 : 12, overflow: 'hidden' }}>
      <style>{TICK_CSS}</style>
      {groups.map((raw, gi) => {
        const g = shownGroup(raw);
        const id = groupId(g.key);
        const isOpen = open.get(id) ?? opensOpen(raw);
        const countColour = g.state === 'done' ? C.green : g.state === 'overdue' ? C.red : C.muted;
        const byList: { list: OnboardingList; label: string; tasks: DatedTask[] }[] = listHeadings
          ? [{ list: 'hr' as const, label: 'HR tasks', tasks: g.tasks.filter(t => t.list === 'hr') },
             { list: 'own' as const, label: 'Their own tasks', tasks: g.tasks.filter(t => t.list === 'own') }].filter(x => x.tasks.length)
          : [{ list: 'own', label: '', tasks: g.tasks }];
        return (
          <section key={id} style={{ borderTop: gi ? `1px solid ${C.border}` : 'none' }}>
            <h2 style={{ margin: 0 }}>
              <button type="button" aria-expanded={isOpen} aria-controls={`${id}-tasks`}
                onClick={() => setOpen(m => new Map(m).set(id, !isOpen))}
                style={{
                  width: '100%', minHeight: touch ? 56 : 44, display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap',
                  padding: touch ? '8px 16px' : '6px 16px', border: 'none', background: 'none', cursor: 'pointer', font: 'inherit', textAlign: 'left',
                }}>
                <FontAwesomeIcon icon={faChevronRight} style={{ fontSize: 11, color: C.muted, transform: isOpen ? 'rotate(90deg)' : 'none', width: 11 }} />
                <span style={{ fontSize: touch ? 16 : 14, fontWeight: touch ? 700 : 600, color: C.text }}>{periodName(g.key)}</span>
                <span style={{ fontSize: 13, fontWeight: 400, color: C.muted }}>{periodDates(raw, today)}</span>
                <span style={{ marginLeft: 'auto', fontSize: 13, fontWeight: g.state === 'done' || g.state === 'overdue' ? 600 : 400, color: countColour,
                  fontVariantNumeric: 'tabular-nums', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  {g.state === 'done' && <FontAwesomeIcon icon={faCircleCheck} />}
                  {g.state === 'overdue' && <FontAwesomeIcon icon={faCircleExclamation} />}
                  {periodCount(g)}
                </span>
              </button>
            </h2>
            {isOpen && (
              <div id={`${id}-tasks`} style={{ padding: '0 16px 8px' }}>
                {byList.map(part => (
                  <Fragment key={part.list}>
                    {listHeadings && <h3 style={{ margin: '8px 0 0', fontSize: 12, fontWeight: 600, color: C.muted }}>{part.label}</h3>}
                    {part.tasks.map(t => (
                      <TaskRow key={keyOf(t)} task={t} big={big} touch={touch} accent={accent} isMobile={isMobile} readOnly={readOnly}
                        overdueText={t.overdue && raw.due ? `overdue, was due ${longDay(raw.due, today)}` : null}
                        failed={failed.has(keyOf(t))} onTick={done => tick(t, done)} />
                    ))}
                  </Fragment>
                ))}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}

/**
 * The ticking both onboarding views share (HR's PeriodList and the staff app's PeriodCards): ticks shown before the server
 * answers, a second press waiting for the answer, a failed save put back with "Try again", which periods are open.
 */
export function usePeriodTicks(groups: OnboardingGroup[], onTick: (task: DatedTask, done: boolean) => Promise<void>, onReload: () => void, readOnly: boolean) {
  // Ticks shown before the server answers, and the rows whose save failed.
  const [shown, setShown] = useState<Map<string, boolean>>(new Map());
  const [failed, setFailed] = useState<Set<string>>(new Set());
  const pending = useRef(new Set<string>());
  // Which periods are open: settled when the page opens; a period that appears later gets its own default.
  const [open, setOpen] = useState<Map<string, boolean>>(() => new Map(groups.map(g => [groupId(g.key), opensOpen(g)])));
  useEffect(() => {
    setOpen(prev => {
      const next = new Map(prev);
      for (const g of groups) if (!next.has(groupId(g.key))) next.set(groupId(g.key), opensOpen(g));
      return next;
    });
    // A fresh list from the server: keep only the ticks still waiting for their answer (two quick ticks don't flicker).
    setShown(m => new Map([...m].filter(([k]) => pending.current.has(k))));
    // A failed row keeps its "Try again" while it's still in the list.
    const keys = new Set(groups.flatMap(g => g.tasks.map(keyOf)));
    setFailed(s => new Set([...s].filter(k => keys.has(k))));
  }, [groups]);

  const doneOf = (t: DatedTask) => shown.get(keyOf(t)) ?? t.done;

  const tick = async (t: DatedTask, done: boolean) => {
    const k = keyOf(t);
    if (pending.current.has(k) || readOnly) return; // a second press waits for the answer
    pending.current.add(k);
    setShown(m => new Map(m).set(k, done));
    setFailed(s => { const n = new Set(s); n.delete(k); return n; });
    try {
      await onTick(t, done);
    } catch (e) {
      setShown(m => { const n = new Map(m); n.delete(k); return n; });
      if (needsReload(e)) onReload();
      else setFailed(s => new Set(s).add(k));
    } finally {
      pending.current.delete(k);
    }
  };

  // The count follows the ticks; the state's colour turns green once all are done.
  const shownGroup = (g: OnboardingGroup): OnboardingGroup => {
    const tasks = g.tasks.map(t => ({ ...t, done: doneOf(t), overdue: t.overdue && !doneOf(t) }));
    const state = tasks.every(t => t.done) ? 'done' : g.state === 'overdue' && !tasks.some(t => t.overdue) ? 'open' : g.state;
    return { ...g, tasks, state };
  };

  return { open, setOpen, failed, tick, shownGroup, doneOf };
}

export function TaskRow({ task, big, touch, accent, isMobile, readOnly, overdueText, failed, onTick, card = false }: {
  task: DatedTask; big: boolean; touch: boolean; accent: string; isMobile: boolean; readOnly: boolean;
  overdueText: string | null; failed: boolean; onTick: (done: boolean) => void;
  /** The staff app's period cards: an unticked row sits on a soft violet band; a ticked one is greyed, not struck through. */
  card?: boolean;
}) {
  const box = touch ? 24 : 18;
  /** Counts this row's taps, so the tick animates only when the person ticks — never on load. */
  const [pop, setPop] = useState(0);
  const link = task.linkLabel && task.linkUrl
    ? <ChecklistLinkButton label={task.linkLabel} url={task.linkUrl} accent={accent} size={big ? 'lg' : 'md'} /> : null;
  return (
    <div style={card
      ? { padding: '4px 12px', borderRadius: 12, background: task.done ? 'transparent' : '#f5f3ff', transition: 'background-color 200ms ease' }
      : { padding: '4px 0' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, minHeight: big ? 48 : 36 }}>
        <label style={{ display: 'flex', alignItems: 'center', gap: 12, flex: 1, minWidth: 0, minHeight: big ? 48 : 36, cursor: readOnly ? 'default' : 'pointer' }}>
          {/* The real checkbox stays for keyboard and screen readers; the box drawn beside it animates the tick. */}
          <span style={{ position: 'relative', width: box, height: box, flexShrink: 0 }}>
            <input type="checkbox" checked={task.done} disabled={readOnly}
              onChange={e => { setPop(p => p + 1); onTick(e.target.checked); }}
              aria-label={overdueText ? `${task.task}, ${overdueText}` : undefined}
              className="kc-tick-input"
              style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', margin: 0, opacity: 0, cursor: readOnly ? 'default' : 'pointer' }} />
            <span key={pop} aria-hidden className={pop ? 'kc-tick-box kc-tick-pop' : 'kc-tick-box'} style={{
              display: 'flex', alignItems: 'center', justifyContent: 'center', width: box, height: box, borderRadius: touch ? 7 : 5,
              border: `2px solid ${task.done ? accent : '#94a3b8'}`, background: task.done ? accent : '#fff', color: '#fff',
              transition: 'background-color 160ms ease, border-color 160ms ease', pointerEvents: 'none',
            }}>
              {task.done && <FontAwesomeIcon icon={faCheck} className={pop ? 'kc-tick-mark' : undefined} style={{ fontSize: touch ? 13 : 10 }} />}
            </span>
          </span>
          <span style={{
            fontSize: touch ? 15 : 14, color: task.done ? C.muted : C.text, lineHeight: 1.4,
            fontWeight: card && !task.done ? 700 : 400,
            textDecoration: task.done && !card ? 'line-through' : 'none', textDecorationColor: '#cbd5e1',
            transition: 'color 200ms ease',
          }}>{task.task}</span>
        </label>
        {task.description && <ChecklistStepInfo text={task.description} size={big ? 'lg' : 'md'} />}
        {link && !isMobile && link}
      </div>
      {link && isMobile && <div style={{ paddingLeft: box + 12, paddingBottom: 4 }}>{link}</div>}
      {failed && (
        <div role="alert" style={{ paddingLeft: box + 12, display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', fontSize: 12, color: C.red }}>
          <FontAwesomeIcon icon={faCircleExclamation} /> Couldn’t save that tick.
          <button type="button" onClick={() => onTick(!task.done)}
            style={{ border: 'none', background: 'none', padding: 0, minHeight: big ? 44 : 28, font: 'inherit', fontWeight: 700, color: accent, cursor: 'pointer' }}>
            Try again
          </button>
        </div>
      )}
    </div>
  );
}
