import { useEffect, useId, useState, type ReactNode } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCalendarDays, faChevronRight, faCircleCheck, faCircleExclamation } from '@fortawesome/free-solid-svg-icons';
import type { DatedTask, OnboardingGroup } from '../../api/staffOnboarding.js';
import { groupId, longDay, opensOpen, periodCount, periodDates, periodName } from '../../pages/staffOnboarding/periods.js';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import { TICK_CSS, TaskRow, usePeriodTicks } from './PeriodList.js';
import { TEACHER_CONTENT_TOP, TEACHER_TOPBAR_HEIGHT } from '../common/TeacherTopBar.js';
import { STAFF, STAFF_CARD, STAFF_RADIUS, STAFF_STATUS } from '../common/staffTheme.js';

// The staff app's onboarding list (layout from the user's mock-up, 2026-12-30): "Remaining tasks" — one card per period
// still to finish, folding open to its tasks — then "Completed", one card with a row per finished period that opens to
// its tasks. Which section a period sits in is settled when the page opens (the server's state), so a tick never moves
// a card from under the finger; the count pill turns green instead. One period open at a time: opening one folds the
// rest (user, 2026-12-30); the first that opens by default (overdue, open now, Any time) starts open. Ticking is
// PeriodList's (usePeriodTicks).

// The staff look (staffTheme): plum / ink / dusk words, violet accents, the done green and the problem red.
const C = {
  border: STAFF.hairline, text: STAFF.plum, sub: STAFF.ink, muted: STAFF.dusk, violet: STAFF.violet, violetSoft: STAFF.lilac,
  green: STAFF_STATUS.done.fg, greenSoft: STAFF_STATUS.done.bg, red: STAFF.errorText, redSoft: STAFF.errorBg,
};
// Opening and folding (designer's motion spec, 2026-12-30): the panel's height moves by the grid-rows trick (0fr ↔ 1fr,
// 240 ms); the tasks fade in with a 4 px slide once there's room (200 ms after 60 ms), and fade out faster (120 ms) with
// no slide; the chevron turns. Swapping periods runs both at once, so they settle on the same frame. Reduced motion: none.
const EASE = 'cubic-bezier(0.2, 0, 0, 1)';
const FOLD_CSS = `
.kc-fold { display: grid; transition: grid-template-rows 240ms ${EASE}; }
.kc-fold-inner { min-height: 0; overflow: hidden; }
.kc-fold[data-open="true"] .kc-fold-content { opacity: 1; transform: none; transition: opacity 200ms ${EASE} 60ms, transform 200ms ${EASE} 60ms; }
.kc-fold[data-open="false"] .kc-fold-content { opacity: 0; transform: translateY(-4px); transition: opacity 120ms ${EASE}, transform 0s linear 120ms; }
.kc-chev { transition: transform 240ms ${EASE}; }
@media (prefers-reduced-motion: reduce) { .kc-fold, .kc-fold .kc-fold-content, .kc-chev { transition: none !important; } }
`;
const reducedMotion = (): boolean => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** A period's card: the staff group card (white, radius 24, no edge, no shadow). */
const CARD = STAFF_CARD;

export default function PeriodCards({ groups, today, onTick, onReload, readOnly = false }: {
  groups: OnboardingGroup[];
  today: string;
  onTick: (task: DatedTask, done: boolean) => Promise<void>;
  onReload: () => void;
  readOnly?: boolean;
}) {
  const ids = useId();
  const ticks = usePeriodTicks(groups, onTick, onReload, readOnly);
  const [openId, setOpenId] = useState<string | null>(() => {
    const first = groups.find(g => g.state !== 'done' && opensOpen(g));
    return first ? groupId(first.key) : null;
  });
  const [opened, setOpened] = useState<{ id: string } | null>(null);
  const fold = { openId, toggle: (id: string) => { setOpenId(o => (o === id ? null : id)); setOpened({ id }); } };
  // Keep the tapped header in view: a period folding above it lifts it by the folded height, so once both have moved,
  // bring it back just under the top bar if it went under it.
  useEffect(() => {
    if (!opened) return;
    const timer = window.setTimeout(() => {
      const head = document.getElementById(`${opened.id}-head`);
      if (head && head.getBoundingClientRect().top < TEACHER_TOPBAR_HEIGHT) head.scrollIntoView({ block: 'start', behavior: reducedMotion() ? 'auto' : 'smooth' });
    }, 260);
    return () => window.clearTimeout(timer);
  }, [opened]);
  const remaining = groups.filter(g => g.state !== 'done');
  const completed = groups.filter(g => g.state === 'done');
  const left = groups.flatMap(g => g.tasks).filter(t => !ticks.doneOf(t)).length;
  return (
    <>
      <style>{TICK_CSS + FOLD_CSS}</style>
      {remaining.length > 0 && (
        <section aria-labelledby={`${ids}-remaining`}>
          <SectionTitle id={`${ids}-remaining`} title="Remaining tasks" count={left} countLabel={`${left} ${left === 1 ? 'task' : 'tasks'} left`} tone="violet" />
          <div style={{ display: 'grid', gap: 12 }}>
            {remaining.map(raw => <PeriodCard key={groupId(raw.key)} raw={raw} today={today} ticks={ticks} fold={fold} readOnly={readOnly} />)}
          </div>
        </section>
      )}
      {completed.length > 0 && (
        <section aria-labelledby={`${ids}-completed`} style={{ marginTop: remaining.length ? 24 : 0 }}>
          <SectionTitle id={`${ids}-completed`} title="Completed" count={completed.length} countLabel={`${completed.length} ${completed.length === 1 ? 'period' : 'periods'} done`} tone="green" />
          <div style={{ ...CARD, overflow: 'hidden' }}>
            {completed.map((raw, i) => <CompletedRow key={groupId(raw.key)} raw={raw} today={today} ticks={ticks} fold={fold} readOnly={readOnly} first={i === 0} />)}
          </div>
        </section>
      )}
    </>
  );
}

type Ticks = ReturnType<typeof usePeriodTicks>;
/** Which one period is open, and opening or folding one. */
interface Fold { openId: string | null; toggle: (id: string) => void }

/** `countLabel` names what the pill counts (tasks left / periods done) for screen readers. */
function SectionTitle({ id, title, count, countLabel, tone }: { id: string; title: string; count: number; countLabel: string; tone: 'violet' | 'green' }) {
  return (
    <h2 id={id} style={{ margin: '0 4px 12px', display: 'flex', alignItems: 'center', gap: 8, fontSize: 20, fontWeight: 800, color: C.text, letterSpacing: '-0.01em' }}>
      {title}
      <span aria-label={countLabel} style={{
        minWidth: 24, padding: '2px 8px', borderRadius: 999, fontSize: 13, fontWeight: 800, textAlign: 'center', fontVariantNumeric: 'tabular-nums',
        background: tone === 'green' ? C.greenSoft : C.violetSoft, color: tone === 'green' ? C.green : STAFF.violetText,
      }}>{count}</span>
    </h2>
  );
}

/** "2 of 3 done" in a pill: violet while open, green once all ticked, red while any is overdue. */
function CountPill({ g }: { g: OnboardingGroup }) {
  const [bg, fg] = g.state === 'done' ? [C.greenSoft, C.green] : g.state === 'overdue' ? [C.redSoft, C.red] : [C.violetSoft, STAFF.violetText];
  return (
    <span style={{ flexShrink: 0, display: 'inline-flex', alignItems: 'center', gap: 6, padding: '4px 10px', borderRadius: 999, background: bg, color: fg, fontSize: 13, fontWeight: 700, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
      {g.state === 'done' && <FontAwesomeIcon icon={faCircleCheck} />}
      {g.state === 'overdue' && <FontAwesomeIcon icon={faCircleExclamation} />}
      {periodCount(g)}
    </span>
  );
}

/** The folding panel: always there (so it can animate shut, and aria-controls points at it); folded, it's inert. */
function Panel({ open, children }: { open: boolean; children: ReactNode }) {
  // React 18 passes `inert` through as a string attribute; on React 19 this becomes `inert: true`.
  const closed = open ? {} : ({ inert: '', 'aria-hidden': true } as Record<string, unknown>);
  return (
    <div className="kc-fold" data-open={open} style={{ gridTemplateRows: open ? '1fr' : '0fr' }} {...closed}>
      <div className="kc-fold-inner"><div className="kc-fold-content">{children}</div></div>
    </div>
  );
}

function Chevron({ open }: { open: boolean }) {
  return <FontAwesomeIcon icon={faChevronRight} className="kc-chev" style={{ fontSize: 13, color: C.muted, width: 13, transform: open ? 'rotate(-90deg)' : 'none' }} />;
}

function Tasks({ id, g, raw, today, ticks, readOnly }: { id: string; g: OnboardingGroup; raw: OnboardingGroup; today: string; ticks: Ticks; readOnly: boolean }) {
  const { isMobile } = useIsMobile();
  return (
    <div id={id} style={{ padding: '0 8px 8px', display: 'grid', gap: 4 }}>
      {g.tasks.map(t => (
        <TaskRow key={`${t.list}:${t.index}`} task={t} big touch card accent={C.violet} isMobile={isMobile} readOnly={readOnly}
          overdueText={t.overdue && raw.due ? `overdue, was due ${longDay(raw.due, today)}` : null}
          failed={ticks.failed.has(`${t.list}:${t.index}`)} onTick={done => ticks.tick(t, done)} />
      ))}
    </div>
  );
}

function PeriodCard({ raw, today, ticks, fold, readOnly }: { raw: OnboardingGroup; today: string; ticks: Ticks; fold: Fold; readOnly: boolean }) {
  const g = ticks.shownGroup(raw);
  const id = groupId(g.key);
  const isOpen = fold.openId === id;
  return (
    <section style={{ ...CARD, overflow: 'hidden' }}>
      <h3 style={{ margin: 0 }}>
        <button type="button" id={`${id}-head`} aria-expanded={isOpen} aria-controls={`${id}-tasks`}
          onClick={() => fold.toggle(id)}
          style={{ width: '100%', scrollMarginTop: TEACHER_CONTENT_TOP, minHeight: 64, display: 'flex', alignItems: 'center', gap: 12, padding: '12px 16px', border: 'none', background: 'none', cursor: 'pointer', font: 'inherit', textAlign: 'left' }}>
          <span aria-hidden style={{ width: 44, height: 44, borderRadius: STAFF_RADIUS.pill, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', background: C.violetSoft, color: C.violet, fontSize: 18 }}>
            <FontAwesomeIcon icon={faCalendarDays} />
          </span>
          <span style={{ flex: 1, minWidth: 0 }}>
            <span style={{ display: 'block', fontSize: 17, fontWeight: 800, color: C.text }}>{periodName(g.key)}</span>
            <span style={{ display: 'block', marginTop: 2, fontSize: 13, fontWeight: 400, color: C.muted }}>{periodDates(raw, today)}</span>
          </span>
          <CountPill g={g} />
          <Chevron open={isOpen} />
        </button>
      </h3>
      <Panel open={isOpen}>
        <div aria-hidden style={{ height: 1, background: C.border, margin: '0 16px 8px' }} />
        <Tasks id={`${id}-tasks`} g={g} raw={raw} today={today} ticks={ticks} readOnly={readOnly} />
      </Panel>
    </section>
  );
}

/** A finished period: "Day 3 · Due 30 Dec · Done ›"; opens to its tasks, which can still be unticked. */
function CompletedRow({ raw, today, ticks, fold, readOnly, first }: { raw: OnboardingGroup; today: string; ticks: Ticks; fold: Fold; readOnly: boolean; first: boolean }) {
  const g = ticks.shownGroup(raw);
  const id = groupId(g.key);
  const isOpen = fold.openId === id;
  const stillDone = g.state === 'done';
  return (
    <div style={{ borderTop: first ? 'none' : `1px solid ${C.border}` }}>
      <h3 style={{ margin: 0 }}>
        <button type="button" id={`${id}-head`} aria-expanded={isOpen} aria-controls={`${id}-tasks`}
          onClick={() => fold.toggle(id)}
          style={{ width: '100%', scrollMarginTop: TEACHER_CONTENT_TOP, minHeight: 52, display: 'flex', alignItems: 'center', gap: 12, padding: '8px 16px', border: 'none', background: 'none', cursor: 'pointer', font: 'inherit', textAlign: 'left' }}>
          <FontAwesomeIcon icon={stillDone ? faCircleCheck : faCircleExclamation} style={{ fontSize: 20, color: stillDone ? C.green : C.muted, width: 20 }} />
          <span style={{ fontSize: 16, fontWeight: 800, color: C.text }}>{periodName(g.key)}</span>
          <span style={{ flex: 1, minWidth: 0, fontSize: 13, fontWeight: 400, color: C.muted, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{periodDates(raw, today)}</span>
          <span style={{ fontSize: 14, fontWeight: 700, color: stillDone ? C.green : C.sub, whiteSpace: 'nowrap' }}>{stillDone ? 'Done' : periodCount(g)}</span>
          <Chevron open={isOpen} />
        </button>
      </h3>
      <Panel open={isOpen}><Tasks id={`${id}-tasks`} g={g} raw={raw} today={today} ticks={ticks} readOnly={readOnly} /></Panel>
    </div>
  );
}
