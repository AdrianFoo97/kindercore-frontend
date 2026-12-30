import { useMemo, useState, type CSSProperties } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faChevronRight, faShieldHalved, faCircleCheck, faRoad, faBolt, faStar, faLightbulb,
} from '@fortawesome/free-solid-svg-icons';
import { fetchTeacherCareer, MissionWithProgress, TeacherCareerData } from '../api/career-missions.js';
import { Position } from '../types/index.js';
import { uploadUrl } from '../api/upload.js';
import { useMissionTargets } from '../hooks/useMissionTargets.js';
import { useFailedLoad } from '../hooks/useFailedLoad.js';
import { useIsMobile } from '../hooks/useIsMobile.js';
import { AchievementStrip } from '../components/career/AchievementStrip.js';
import { useCategoryMeta } from '../utils/missionCategoryIcons.js';
import { TEACHER_CONTENT_TOP } from '../components/common/TeacherTopBar.js';
import LoadingSpinner from '../components/common/LoadingSpinner.js';
import FormModal from '../components/common/FormModal.js';
import { StaffStateCard, StaffStatePill, RefreshFailedLine } from '../components/common/StaffStateCard.js';
import { STAFF, STAFF_CARD, STAFF_H1, STAFF_H2, STAFF_RADIUS } from '../components/common/staffTheme.js';
import { categoryTone, categoryToneStyle } from '../components/common/categoryTone.js';

// The staff app's career hub (v5): where am I (the hero: badge, position, level), how far to the next one (the
// badge-to-badge path), which skills I've shown (Skill badges) and what to do next (Active quests, the pinned missions).
// The principal's wide view is /teachers/:id/career.

const DONE_FILL = '#16A34A';
const DONE_TEXT = '#047857';
const DONE_BG = '#DCFCE7';
const REVIEW_FILL = '#D97706';
const FOCUS_LIMIT = 3;
const BADGE_TEASER_LIMIT = 3;
/** Up to this many promotion missions the bar is one segment each; past it, one bar. */
const SEGMENT_LIMIT = 7;

const PAGE_CSS = `
  @media (prefers-reduced-motion: no-preference) {
    .tmcar-badge { transition: transform 120ms ease-out; }
    .tmcar-badge:active { transform: scale(0.97); transition: none; }
    .tmcar-fill { transition: width 300ms ease-out; }
  }
  .tmcar-quest { position: relative; }
  .tmcar-quest + .tmcar-quest::before { content: ''; position: absolute; top: 0; left: 76px; right: 0; height: 1px; background: ${STAFF.hairline}; }
  @media (hover: hover) { .tmcar-quest-btn:hover { background: ${STAFF.lilacSoft} !important; } }
`;

/** Pinned missions first by what's still to do, then high priority and required, then the board's order. */
function pickFocusMissions(missions: MissionWithProgress[], isTargeted: (id: string) => boolean) {
  const rank = (m: MissionWithProgress) => (m.highPriority ? 0 : 1) + (m.required ? 0 : 2);
  const done = (m: MissionWithProgress) => (m.progress?.status === 'COMPLETED' ? 1 : 0);
  return missions
    .filter(m => isTargeted(m.id))
    .sort((a, b) => done(a) - done(b) || rank(a) - rank(b) || a.displayOrder - b.displayOrder)
    .slice(0, FOCUS_LIMIT);
}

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

// ─── Hero: who I am, and the path to the next position ──────────────────────

function CareerHero({ teacherId, career }: { teacherId: string; career: TeacherCareerData }) {
  const { teacher, currentPosition, nextPosition, readiness } = career;
  const isFinalStage = readiness.isFinalStage ?? (!!currentPosition && !nextPosition);
  const isCurrentInLadder = readiness.isCurrentInLadder ?? true;
  // The next step shows whenever there is one, even before any promotion missions are set for it (user, 2026-12-28).
  const showPath = !!currentPosition && isCurrentInLadder && !isFinalStage && !!nextPosition;
  const showLevel = teacher.level != null && (currentPosition?.maxLevel ?? 0) > 0;
  const journey = `/teachers/${teacherId}/my-career/journey`;

  return (
    <section style={{
      ...STAFF_CARD, borderRadius: STAFF_RADIUS.hero, padding: '24px 16px 20px',
      display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, textAlign: 'center',
    }}>
      <Link to={journey} aria-label="Open career journey" className="tmcar-badge" style={{
        width: 96, height: 96, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center',
        textDecoration: 'none',
      }}>
        <BadgeArt position={currentPosition} size={88} glyphSize={36} shadow />
      </Link>
      <h2 style={{
        margin: '4px 0 0', fontSize: 24, fontWeight: 800, letterSpacing: '-0.02em', lineHeight: 1.15,
        color: currentPosition ? STAFF.plum : STAFF.dusk,
      }}>
        {currentPosition?.name ?? 'Not assigned'}
      </h2>
      {showLevel && <LevelPill level={teacher.level!} />}
      {showPath && (
        <>
          <div aria-hidden style={{ alignSelf: 'stretch', margin: '12px -16px', borderTop: `1px solid ${STAFF.hairline}` }} />
          <PromotionPath
            current={currentPosition!}
            next={nextPosition!}
            done={readiness.missions.completed}
            total={readiness.missions.total}
            allMet={readiness.missions.met}
          />
          <Link to={journey} className="kc-press" style={{
            marginTop: 16, minHeight: 44, padding: '0 18px', borderRadius: STAFF_RADIUS.pill, boxSizing: 'border-box',
            display: 'inline-flex', alignItems: 'center', gap: 8, background: STAFF.lilac, color: STAFF.violetText,
            fontSize: 15, fontWeight: 800, textDecoration: 'none', whiteSpace: 'nowrap',
          }}>
            <FontAwesomeIcon icon={faRoad} aria-hidden style={{ fontSize: 14 }} />
            View career map
          </Link>
        </>
      )}
    </section>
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
          width: size, height: size, objectFit: 'contain',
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

function LevelPill({ level }: { level: number }) {
  return (
    <span style={{
      height: 28, padding: '0 12px', borderRadius: STAFF_RADIUS.pill, boxSizing: 'border-box',
      display: 'inline-flex', alignItems: 'center', gap: 6, background: STAFF.lilac, color: STAFF.violetText,
      fontSize: 13, fontWeight: 800, fontVariantNumeric: 'tabular-nums',
    }}>
      <FontAwesomeIcon icon={faStar} aria-hidden style={{ fontSize: 12, color: '#D97706' }} />
      Level {level}
    </span>
  );
}

/** The current badge, the steps (one per promotion mission), the next badge; then the count in words. */
function PromotionPath({ current, next, done, total, allMet }: {
  current: Position; next: Position; done: number; total: number; allMet: boolean;
}) {
  const summary = allMet ? `All ${total} promotion missions done` : `${done} of ${total} promotion missions done`;
  return (
    <div style={{ alignSelf: 'stretch' }}>
      <div style={{ display: 'grid', gridTemplateColumns: '88px 1fr 88px', columnGap: 8, alignItems: 'start' }}>
        <PathStop position={current} nameColour={STAFF.ink} />
        <div style={{ marginTop: 16 }}>
          {total === 0
            ? <PathLine />
            : <PathBar done={done} total={total} allMet={allMet} label={`${done} of ${total} promotion missions done`} />}
        </div>
        <PathStop position={next} nameColour={STAFF.violetText} />
      </div>
      {total > 0 && (
        <p style={{
          margin: '12px 0 0', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
          fontSize: 13, fontWeight: 700, fontVariantNumeric: 'tabular-nums', color: allMet ? DONE_TEXT : STAFF.dusk,
        }}>
          {allMet && <FontAwesomeIcon icon={faCircleCheck} aria-hidden style={{ fontSize: 13 }} />}
          {summary}
        </p>
      )}
    </div>
  );
}

function PathStop({ position, nameColour }: { position: Position; nameColour: string }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
      <span style={{ width: 44, height: 44, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <BadgeArt position={position} size={44} glyphSize={18} />
      </span>
      <span style={{
        marginTop: 6, fontSize: 13, fontWeight: 700, lineHeight: 1.25, color: nameColour, textAlign: 'center',
        display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden', overflowWrap: 'anywhere',
      }}>
        {position.name}
      </span>
    </div>
  );
}

/** No promotion missions yet: just the way on, a thin line and a chevron. */
function PathLine() {
  return (
    <div aria-hidden style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
      <div style={{ flex: 1, height: 2, borderRadius: STAFF_RADIUS.pill, background: STAFF.track }} />
      <FontAwesomeIcon icon={faChevronRight} style={{ fontSize: 12, color: STAFF.chevron }} />
    </div>
  );
}

function PathBar({ done, total, allMet, label }: { done: number; total: number; allMet: boolean; label: string }) {
  const fill = allMet ? DONE_FILL : STAFF.violet;
  if (total > SEGMENT_LIMIT) {
    return <Track height={12} pct={(done / total) * 100} fill={fill} role="img" label={label} />;
  }
  return (
    <div role="img" aria-label={label} style={{ display: 'flex', gap: 4 }}>
      {Array.from({ length: total }, (_, i) => (
        <span key={i} style={{ flex: 1, height: 12, borderRadius: STAFF_RADIUS.pill, background: i < done ? fill : STAFF.track }} />
      ))}
    </div>
  );
}

/** The shared progress track: the lilac track, a fill from the left. */
function Track({ height, pct, fill, role, label }: { height: number; pct: number; fill: string; role?: 'img'; label?: string }) {
  const width = Math.max(0, Math.min(100, pct));
  return (
    <div role={role} aria-label={label} aria-hidden={role ? undefined : true} style={{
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
      <div style={{ ...STAFF_CARD, padding: '16px 16px 8px' }}>
        <AchievementStrip missions={missions} compact limit={BADGE_TEASER_LIMIT} />
      </div>
    </section>
  );
}

function ActiveQuestsSection({ teacherId, missions }: { teacherId: string; missions: MissionWithProgress[] }) {
  const navigate = useNavigate();
  const board = `/teachers/${teacherId}/career/missions`;
  return (
    <section style={{ marginTop: 32 }}>
      <SectionHead title="Active quests" link={{ to: board, label: 'View all missions' }} />
      {missions.length === 0 ? (
        <StaffStateCard
          icon={faBolt}
          title="Pick your next focus"
          body="Pin a mission from the board to start growing the skills that unlock your next rank."
        >
          <StaffStatePill variant="secondary" onClick={() => navigate(board)}>Browse missions</StaffStatePill>
        </StaffStateCard>
      ) : (
        <ul style={{ ...STAFF_CARD, margin: 0, padding: 0, listStyle: 'none' }}>
          {missions.map(m => <QuestRow key={m.id} mission={m} />)}
        </ul>
      )}
    </section>
  );
}

// ─── Quests ──────────────────────────────────────────────────────────────────

type QuestState = 'progress' | 'review' | 'done';

/** How far a mission is: its evidence filled out of what it asks for (a done mission counts as full). */
function questProgress(mission: MissionWithProgress) {
  const status = mission.progress?.status;
  const state: QuestState = status === 'COMPLETED' ? 'done' : status === 'UNDER_REVIEW' ? 'review' : 'progress';
  const total = Math.max(1, mission.progress?.evidenceTotal ?? 1);
  const filled = state === 'done' ? total : (mission.progress?.evidenceCount ?? 0);
  const fill = state === 'done' ? DONE_FILL : state === 'review' ? REVIEW_FILL : STAFF.violet;
  return { state, filled, total, pct: (filled / total) * 100, fill, count: `${filled} of ${total}` };
}

const QUEST_STATE_WORDS: Record<QuestState, string | null> = { progress: null, review: 'in review', done: 'done' };

function QuestRow({ mission }: { mission: MissionWithProgress }) {
  const { getMeta } = useCategoryMeta();
  const cat = getMeta(mission.category);
  const progress = questProgress(mission);
  const [open, setOpen] = useState(false);
  const words = QUEST_STATE_WORDS[progress.state];
  const label = [mission.title, progress.count, words].filter(Boolean).join(', ');

  return (
    <li className="tmcar-quest">
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={label}
        className="tmcar-quest-btn kc-press-row kc-focus-in"
        style={{
          display: 'flex', alignItems: 'center', gap: 16, width: '100%', minHeight: 76, padding: '14px 16px',
          boxSizing: 'border-box', background: 'none', border: 'none', textAlign: 'left', font: 'inherit',
          color: 'inherit', cursor: 'pointer',
        }}
      >
        <span aria-hidden style={{
          ...categoryToneStyle(cat.color), width: 44, height: 44, borderRadius: '50%', flexShrink: 0,
          display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18,
        }}>
          <FontAwesomeIcon icon={cat.icon} />
        </span>
        <span style={{ flex: 1, minWidth: 0 }}>
          <span style={{
            fontSize: 15, fontWeight: 700, lineHeight: 1.3, color: STAFF.plum,
            display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden',
          }}>
            {mission.title}
          </span>
          <span style={{ marginTop: 10, display: 'flex', alignItems: 'center', gap: 10 }}>
            <Track height={8} pct={progress.pct} fill={progress.fill} />
            <QuestStateMark state={progress.state} count={progress.count} />
          </span>
        </span>
        <FontAwesomeIcon icon={faChevronRight} aria-hidden style={{ fontSize: 12, color: STAFF.chevron, flexShrink: 0 }} />
      </button>
      {open && <QuestDetailPopup mission={mission} onClose={() => setOpen(false)} />}
    </li>
  );
}

const STATE_PILL: CSSProperties = {
  height: 24, padding: '0 8px', borderRadius: STAFF_RADIUS.pill, boxSizing: 'border-box',
  display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 12, fontWeight: 700, whiteSpace: 'nowrap',
};

/** Beside the bar: the count while in progress; otherwise the state in words (the bar already shows how far). */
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
