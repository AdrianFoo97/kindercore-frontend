import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faChevronRight, faShieldHalved, faCircleCheck, faRoad, faBolt, faStar, faLightbulb, faCheck, faFlag, faShoePrints,
} from '@fortawesome/free-solid-svg-icons';
import { fetchTeacherCareer, MissionWithProgress, TeacherCareerData } from '../api/career-missions.js';
import { Position } from '../types/index.js';
import { uploadUrl } from '../api/upload.js';
import { useMissionTargets } from '../hooks/useMissionTargets.js';
import { useFailedLoad } from '../hooks/useFailedLoad.js';
import { useIsMobile } from '../hooks/useIsMobile.js';
import { AchievementStrip } from '../components/career/AchievementStrip.js';
import RingTile, { RING_TILE_CSS } from '../components/career/RingTile.js';
import { useCategoryMeta } from '../utils/missionCategoryIcons.js';
import {
  BADGE, DONE_FILL, SCENE, TRAIL, TRAIL_PATH, pickFocusMissions, questProgress, readSeenCount, stoneAt, writeSeenCount,
  type QuestState,
} from './myCareerLogic.js';
import { isOthersStaffApp } from '../utils/staffAppWindow.js';
import { readSignedInUser } from '../utils/signedInUser.js';
import { TEACHER_CONTENT_TOP } from '../components/common/TeacherTopBar.js';
import LoadingSpinner from '../components/common/LoadingSpinner.js';
import FormModal from '../components/common/FormModal.js';
import StaffCoverColour from '../components/common/StaffCoverColour.js';
import { StaffStateCard, StaffStatePill, RefreshFailedLine } from '../components/common/StaffStateCard.js';
import { STAFF, STAFF_CARD, STAFF_H1, STAFF_H2, STAFF_RADIUS } from '../components/common/staffTheme.js';
import { categoryTone, categoryToneStyle } from '../components/common/categoryTone.js';

// The staff app's career hub (v6, "gamified but calm", 2026-12-31): the next step only — a trail across the soft cover
// from my badge to the next one, a stepping stone per promotion mission (the full ladder is the career map); which
// skills I've shown (Skill badges, quiet medals); and what to do next (Active quests, the pinned missions, the top one
// featured). The only excitement: the stones, the rings, and one gentle pulse for a mission done since my last visit.
// The principal's wide view is /teachers/:id/career.

const DONE_TEXT = '#047857';
const DONE_BG = '#DCFCE7';
const BADGE_TEASER_LIMIT = 3;

const PAGE_CSS = `
  @media (prefers-reduced-motion: no-preference) {
    .tmcar-badge { transition: transform 120ms ease-out; }
    .tmcar-badge:active { transform: scale(0.97); transition: none; }
    .tmcar-fill { transition: width 300ms ease-out; }
    .tmcar-stone-pulse { animation: tmcar-stone-pulse 400ms cubic-bezier(.2,.8,.2,1); }
  }
  @keyframes tmcar-stone-pulse {
    0% { transform: scale(1); box-shadow: 0 0 0 2px rgba(124,58,237,.35); }
    50% { transform: scale(1.25); }
    100% { transform: scale(1); box-shadow: 0 0 0 2px rgba(124,58,237,0); }
  }
  .tmcar-quest { position: relative; }
  .tmcar-quest + .tmcar-quest::before { content: ''; position: absolute; top: 0; left: 78px; right: 0; height: 1px; background: ${STAFF.hairline}; }
  @media (hover: hover) { .tmcar-quest-btn:hover { background: ${STAFF.lilacSoft} !important; } }
  ${RING_TILE_CSS}
`;

export default function TeacherMyCareerPage() {
  const { id } = useParams<{ id: string }>();
  const { isMobile } = useIsMobile();
  const careerQuery = useQuery({
    queryKey: ['teacher-career', id],
    queryFn: () => fetchTeacherCareer(id!),
    enabled: !!id,
  });
  const load = useFailedLoad(careerQuery);
  const { isTargeted } = useMissionTargets(id);
  const { data } = careerQuery;
  const focusMissions = useMemo(() => pickFocusMissions(data?.missions ?? [], isTargeted), [data?.missions, isTargeted]);

  return (
    <div style={{ padding: '0 16px 32px', paddingTop: TEACHER_CONTENT_TOP }}>
      <style>{PAGE_CSS}</style>
      <div style={{ maxWidth: 640, margin: '0 auto' }}>
        <h1 style={{ ...STAFF_H1, paddingLeft: 4, margin: '0 0 16px', fontSize: isMobile ? 30 : 24 }}>My career</h1>
        {load.failed ? (
          <StaffStateCard
            tone="error"
            role="alert"
            title="Couldn’t load your career."
            body="Check your connection and try again."
            action={{ label: 'Retry', onClick: load.retry, busy: load.retrying }}
          />
        ) : !data ? (
          <div style={{ marginTop: 48 }}><LoadingSpinner delay={250} /></div>
        ) : (
          <>
            {careerQuery.isError && (
              <div style={{ marginBottom: 12 }}>
                <RefreshFailedLine what="your career" onRetry={() => void careerQuery.refetch()} busy={careerQuery.isFetching} />
              </div>
            )}
            <CareerHero teacherId={id!} career={data} />
            {data.missions.length > 0 && <SkillBadgesSection teacherId={id!} missions={data.missions} />}
            <ActiveQuestsSection teacherId={id!} missions={focusMissions} />
          </>
        )}
      </div>
    </div>
  );
}

// ─── Hero: who I am, and the trail to the next position ─────────────────────

/** Up to this many promotion missions the trail has a stone for each; past it, the trail fills as one line. */
const STONE_LIMIT = 7;
const STONE = { done: 16, todo: 14 } as const;
const PULSE_STAGGER_MS = 80;
const SOFT_SHADOW = '0 1px 3px rgba(46,16,101,.15)';

function CareerHero({ teacherId, career }: { teacherId: string; career: TeacherCareerData }) {
  const { teacher, currentPosition, nextPosition, readiness } = career;
  const isFinalStage = readiness.isFinalStage ?? (!!currentPosition && !nextPosition);
  const isCurrentInLadder = readiness.isCurrentInLadder ?? true;
  // The next step shows whenever there is one, even before any promotion missions are set for it (user, 2026-12-28).
  const showTrail = !!currentPosition && isCurrentInLadder && !isFinalStage && !!nextPosition;
  const level = teacher.level != null && (currentPosition?.maxLevel ?? 0) > 0
    ? { level: teacher.level, maxLevel: currentPosition!.maxLevel }
    : null;
  const journey = `/teachers/${teacherId}/my-career/journey`;
  const { completed: done, total, met: allMet } = readiness.missions;
  const seenBefore = useMissionsSeenBefore(teacherId, done);

  return (
    <section style={{ ...STAFF_CARD, borderRadius: STAFF_RADIUS.hero, padding: '0 0 20px' }}>
      <div style={{ position: 'relative' }}>
        <StaffCoverColour height={SCENE.height} />
        <div style={{ position: 'relative', width: SCENE.width, height: SCENE.height, margin: '0 auto' }}>
          {showTrail && (
            <Trail
              current={currentPosition!} next={nextPosition!} done={done} total={total} allMet={allMet} seenBefore={seenBefore}
            />
          )}
          <CurrentBadgeLink
            to={journey}
            position={currentPosition}
            size={showTrail ? BADGE.current : BADGE.alone}
            centre={showTrail ? TRAIL.from : { x: SCENE.width / 2, y: SCENE.height / 2 }}
          />
        </div>
      </div>
      {showTrail ? (
        <>
          <div style={{
            marginTop: -8, padding: '0 20px', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12,
          }}>
            <div style={{ minWidth: 0 }}>
              <h2 style={{ ...CURRENT_NAME, fontSize: 22, color: STAFF.plum }}>{currentPosition!.name}</h2>
              {level && <LevelRow {...level} />}
            </div>
            <div style={{ maxWidth: '45%', textAlign: 'right' }}>
              <div style={{ fontSize: 13, fontWeight: 600, color: STAFF.dusk }}>Next</div>
              <div style={{ ...TWO_LINES, fontSize: 15, fontWeight: 800, lineHeight: 1.25, color: STAFF.violetText }}>
                {nextPosition!.name}
              </div>
            </div>
          </div>
          <MissionsStrip done={done} total={total} allMet={allMet} nextName={nextPosition!.name} />
          <div style={{ marginTop: 16, display: 'flex', justifyContent: 'center' }}>
            <Link to={journey} className="kc-press" style={{
              minHeight: 44, padding: '0 18px', borderRadius: STAFF_RADIUS.pill, boxSizing: 'border-box',
              display: 'inline-flex', alignItems: 'center', gap: 8, background: STAFF.lilac, color: STAFF.violetText,
              fontSize: 15, fontWeight: 800, textDecoration: 'none', whiteSpace: 'nowrap',
            }}>
              <FontAwesomeIcon icon={faRoad} aria-hidden style={{ fontSize: 14 }} />
              View career map
            </Link>
          </div>
        </>
      ) : (
        <div style={{ marginTop: -8, padding: '0 20px', display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center' }}>
          <h2 style={{ ...CURRENT_NAME, fontSize: 24, color: currentPosition ? STAFF.plum : STAFF.dusk }}>
            {currentPosition?.name ?? 'Not assigned'}
          </h2>
          {level && <LevelRow {...level} />}
        </div>
      )}
    </section>
  );
}

const TWO_LINES: CSSProperties = {
  display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden', overflowWrap: 'anywhere',
};
const CURRENT_NAME: CSSProperties = { ...TWO_LINES, margin: 0, fontWeight: 800, letterSpacing: '-0.02em', lineHeight: 1.15 };

/**
 * How many promotion missions were done at my last visit, when more are done now (their stones pulse once); else null.
 * Only my OWN visit counts — an admin's View Staff App window never moves the mark.
 */
function useMissionsSeenBefore(teacherId: string, done: number): number | null {
  const [seenBefore, setSeenBefore] = useState<number | null>(null);
  useEffect(() => {
    const stored = readSeenCount(teacherId);
    if (stored != null && done > stored) setSeenBefore(stored);
    if (!isOthersStaffApp(teacherId, readSignedInUser()?.teacherId)) writeSeenCount(teacherId, done);
  }, [teacherId, done]);
  return seenBefore;
}

/** The way from my badge to the next one: the path, a stone per promotion mission, the next badge with its flag. */
function Trail({ current, next, done, total, allMet, seenBefore }: {
  current: Position; next: Position; done: number; total: number; allMet: boolean; seenBefore: number | null;
}) {
  const asStones = total <= STONE_LIMIT;
  return (
    <div role="img" aria-label={trailLabel(current.name, next.name, done, total, allMet)} style={{ position: 'absolute', inset: 0 }}>
      <svg width={SCENE.width} height={SCENE.height} aria-hidden style={{ position: 'absolute', inset: 0 }}>
        <path d={TRAIL_PATH} fill="none" stroke="#fff" strokeWidth={10} strokeOpacity={0.7} strokeLinecap="round" />
        {asStones ? (
          <path d={TRAIL_PATH} fill="none" stroke={STAFF.track} strokeWidth={2} strokeLinecap="round" strokeDasharray="2 7" />
        ) : (
          <path
            d={TRAIL_PATH} pathLength={100} fill="none" stroke={allMet ? DONE_FILL : STAFF.violet} strokeWidth={4}
            strokeLinecap="round" strokeDasharray={`${Math.round((done / total) * 100)} 100`}
          />
        )}
      </svg>
      {asStones && Array.from({ length: total }, (_, i) => (
        <Stone
          key={i}
          at={stoneAt(i, total)}
          done={i < done}
          allMet={allMet}
          pulseDelay={seenBefore != null && i >= seenBefore && i < done ? (i - seenBefore) * PULSE_STAGGER_MS : null}
        />
      ))}
      <NextBadge position={next} lit={allMet} />
    </div>
  );
}

function trailLabel(currentName: string, nextName: string, done: number, total: number, allMet: boolean) {
  const progress = total === 0 ? 'no promotion missions set yet'
    : allMet ? `all ${total} promotion missions done`
    : `${done} of ${total} promotion missions done`;
  return `${currentName} to ${nextName}: ${progress}`;
}

/** A stepping stone: done, a violet one with a tick (green once every mission is done); to do, a white one ringed. */
function Stone({ at, done, allMet, pulseDelay }: {
  at: { x: number; y: number }; done: boolean; allMet: boolean; pulseDelay: number | null;
}) {
  const size = done ? STONE.done : STONE.todo;
  return (
    <span
      className={pulseDelay != null ? 'tmcar-stone-pulse' : undefined}
      style={{
        position: 'absolute', left: at.x - size / 2, top: at.y - size / 2, width: size, height: size, borderRadius: '50%',
        display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontSize: 8,
        background: done ? (allMet ? DONE_FILL : STAFF.violet) : '#fff',
        boxShadow: done ? undefined : `inset 0 0 0 2px ${STAFF.track}`,
        animationDelay: pulseDelay ? `${pulseDelay}ms` : undefined,
      }}
    >
      {done && <FontAwesomeIcon icon={faCheck} />}
    </span>
  );
}

/** The next position's badge at the trail's end, faded until every promotion mission is done; a flag on top. */
function NextBadge({ position, lit }: { position: Position; lit: boolean }) {
  const { x, y } = TRAIL.to;
  const half = BADGE.next / 2;
  return (
    <span aria-hidden style={{ position: 'absolute', left: x - half, top: y - half, width: BADGE.next, height: BADGE.next }}>
      <span style={{ display: 'block', opacity: lit ? 1 : 0.55, filter: lit ? undefined : 'grayscale(.5)' }}>
        <BadgeArt position={position} size={BADGE.next} glyphSize={22} />
      </span>
      <span style={{
        position: 'absolute', top: -9, left: half - 9, width: 18, height: 18, borderRadius: '50%', background: '#fff',
        boxShadow: SOFT_SHADOW, display: 'flex', alignItems: 'center', justifyContent: 'center',
        color: STAFF.violet, fontSize: 9,
      }}>
        <FontAwesomeIcon icon={faFlag} />
      </span>
    </span>
  );
}

/** My badge — the way into the career journey. */
function CurrentBadgeLink({ to, position, size, centre }: {
  to: string; position: Position | null | undefined; size: number; centre: { x: number; y: number };
}) {
  return (
    <Link to={to} aria-label="Open career journey" className="tmcar-badge" style={{
      position: 'absolute', left: centre.x - size / 2, top: centre.y - size / 2, width: size, height: size,
      display: 'flex', alignItems: 'center', justifyContent: 'center', textDecoration: 'none',
    }}>
      <BadgeArt position={position} size={size} glyphSize={Math.round(size * 0.41)} shadow />
    </Link>
  );
}

/** A position's badge artwork, or a lilac circle with a shield when it has none (or the image fails). */
function BadgeArt({ position, size, glyphSize, shadow = false }: {
  position: Position | null | undefined; size: number; glyphSize: number; shadow?: boolean;
}) {
  const [broken, setBroken] = useState(false);
  if (position?.badgeUrl && !broken) {
    return (
      <img
        src={uploadUrl(position.badgeUrl)}
        alt={position.name}
        onError={() => setBroken(true)}
        style={{
          width: size, height: size, objectFit: 'contain', display: 'block',
          filter: shadow ? 'drop-shadow(0 2px 4px rgba(46,16,101,.18))' : undefined,
        }}
      />
    );
  }
  return (
    <span aria-hidden style={{
      width: size, height: size, borderRadius: '50%', flexShrink: 0, display: 'flex', alignItems: 'center',
      justifyContent: 'center', background: STAFF.lilac, color: STAFF.violet, fontSize: glyphSize,
    }}>
      <FontAwesomeIcon icon={faShieldHalved} />
    </span>
  );
}

/** The level in this position: a star per level it has, lit up to mine, then the level in words. */
function LevelRow({ level, maxLevel }: { level: number; maxLevel: number }) {
  return (
    <div style={{ marginTop: 6, display: 'flex', alignItems: 'center', gap: 6 }}>
      <span aria-hidden style={{ display: 'inline-flex', gap: 2, fontSize: 14 }}>
        {Array.from({ length: maxLevel }, (_, i) => (
          <FontAwesomeIcon key={i} icon={faStar} data-filled={i < level} style={{ color: i < level ? '#F59E0B' : STAFF.track }} />
        ))}
      </span>
      <span style={{ fontSize: 13, fontWeight: 700, color: STAFF.dusk, fontVariantNumeric: 'tabular-nums' }}>Level {level}</span>
    </div>
  );
}

/** Under the trail: how many promotion missions are left, all done, or none set yet. */
function MissionsStrip({ done, total, allMet, nextName }: { done: number; total: number; allMet: boolean; nextName: string }) {
  const left = total - done;
  const strip = (background: string, children: ReactNode) => (
    <div style={{
      margin: '16px 16px 0', padding: '12px 14px', borderRadius: 16, background,
      display: 'flex', alignItems: 'center', gap: 10,
    }}>
      {children}
    </div>
  );
  if (total === 0) {
    return strip(STAFF.lilacSoft, (
      <span style={{ fontSize: 15, fontWeight: 600, color: STAFF.dusk }}>No missions set for {nextName} yet</span>
    ));
  }
  if (allMet) {
    return strip(DONE_BG, (
      <>
        <FontAwesomeIcon icon={faCircleCheck} aria-hidden style={{ fontSize: 16, color: DONE_TEXT }} />
        <span style={{ fontSize: 15, fontWeight: 700, color: DONE_TEXT }}>All {total} missions done</span>
      </>
    ));
  }
  return strip(STAFF.lilacSoft, (
    <>
      <FontAwesomeIcon icon={faShoePrints} aria-hidden style={{ fontSize: 16, color: STAFF.violet }} />
      <span style={{ flex: 1, fontSize: 15, fontWeight: 700, color: STAFF.plum }}>
        {left} {left === 1 ? 'mission' : 'missions'} to go
      </span>
      <span style={{ fontSize: 13, fontWeight: 700, color: STAFF.dusk, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
        {done} of {total} done
      </span>
    </>
  ));
}

/** The shared progress track: the lilac track, a fill from the left. */
function Track({ height, pct, fill }: { height: number; pct: number; fill: string }) {
  const width = Math.max(0, Math.min(100, pct));
  return (
    <div aria-hidden style={{
      flex: 1, minWidth: 0, height, borderRadius: STAFF_RADIUS.pill, background: STAFF.track, overflow: 'hidden',
    }}>
      <div className="tmcar-fill" style={{ width: `${width}%`, height: '100%', borderRadius: STAFF_RADIUS.pill, background: fill }} />
    </div>
  );
}

// ─── Sections ────────────────────────────────────────────────────────────────

function SectionHead({ title, link }: { title: string; link?: { to: string; label: string } }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
      <h2 style={{ ...STAFF_H2, margin: 0, paddingLeft: 2 }}>{title}</h2>
      {link && (
        <Link to={link.to} className="kc-press-text" style={{
          minHeight: 44, padding: '0 2px 0 12px', display: 'inline-flex', alignItems: 'center', gap: 4, flexShrink: 0,
          color: STAFF.violetText, fontSize: 14, fontWeight: 800, textDecoration: 'none', whiteSpace: 'nowrap',
        }}>
          {link.label}
          <FontAwesomeIcon icon={faChevronRight} aria-hidden style={{ fontSize: 11 }} />
        </Link>
      )}
    </div>
  );
}

function SkillBadgesSection({ teacherId, missions }: { teacherId: string; missions: MissionWithProgress[] }) {
  const hasMore = new Set(missions.map(m => m.category)).size > BADGE_TEASER_LIMIT;
  return (
    <section style={{ marginTop: 32 }}>
      <SectionHead
        title="Skill badges"
        link={hasMore ? { to: `/teachers/${teacherId}/my-career/skill-badges`, label: 'View all' } : undefined}
      />
      <div style={{ ...STAFF_CARD, padding: '22px 12px 16px' }}>
        <AchievementStrip missions={missions} compact limit={BADGE_TEASER_LIMIT} />
      </div>
    </section>
  );
}

function ActiveQuestsSection({ teacherId, missions }: { teacherId: string; missions: MissionWithProgress[] }) {
  const navigate = useNavigate();
  const board = `/teachers/${teacherId}/career/missions`;
  const [featured, ...rest] = missions;
  return (
    <section style={{ marginTop: 32 }}>
      <SectionHead title="Active quests" link={featured ? { to: board, label: 'View all missions' } : undefined} />
      {!featured ? (
        <StaffStateCard
          icon={faBolt}
          title="Pick your next focus"
          body="Pin a mission from the board to start growing the skills that unlock your next rank."
        >
          <StaffStatePill variant="secondary" onClick={() => navigate(board)}>Browse missions</StaffStatePill>
        </StaffStateCard>
      ) : (
        <>
          <FeaturedQuest mission={featured} />
          {rest.length > 0 && (
            <ul style={{ ...STAFF_CARD, margin: '12px 0 0', padding: 0, listStyle: 'none' }}>
              {rest.map(m => <QuestRow key={m.id} mission={m} />)}
            </ul>
          )}
        </>
      )}
    </section>
  );
}

// ─── Quests ──────────────────────────────────────────────────────────────────

const QUEST_STATE_WORDS: Record<QuestState, string | null> = { progress: null, review: 'in review', done: 'done' };

/** A quest's category, colours, progress and the row's spoken label — what both quest layouts show. */
function useQuestView(mission: MissionWithProgress, count?: (filled: number, total: number) => string) {
  const { getMeta } = useCategoryMeta();
  const cat = getMeta(mission.category);
  const progress = questProgress(mission);
  const shownCount = count ? count(progress.filled, progress.total) : progress.count;
  const label = [mission.title, shownCount, QUEST_STATE_WORDS[progress.state]].filter(Boolean).join(', ');
  return { cat, progress, count: shownCount, label };
}

/** A quest opens in full, read-only, when tapped. */
function QuestButton({ mission, label, className, style, children }: {
  mission: MissionWithProgress; label: string; className: string; style: CSSProperties; children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-label={label} className={className} style={{
        width: '100%', boxSizing: 'border-box', background: 'none', border: 'none', textAlign: 'left', font: 'inherit',
        color: 'inherit', cursor: 'pointer', ...style,
      }}>
        {children}
      </button>
      {open && <QuestDetailPopup mission={mission} onClose={() => setOpen(false)} />}
    </>
  );
}

const stepsCount = (filled: number, total: number) => `${filled} of ${total} ${total === 1 ? 'step' : 'steps'}`;

/** The top pinned quest, on its own card: its skill, the title in full, a bigger ring. */
function FeaturedQuest({ mission }: { mission: MissionWithProgress }) {
  const { cat, progress, count, label } = useQuestView(mission, stepsCount);
  return (
    <div style={STAFF_CARD}>
      <QuestButton mission={mission} label={label} className="tmcar-quest-btn kc-press-row kc-focus-in" style={{
        display: 'flex', alignItems: 'center', gap: 14, padding: '18px 16px 16px',
      }}>
        <RingTile size={64} icon={cat.icon} pct={progress.pct} arcColour={progress.fill} tile={categoryToneStyle(cat.color)} />
        <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', alignItems: 'flex-start' }}>
          <span aria-hidden style={{
            ...categoryToneStyle(cat.color), height: 24, padding: '0 10px', borderRadius: STAFF_RADIUS.pill,
            boxSizing: 'border-box', display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 700,
            maxWidth: '100%', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
          }}>
            <FontAwesomeIcon icon={cat.icon} style={{ fontSize: 11 }} />
            {cat.label}
          </span>
          <span style={{
            marginTop: 6, fontSize: 17, fontWeight: 800, lineHeight: 1.3, color: STAFF.plum,
            display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical', overflow: 'hidden',
          }}>
            {mission.title}
          </span>
          <span style={{ marginTop: 4, display: 'flex' }}>
            <QuestStateMark state={progress.state} count={count} />
          </span>
        </span>
        <FontAwesomeIcon icon={faChevronRight} aria-hidden style={{ fontSize: 12, color: STAFF.chevron, flexShrink: 0 }} />
      </QuestButton>
    </div>
  );
}

function QuestRow({ mission }: { mission: MissionWithProgress }) {
  const { cat, progress, count, label } = useQuestView(mission);
  return (
    <li className="tmcar-quest">
      <QuestButton mission={mission} label={label} className="tmcar-quest-btn kc-press-row kc-focus-in" style={{
        display: 'flex', alignItems: 'center', gap: 14, minHeight: 76, padding: '14px 16px',
      }}>
        <RingTile size={48} icon={cat.icon} pct={progress.pct} arcColour={progress.fill} tile={categoryToneStyle(cat.color)} />
        <span style={{ flex: 1, minWidth: 0 }}>
          <span style={{
            fontSize: 15, fontWeight: 700, lineHeight: 1.3, color: STAFF.plum,
            display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden',
          }}>
            {mission.title}
          </span>
          <span style={{ marginTop: 6, display: 'flex' }}>
            <QuestStateMark state={progress.state} count={count} />
          </span>
        </span>
        <FontAwesomeIcon icon={faChevronRight} aria-hidden style={{ fontSize: 12, color: STAFF.chevron, flexShrink: 0 }} />
      </QuestButton>
    </li>
  );
}

const STATE_PILL: CSSProperties = {
  height: 24, padding: '0 8px', borderRadius: STAFF_RADIUS.pill, boxSizing: 'border-box',
  display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 12, fontWeight: 700, whiteSpace: 'nowrap',
};

/** Under the title: the count while in progress; otherwise the state in words (the ring already shows how far). */
function QuestStateMark({ state, count }: { state: QuestState; count: string }) {
  if (state === 'review') {
    return <span style={{ ...STATE_PILL, background: STAFF.amberBg, color: STAFF.amberText }}>In review</span>;
  }
  if (state === 'done') {
    return (
      <span style={{ ...STATE_PILL, background: DONE_BG, color: DONE_TEXT }}>
        <FontAwesomeIcon icon={faCircleCheck} aria-hidden style={{ fontSize: 11 }} />
        Done
      </span>
    );
  }
  return (
    <span style={{ fontSize: 13, fontWeight: 700, color: STAFF.dusk, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
      {count}
    </span>
  );
}

/** A quest told in full, read-only: its skill, what it is, why it matters, how far it is. */
function QuestDetailPopup({ mission, onClose }: { mission: MissionWithProgress; onClose: () => void }) {
  const { getMeta } = useCategoryMeta();
  const cat = getMeta(mission.category);
  const tone = categoryTone(cat.color);
  const progress = questProgress(mission);

  return (
    <FormModal width={420} title={mission.title} onClose={onClose} cancelLabel="Close" accent={STAFF.violetText}>
      <span style={{
        ...categoryToneStyle(cat.color), height: 26, padding: '0 10px', borderRadius: STAFF_RADIUS.pill,
        boxSizing: 'border-box', display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 700,
      }}>
        <FontAwesomeIcon icon={cat.icon} aria-hidden style={{ fontSize: 12 }} />
        {cat.label}
      </span>
      {mission.description && (
        <p style={{ margin: '12px 0 0', fontSize: 15, lineHeight: 1.5, color: STAFF.ink, whiteSpace: 'pre-wrap' }}>
          {mission.description}
        </p>
      )}
      {mission.whyItMatters && (
        <div style={{
          marginTop: 16, padding: 14, borderRadius: STAFF_RADIUS.block,
          background: tone.tint, border: `1px solid ${tone.tintBorder}`,
        }}>
          <p style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 6, fontSize: 15, fontWeight: 800, color: tone.fg }}>
            <FontAwesomeIcon icon={faLightbulb} aria-hidden style={{ fontSize: 13 }} />
            Why this matters
          </p>
          <p style={{ margin: '4px 0 0', fontSize: 15, lineHeight: 1.5, color: STAFF.ink, whiteSpace: 'pre-wrap' }}>
            {mission.whyItMatters}
          </p>
        </div>
      )}
      <div style={{ marginTop: 16 }}>
        <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 10, marginBottom: 8 }}>
          <span style={{ fontSize: 15, fontWeight: 800, color: STAFF.plum }}>{progress.state === 'done' ? 'Done' : 'Progress'}</span>
          <span style={{ fontSize: 15, fontWeight: 700, color: STAFF.dusk, fontVariantNumeric: 'tabular-nums' }}>{progress.count}</span>
        </div>
        <div style={{ display: 'flex' }}><Track height={8} pct={progress.pct} fill={progress.fill} /></div>
      </div>
    </FormModal>
  );
}
