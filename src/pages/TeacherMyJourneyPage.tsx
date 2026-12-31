import { useEffect, useRef } from 'react';
import { useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { faRoute } from '@fortawesome/free-solid-svg-icons';
import { fetchTeacherCareer } from '../api/career-missions.js';
import { CareerJourneyVertical } from './TeacherCareerPage.js';
import LoadingSpinner from '../components/common/LoadingSpinner.js';
import { StaffStateCard } from '../components/common/StaffStateCard.js';
import { useFailedLoad } from '../hooks/useFailedLoad.js';
import { RewardsFrame } from './rewards/rewardsUi.js';

// ─────────────────────────────────────────────────────────────────────────────
// Teacher-facing Career Journey — drilldown from the My Career hub.
// Hosts only the ladder, as the winding trail at every width (layout="trail"; HR's page keeps its framed timeline),
// without HR-only sections (appraisal review, supervisor approval).
// ─────────────────────────────────────────────────────────────────────────────

export default function TeacherMyJourneyPage() {
  const { id } = useParams<{ id: string }>();
  const career = useQuery({
    queryKey: ['teacher-career', id],
    queryFn: () => fetchTeacherCareer(id!),
    enabled: !!id,
  });
  const { data } = career;
  const { failed, retrying, retry } = useFailedLoad(career);

  // Auto-scroll to the current stage once data has rendered so the
  // teacher lands directly on "I am here" instead of having to scroll
  // past completed stages.
  //
  // Strategy: walk up to find every scrollable ancestor and centre
  // the current element inside EACH of them — same approach as the
  // browser's native scrollIntoView({block:'center'}) but more
  // resilient when the layout has nested scroll containers (app
  // shell + page wrapper). We also fall back to window scroll if
  // nothing nested is actually scrollable.
  const scrolledRef = useRef(false);
  useEffect(() => {
    if (!data || scrolledRef.current) return;
    // Custom smooth-scroll with a configurable duration. The
    // browser's native `behavior: 'smooth'` runs ~300ms which feels
    // abrupt for a "let me show you where you are" reveal; this
    // gives a calmer ~900ms ease-in-out.
    const SCROLL_DURATION = 900;
    const easeInOutCubic = (t: number) =>
      t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    const animateScroll = (
      getCurrent: () => number,
      setCurrent: (y: number) => void,
      to: number,
    ) => {
      const from = getCurrent();
      const change = to - from;
      if (Math.abs(change) < 1) return;
      const start = performance.now();
      const step = (now: number) => {
        const elapsed = now - start;
        const t = Math.min(1, elapsed / SCROLL_DURATION);
        setCurrent(from + change * easeInOutCubic(t));
        if (t < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    };

    const run = () => {
      // Prefer the pulsing "Level N" bead inside the current segment
      // — that's the precise "you are here" pin. Falls back to the
      // current-stage row if levels aren't configured.
      const beadEl = document.querySelector('[data-current-level-bead]') as SVGGraphicsElement | null;
      const el = (beadEl as unknown as HTMLElement | null)
        ?? (document.querySelector('[data-stage-state="current"]') as HTMLElement | null);
      if (!el) return;
      scrolledRef.current = true;

      const isScrollable = (node: HTMLElement): boolean => {
        const style = window.getComputedStyle(node);
        return /(auto|scroll)/.test(style.overflowY)
          && node.scrollHeight > node.clientHeight + 1;
      };
      const scrollContainerToCentre = (container: HTMLElement, target: Element) => {
        const tRect = target.getBoundingClientRect();
        const cRect = container.getBoundingClientRect();
        const offsetTop = (tRect.top - cRect.top) + container.scrollTop;
        const desired = Math.max(0, offsetTop - (container.clientHeight - tRect.height) / 2);
        animateScroll(
          () => container.scrollTop,
          (y) => { container.scrollTop = y; },
          desired,
        );
      };

      let found = false;
      let node: HTMLElement | null = (el as Element).parentElement;
      while (node && node !== document.body) {
        if (isScrollable(node)) {
          scrollContainerToCentre(node, el);
          found = true;
          break;
        }
        node = node.parentElement;
      }
      if (!found) {
        const r = el.getBoundingClientRect();
        const target = Math.max(0, window.scrollY + r.top - (window.innerHeight - r.height) / 2);
        animateScroll(
          () => window.scrollY,
          (y) => window.scrollTo(0, y),
          target,
        );
      }
    };
    // Two RAFs lets the cubic bezier SVG paths fully render before we
    // measure positions; setTimeout adds a small extra buffer for
    // glow-animation initial paint.
    const t = window.setTimeout(() => {
      requestAnimationFrame(() => requestAnimationFrame(run));
    }, 80);
    return () => window.clearTimeout(t);
  }, [data]);

  return (
    <RewardsFrame title="Career journey">
      {/* The path and badges are drawn a little past their box (SVG overflow: visible) — clip sideways so the page can't
          slide left/right on a phone. `clip`, not `hidden`: hidden would make this a scroll box and break the
          scroll-to-current-position above. Room under the summit so its label clears the screen's edge. */}
      <div style={{ overflowX: 'clip', paddingBottom: 72, position: 'relative' }}>
        {failed ? (
          <StaffStateCard tone="error" title="Couldn’t load your career journey." action={{ label: 'Retry', onClick: retry, busy: retrying }} />
        ) : !data ? (
          <LoadingSpinner delay={250} label="Loading career journey" />
        ) : (() => {
          const ladder = data.ladder ?? data.positions ?? [];
          if (ladder.length === 0) {
            return <StaffStateCard icon={faRoute} title="No career ladder set up yet." />;
          }
          const isCurrentInLadder = data.readiness?.isCurrentInLadder
            ?? (!!data.currentPosition && ladder.some(p => p.positionId === data.currentPosition!.positionId));
          return (
            <CareerJourneyVertical
              layout="trail"
              ladder={ladder}
              currentPositionId={data.currentPosition?.positionId ?? data.teacher.positionId ?? null}
              currentLevel={data.teacher.level}
              nextPositionId={data.nextPosition?.positionId ?? null}
              nextPositionRequirements={data.nextPositionRequirements ?? []}
              isCurrentInLadder={isCurrentInLadder}
              missionsCompleted={data.readiness.missions.completed}
              missionsTotal={data.readiness.missions.total}
              missionPct={data.missionPct ?? 0}
              appraisalRequired={data.readiness.appraisal?.required ?? null}
              appraisalCurrent={data.readiness.appraisal?.value ?? null}
              supervisorRequired={data.readiness.supervisorApproval?.required !== false}
              teacherId={id}
            />
          );
        })()}
      </div>
    </RewardsFrame>
  );
}
