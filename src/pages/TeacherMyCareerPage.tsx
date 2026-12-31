import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faChevronRight, faShieldHalved, faCircleCheck, faRoad, faBolt, faStar, faLightbulb, faCheck,
} from '@fortawesome/free-solid-svg-icons';
import { fetchTeacherCareer, MissionWithProgress, TeacherCareerData } from '../api/career-missions.js';
import { Position } from '../types/index.js';
import { uploadUrl } from '../api/upload.js';
import { useMissionTargets } from '../hooks/useMissionTargets.js';
import { useFailedLoad } from '../hooks/useFailedLoad.js';
import { AchievementStrip } from '../components/career/AchievementStrip.js';
import RingTile, { RING_TILE_CSS } from '../components/career/RingTile.js';
import { useCategoryMeta } from '../utils/missionCategoryIcons.js';
import {
  DONE_FILL, pickFocusMissions, questProgress, type QuestState,
} from './myCareerLogic.js';
import { readSeenCount, writeSeenCount } from '../utils/careerSeen.js';
import { isOthersStaffApp } from '../utils/staffAppWindow.js';
import { readSignedInUser } from '../utils/signedInUser.js';
import { TEACHER_CONTENT_TOP } from '../components/common/TeacherTopBar.js';
import LoadingSpinner from '../components/common/LoadingSpinner.js';
import FormModal from '../components/common/FormModal.js';
import StaffCoverColour from '../components/common/StaffCoverColour.js';
import { StaffStateCard, StaffStatePill, RefreshFailedLine } from '../components/common/StaffStateCard.js';
import { STAFF, STAFF_CARD, STAFF_H1, STAFF_H2, STAFF_RADIUS } from '../components/common/staffTheme.js';
import { categoryTone, categoryToneStyle } from '../components/common/categoryTone.js';

// The staff app's career hub (v7, "gamified but calm", 2026-12-31): my badge in the centre, lit on the soft cover, with
// my title under it — what I'm proud of — then the next step only, one strip with the next badge and a stepping stone
// per promotion mission (the full ladder is the career map); which skills I've shown (Skill badges, quiet medals); and
// what to do next (Active quests, the pinned missions, the top one featured). The only excitement: the badge's entrance,
// the stones, the rings, and one gentle pulse for a mission done since my last visit.
// The principal's wide view is /teachers/:id/career.

const DONE_TEXT = '#047857';
const DONE_BG = '#DCFCE7';
const BADGE_TEASER_LIMIT = 3;

/** The quest rows' hairlines (past the ring), hover tint and rings — for any page showing QuestRow. */
export const QUEST_ROW_CSS = `
  .tmcar-quest { position: relative; }
  .tmcar-quest + .tmcar-quest::before { content: ''; position: absolute; top: 0; left: 78px; right: 0; height: 1px; background: ${STAFF.hairline}; }
  @media (hover: hover) { .tmcar-quest-btn:hover { background: ${STAFF.lilacSoft} !important; } }
  ${RING_TILE_CSS}
`;

const PAGE_CSS = `
  @media (prefers-reduced-motion: no-preference) {
    .tmcar-badge .tmcar-hero-in { transition: transform 120ms ease-out; }
    .tmcar-badge:active .tmcar-hero-in { transform: scale(0.97); transition: none; }
    .tmcar-fill { transition: width 300ms ease-out; }
    .tmcar-stone-pulse { animation: tmcar-stone-pulse 400ms cubic-bezier(.2,.8,.2,1); }
    .tmcar-hero-in { animation: tmcar-hero-in 360ms cubic-bezier(.2,.8,.2,1) backwards; }
  }
  @keyframes tmcar-hero-in { from { transform: scale(.92); opacity: 0; } }
  @keyframes tmcar-stone-pulse {
    0% { transform: scale(1); box-shadow: 0 0 0 2px rgba(124,58,237,.35); }
    50% { transform: scale(1.25); }
    100% { transform: scale(1); box-shadow: 0 0 0 2px rgba(124,58,237,0); }
  }
  ${QUEST_ROW_CSS}
`;

export default function TeacherMyCareerPage() {
  const { id } = useParams<{ id: string }>();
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
        <h1 style={{ ...STAFF_H1, paddingLeft: 4, margin: '0 0 16px' }}>My career</h1>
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

// ─── Hero: my badge and title, and the next step ────────────────────────────

const HERO_BADGE = 120;
const NEXT_BADGE = 44;
/** Past this many characters the title steps down a size, so a long one wraps to two balanced lines. */
const LONG_TITLE = 22;
/** Up to this many promotion missions the next step has a stone for each; past it, a bar. */
const STONE_LIMIT = 7;
const STONE = { slot: 16, done: 16, todo: 14 } as const;
const PULSE_STAGGER_MS = 80;

function CareerHero({ teacherId, career }: { teacherId: string; career: TeacherCareerData }) {
  const { teacher, currentPosition, nextPosition, readiness } = career;
  const isFinalStage = readiness.isFinalStage ?? (!!currentPosition && !nextPosition);
  const isCurrentInLadder = readiness.isCurrentInLadder ?? true;
  // The next step shows whenever there is one, even before any promotion missions are set for it (user, 2026-12-28).
  const showNext = !!currentPosition && isCurrentInLadder && !isFinalStage && !!nextPosition;
  const level = teacher.level != null && (currentPosition?.maxLevel ?? 0) > 0
    ? { level: teacher.level, maxLevel: currentPosition!.maxLevel }
    : null;
  const journey = `/teachers/${teacherId}/my-career/journey`;
  const title = currentPosition?.name ?? 'Not assigned';

  // Two cards (AUDIT Q2, user 2026-12-31): who I am — cover, badge, title, level — then, when there is one, the next step.
  return (
    <>
    <section style={{
      ...STAFF_CARD, borderRadius: STAFF_RADIUS.hero, padding: '0 0 24px', position: 'relative', overflow: 'hidden',
    }}>
      <StaffCoverColour height={184} />
      <HeroStage to={journey} position={currentPosition} />
      <h2 style={{
        margin: 0, padding: '0 24px', textAlign: 'center', fontSize: title.length > LONG_TITLE ? 22 : 26, fontWeight: 800,
        letterSpacing: '-0.02em', lineHeight: 1.15, color: currentPosition ? STAFF.plum : STAFF.dusk,
        textWrap: 'balance', overflowWrap: 'anywhere', position: 'relative',
      }}>
        {title}
      </h2>
      {level && <LevelRow {...level} />}
    </section>
      {showNext && (
        <NextStrip teacherId={teacherId} current={currentPosition!} next={nextPosition!} missions={readiness.missions}>
          {/* Left-aligned with the words above it (centred under left-aligned content looks adrift). */}
          <div style={{ marginTop: 16, display: 'flex' }}>
            <Link to={journey} className="kc-press" style={{
              minHeight: 44, padding: '0 16px', borderRadius: STAFF_RADIUS.pill, boxSizing: 'border-box',
              display: 'inline-flex', alignItems: 'center', gap: 8, background: STAFF.lilac, color: STAFF.violetText,
              fontSize: 15, fontWeight: 800, textDecoration: 'none', whiteSpace: 'nowrap',
            }}>
              <FontAwesomeIcon icon={faRoad} aria-hidden style={{ fontSize: 14 }} />
              View career map
            </Link>
          </div>
        </NextStrip>
      )}
    </>
  );
}

/** My badge in the spotlight, standing on its shadow — the way into the career journey. */
function HeroStage({ to, position }: { to: string; position: Position | null | undefined }) {
  return (
    <div style={{ position: 'relative', height: 160 }}>
      <span aria-hidden style={{
        position: 'absolute', width: 200, height: 200, left: '50%', marginLeft: -100, top: -16, borderRadius: '50%',
        background: 'radial-gradient(closest-side, #fff 0, #fff 56%, rgba(255,255,255,0) 100%)',
      }} />
      <span aria-hidden style={{
        position: 'absolute', width: 88, height: 14, left: '50%', marginLeft: -44, top: 138, borderRadius: '50%',
        background: 'radial-gradient(closest-side, rgba(46,16,101,.16), rgba(46,16,101,0))',
      }} />
      <Link to={to} aria-label="Open career journey" className="tmcar-badge" style={{
        position: 'absolute', left: '50%', marginLeft: -HERO_BADGE / 2, top: 24, width: HERO_BADGE, height: HERO_BADGE,
        display: 'flex', alignItems: 'center', justifyContent: 'center', textDecoration: 'none',
      }}>
        {/* The entrance sits on the artwork itself, so the multiply blend still reaches the spotlight behind it. */}
        <BadgeArt position={position} size={HERO_BADGE} className="tmcar-hero-in" blend />
      </Link>
    </div>
  );
}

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

type MissionCount = TeacherCareerData['readiness']['missions'];

/**
 * The way to the next position, a white card of its own under the hero: its badge, its name, how many missions are left,
 * a stone for each (a bar past 7), then `children` (the way to the career map).
 */
function NextStrip({ teacherId, current, next, missions, children }: {
  teacherId: string; current: Position; next: Position; missions: MissionCount; children?: ReactNode;
}) {
  const { completed: done, total } = missions;
  const complete = total > 0 && missions.met;
  const seenBefore = useMissionsSeenBefore(teacherId, done);
  const label = trailLabel(current.name, next.name, done, total, complete);

  return (
    <section aria-label={`Next: ${next.name}`} style={{ ...STAFF_CARD, marginTop: 12, padding: 16 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <span aria-hidden style={{ flexShrink: 0, opacity: complete ? 1 : 0.55, filter: complete ? undefined : 'grayscale(.5)' }}>
          <BadgeArt position={next} size={NEXT_BADGE} />
        </span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 12, fontWeight: 600, color: STAFF.dusk }}>Next</div>
          <div style={{ ...TWO_LINES, fontSize: 16, fontWeight: 800, lineHeight: 1.25, color: STAFF.plum }}>{next.name}</div>
          <MissionsLeft done={done} total={total} complete={complete} />
        </div>
      </div>
      {total > 0 && total <= STONE_LIMIT && (
        <StoneRow label={label} done={done} total={total} complete={complete} seenBefore={seenBefore} />
      )}
      {total > STONE_LIMIT && (
        <div role="img" aria-label={label} style={{ marginTop: 14, display: 'flex' }}>
          <Track height={6} pct={(done / total) * 100} fill={complete ? DONE_FILL : STAFF.violet} />
        </div>
      )}
      {children}
    </section>
  );
}

const TWO_LINES: CSSProperties = {
  display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden', overflowWrap: 'anywhere',
};

function trailLabel(currentName: string, nextName: string, done: number, total: number, allMet: boolean) {
  const progress = total === 0 ? 'no promotion missions set yet'
    : allMet ? `all ${total} promotion missions done`
    : `${done} of ${total} promotion missions done`;
  return `${currentName} to ${nextName}: ${progress}`;
}

/** Under the next position's name: how many promotion missions are left, all done, or none set yet. */
function MissionsLeft({ done, total, complete }: { done: number; total: number; complete: boolean }) {
  const line: CSSProperties = { marginTop: 2, fontSize: 13, fontWeight: 700 };
  if (total === 0) return <div style={{ ...line, fontWeight: 600, color: STAFF.dusk }}>No missions set yet</div>;
  if (complete) {
    return (
      <div style={{ ...line, display: 'flex', alignItems: 'center', gap: 5, color: DONE_TEXT }}>
        <FontAwesomeIcon icon={faCircleCheck} aria-hidden style={{ fontSize: 12 }} />
        <span>{`All ${total} missions done`}</span>
      </div>
    );
  }
  const left = total - done;
  return <div style={{ ...line, color: STAFF.violetText }}>{`${left} ${left === 1 ? 'mission' : 'missions'} to go`}</div>;
}

/** A stone per promotion mission in a straight row, on a dotted track; a solid run joins the done ones. */
function StoneRow({ label, done, total, complete, seenBefore }: {
  label: string; done: number; total: number; complete: boolean; seenBefore: number | null;
}) {
  const inset = STONE.slot / 2;
  return (
    <div role="img" aria-label={label} style={{
      marginTop: 14, height: STONE.slot, position: 'relative', display: 'flex', alignItems: 'center',
      justifyContent: total === 1 ? 'center' : 'space-between',
    }}>
      <span aria-hidden style={{ position: 'absolute', left: inset, right: inset, top: 7, borderTop: `2px dotted ${STAFF.track}` }} />
      {done >= 2 && (
        <span aria-hidden style={{
          position: 'absolute', left: inset, top: 6.5, height: 3, borderRadius: 2,
          width: `calc((100% - ${STONE.slot}px) * ${(done - 1) / (total - 1)})`,
          background: complete ? DONE_FILL : STAFF.violet,
        }} />
      )}
      {Array.from({ length: total }, (_, i) => (
        <Stone
          key={i}
          done={i < done}
          complete={complete}
          pulseDelay={seenBefore != null && i >= seenBefore && i < done ? (i - seenBefore) * PULSE_STAGGER_MS : null}
        />
      ))}
    </div>
  );
}

/** A stepping stone: done, a violet one with a tick (green once every mission is done); to do, a white one ringed. */
function Stone({ done, complete, pulseDelay }: { done: boolean; complete: boolean; pulseDelay: number | null }) {
  const size = done ? STONE.done : STONE.todo;
  return (
    <span style={{
      position: 'relative', width: STONE.slot, height: STONE.slot, flexShrink: 0,
      display: 'flex', alignItems: 'center', justifyContent: 'center',
    }}>
      <span
        className={pulseDelay != null ? 'tmcar-stone-pulse' : undefined}
        style={{
          width: size, height: size, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center',
          color: '#fff', fontSize: 8, background: done ? (complete ? DONE_FILL : STAFF.violet) : '#fff',
          boxShadow: done ? undefined : `inset 0 0 0 2px ${STAFF.track}`,
          animationDelay: pulseDelay ? `${pulseDelay}ms` : undefined,
        }}
      >
        {done && <FontAwesomeIcon icon={faCheck} />}
      </span>
    </span>
  );
}

/**
 * A position's badge artwork, or a lilac circle with a shield when it has none (or the image fails). `blend` multiplies
 * the picture into what's behind it, so a badge uploaded on a white square melts into the spotlight.
 */
function BadgeArt({ position, size, className, blend = false }: {
  position: Position | null | undefined; size: number; className?: string; blend?: boolean;
}) {
  const [broken, setBroken] = useState(false);
  if (position?.badgeUrl && !broken) {
    return (
      <img
        src={uploadUrl(position.badgeUrl)}
        alt={position.name}
        onError={() => setBroken(true)}
        className={className}
        style={{
          width: size, height: size, objectFit: 'contain', display: 'block', mixBlendMode: blend ? 'multiply' : undefined,
        }}
      />
    );
  }
  return (
    <span aria-hidden className={className} style={{
      width: size, height: size, borderRadius: '50%', flexShrink: 0, display: 'flex', alignItems: 'center',
      justifyContent: 'center', background: STAFF.lilac, color: STAFF.violet, fontSize: Math.round(size * 0.41),
    }}>
      <FontAwesomeIcon icon={faShieldHalved} />
    </span>
  );
}

/** The level in this position: a star per level it has, lit up to mine, with the level in words under them (user 2026-12-31). */
function LevelRow({ level, maxLevel }: { level: number; maxLevel: number }) {
  return (
    <div style={{ marginTop: 8, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
      <span aria-hidden style={{ display: 'inline-flex', gap: 3, fontSize: 15 }}>
        {Array.from({ length: maxLevel }, (_, i) => (
          <FontAwesomeIcon key={i} icon={faStar} data-filled={i < level} style={{ color: i < level ? '#F59E0B' : STAFF.track }} />
        ))}
      </span>
      <span style={{ fontSize: 13, fontWeight: 700, color: STAFF.dusk, fontVariantNumeric: 'tabular-nums' }}>Level {level}</span>
    </div>
  );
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

/** A quest opens in full, read-only, when tapped — or, given `onOpen`, in the caller's own pop-up (the Mission board's). */
function QuestButton({ mission, label, className, style, onOpen, children }: {
  mission: MissionWithProgress; label: string; className: string; style: CSSProperties; onOpen?: () => void; children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={onOpen ?? (() => setOpen(true))} aria-label={label} className={className} style={{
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

/** The top pinned quest, on its own card: the title in full and a bigger ring (its skill shows only as the ring's icon, user 2026-12-31). */
function FeaturedQuest({ mission }: { mission: MissionWithProgress }) {
  const { cat, progress, count, label } = useQuestView(mission, stepsCount);
  return (
    <div style={STAFF_CARD}>
      <QuestButton mission={mission} label={label} className="tmcar-quest-btn kc-press-row kc-focus-in" style={{
        display: 'flex', alignItems: 'center', gap: 14, padding: 16,
      }}>
        <RingTile size={64} icon={cat.icon} pct={progress.pct} arcColour={progress.fill} tile={categoryToneStyle(cat.color)} />
        <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', alignItems: 'flex-start' }}>
          <span style={{
            fontSize: 17, fontWeight: 800, lineHeight: 1.3, color: STAFF.plum,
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

/** One quest in a list (an <li>; the list's page includes QUEST_ROW_CSS). */
export function QuestRow({ mission, onOpen }: { mission: MissionWithProgress; onOpen?: () => void }) {
  const { cat, progress, count, label } = useQuestView(mission);
  return (
    <li className="tmcar-quest">
      <QuestButton mission={mission} label={label} onOpen={onOpen} className="tmcar-quest-btn kc-press-row kc-focus-in" style={{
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
