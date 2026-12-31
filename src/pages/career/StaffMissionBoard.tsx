import { useEffect, useMemo, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faBolt, faChevronDown, faRoad, faTriangleExclamation } from '@fortawesome/free-solid-svg-icons';
import { fetchTeacherCareer, type MissionCategory, type MissionWithProgress } from '../../api/career-missions.js';
import { useCategoryMeta } from '../../utils/missionCategoryIcons.js';
import { useMissionTargets } from '../../hooks/useMissionTargets.js';
import { useFailedLoad } from '../../hooks/useFailedLoad.js';
import LoadingSpinner from '../../components/common/LoadingSpinner.js';
import SegmentedControl from '../../components/common/SegmentedControl.js';
import { StaffStateCard, StaffStatePill } from '../../components/common/StaffStateCard.js';
import { STAFF, STAFF_CARD, STAFF_H2, STAFF_RADIUS } from '../../components/common/staffTheme.js';
import { categoryToneStyle } from '../../components/common/categoryTone.js';
import RingTile from '../../components/career/RingTile.js';
import { RewardsFrame } from '../rewards/rewardsUi.js';
import { QuestRow, QUEST_ROW_CSS } from '../TeacherMyCareerPage.js';
import MissionDetailPopup from './MissionDetailPopup.js';
import { groupMissions, sortMissions } from './missionBoardGroups.js';

// The Mission board in the staff app (/teachers/:id/career/missions; AUDIT page 1), the same at every width: a category
// dropdown beside the title (categories are HR's and can grow), four fixed views, then the missions in My career's quest
// rows under Required / Optional / Done — the whole list, "Show 5 more" past 10. A row opens the board's own pop-up,
// with pinning as before. HR's browse (?view=hr) keeps its own layout (TeacherMissionBoardPage).

type View = 'all' | 'required' | 'optional' | 'done';
const VIEWS: { key: View; label: string }[] = [
  { key: 'all', label: 'All' }, { key: 'required', label: 'Required' }, { key: 'optional', label: 'Optional' }, { key: 'done', label: 'Done' },
];
const ALL = 'ALL';
const FIRST_SHOWN = 10;
const MORE_STEP = 5;

const done = (m: MissionWithProgress) => m.progress?.status === 'COMPLETED';

export default function StaffMissionBoard() {
  const { id = '' } = useParams<{ id: string }>();
  const [params, setParams] = useSearchParams();
  const { categories, getMeta } = useCategoryMeta();
  const { isTargeted, toggle, canPinMore } = useMissionTargets(id);
  const career = useQuery({ queryKey: ['teacher-career', id], queryFn: () => fetchTeacherCareer(id), enabled: !!id });
  const { failed, retrying, retry } = useFailedLoad(career);
  const [view, setView] = useState<View>('all');
  const [openId, setOpenId] = useState<string | null>(null);

  const data = career.data;
  const currentPositionId = data?.currentPosition?.positionId ?? null;
  const missions = useMemo(() => sortMissions(data?.missions ?? []), [data?.missions]);
  const category = params.get('category') ?? ALL;
  const pick = (code: string) => setParams(p => {
    const next = new URLSearchParams(p);
    if (code === ALL) next.delete('category'); else next.set('category', code);
    return next;
  }, { replace: true });

  // Home's Current focus links straight to a mission (?focus=<id>): open it.
  const focusId = params.get('focus');
  useEffect(() => { if (focusId && missions.some(m => m.id === focusId)) setOpenId(focusId); }, [focusId, missions]);

  // The categories that have missions, by their shown name.
  const choices = useMemo(() => categories
    .filter(c => missions.some(m => m.category === c.code))
    .map(c => ({ code: c.code as string, name: getMeta(c.code).achievementName || getMeta(c.code).label }))
    .sort((a, b) => a.name.localeCompare(b.name)), [categories, missions, getMeta]);
  const inCategory = category === ALL ? missions : missions.filter(m => m.category === category);
  const groups = groupMissions(inCategory, currentPositionId);
  const open = openId ? missions.find(m => m.id === openId) ?? null : null;
  const categoryName = choices.find(c => c.code === category)?.name ?? null;

  const onLadder = !!data?.currentPosition && data.readiness?.isCurrentInLadder !== false;
  const action = data && onLadder && choices.length > 0 && (
    <CategorySelect value={category} choices={choices} onChange={pick} />
  );

  return (
    <RewardsFrame title="Mission board" action={action || undefined}>
      <style>{QUEST_ROW_CSS}</style>
      {failed ? (
        <StaffStateCard tone="error" title="Couldn’t load missions." action={{ label: 'Retry', onClick: retry, busy: retrying }} />
      ) : !data ? (
        <LoadingSpinner delay={250} label="Loading missions" />
      ) : !data.currentPosition ? (
        <StaffStateCard icon={faRoad} title="No position assigned" body="Ask HR to give you a position to start your missions." />
      ) : data.readiness?.isCurrentInLadder === false ? (
        // Missions here don't count toward a promotion, so they aren't listed as if they did (as the board before).
        <StaffStateCard icon={faTriangleExclamation} title="Your position isn’t on the career ladder." />
      ) : missions.length === 0 ? (
        <StaffStateCard icon={faBolt} title="No missions set for you yet." />
      ) : inCategory.length === 0 ? (
        <StaffStateCard icon={faBolt} title={`No missions in ${categoryName ?? 'this category'} yet.`}>
          <StaffStatePill variant="outline" onClick={() => pick(ALL)}>Show all categories</StaffStatePill>
        </StaffStateCard>
      ) : (
        <>
          <SegmentedControl<View> tone="staff" ariaLabel="Show" segments={VIEWS} value={view} onChange={setView} />
          {category !== ALL && categoryName && (
            <CategorySummary
              name={categoryName}
              code={category as MissionCategory}
              current={inCategory.filter(m => m.positionId === currentPositionId)}
            />
          )}
          <div style={{ display: 'grid', gap: 32, marginTop: 24 }}>
            {(view === 'all' || view === 'required') && <Group key={`r-${category}`} title="Required" missions={groups.required} onOpen={setOpenId} hideEmpty={view === 'all'} empty="No required missions left." />}
            {(view === 'all' || view === 'optional') && <Group key={`o-${category}`} title="Optional" missions={groups.optional} onOpen={setOpenId} hideEmpty={view === 'all'} empty="No optional missions left." />}
            {(view === 'all' || view === 'done') && <Group key={`d-${category}`} title="Done" missions={groups.done} onOpen={setOpenId} hideEmpty={view === 'all'} empty="Nothing done here yet." />}
          </div>
        </>
      )}

      {open && (
        <MissionDetailPopup
          mission={open}
          onClose={() => setOpenId(null)}
          isTargeted={isTargeted(open.id)}
          onToggleTarget={() => toggle(open.id)}
          canPinMore={canPinMore}
        />
      )}
    </RewardsFrame>
  );
}

/** The category's own card: its ring (this position's missions done), its name, and how many to go. */
function CategorySummary({ name, code, current }: { name: string; code: MissionCategory; current: MissionWithProgress[] }) {
  const { getMeta } = useCategoryMeta();
  const meta = getMeta(code);
  const total = current.length;
  const finished = current.filter(done).length;
  const left = total - finished;
  return (
    <div style={{ ...STAFF_CARD, display: 'flex', alignItems: 'center', gap: 14, padding: 16, marginTop: 16 }}>
      <RingTile size={64} icon={meta.icon} pct={total ? (finished / total) * 100 : 0} arcColour={left === 0 && total > 0 ? '#16A34A' : meta.color} tile={categoryToneStyle(meta.color)} />
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
          <h2 style={{ margin: 0, fontSize: 17, fontWeight: 800, color: STAFF.plum, lineHeight: 1.3, overflowWrap: 'anywhere' }}>{name}</h2>
          {total > 0 && <span style={{ fontSize: 13, fontWeight: 600, color: STAFF.dusk, fontVariantNumeric: 'tabular-nums' }}>{finished} of {total} done</span>}
        </div>
        <p style={{ margin: '4px 0 0', fontSize: 13, fontWeight: 700, color: left === 0 && total > 0 ? '#047857' : STAFF.violetText }}>
          {total === 0 ? 'None for your position yet' : left === 0 ? 'All done' : `${left} ${left === 1 ? 'mission' : 'missions'} to go`}
        </p>
      </div>
    </div>
  );
}

/** One group: its heading and count, the quest rows in one card, "Show 5 more" past 10. */
function Group({ title, missions, onOpen, hideEmpty, empty }: {
  title: string; missions: MissionWithProgress[]; onOpen: (id: string) => void; hideEmpty: boolean; empty: string;
}) {
  const [shown, setShown] = useState(FIRST_SHOWN);
  if (missions.length === 0 && hideEmpty) return null;
  const headingId = `missions-${title.toLowerCase()}`;
  return (
    <section aria-labelledby={headingId}>
      <h2 id={headingId} style={{ ...STAFF_H2, margin: '0 2px 12px' }}>
        {title} <span style={{ fontSize: 15, fontWeight: 600, color: STAFF.dusk }}>· {missions.length}</span>
      </h2>
      {missions.length === 0 ? (
        <p style={{ ...STAFF_CARD, margin: 0, padding: 16, fontSize: 15, color: STAFF.dusk }}>{empty}</p>
      ) : (
        <>
          <ul style={{ ...STAFF_CARD, margin: 0, padding: 0, listStyle: 'none' }}>
            {missions.slice(0, shown).map(m => <QuestRow key={m.id} mission={m} onOpen={() => onOpen(m.id)} />)}
          </ul>
          {missions.length > shown && (
            <div style={{ marginTop: 12 }}>
              <StaffStatePill variant="secondary" onClick={() => setShown(n => n + MORE_STEP)}>
                Show {Math.min(MORE_STEP, missions.length - shown)} more
              </StaffStatePill>
            </div>
          )}
        </>
      )}
    </section>
  );
}

/** "All categories" or one, in the staff pill (as Timetable's "Whose timetable"): the native list underneath. */
function CategorySelect({ value, choices, onChange }: { value: string; choices: { code: string; name: string }[]; onChange: (code: string) => void }) {
  const shown = choices.find(c => c.code === value)?.name ?? 'All categories';
  return (
    <span className="kc-select-pill kc-press" style={{
      position: 'relative', display: 'inline-flex', alignItems: 'center', gap: 8, minWidth: 0, minHeight: 44, padding: '0 16px',
      boxSizing: 'border-box', borderRadius: STAFF_RADIUS.pill, background: STAFF.card, color: STAFF.violetText, fontSize: 15, fontWeight: 800,
    }}>
      <span style={{ maxWidth: 220, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{shown}</span>
      <FontAwesomeIcon icon={faChevronDown} aria-hidden style={{ flex: 'none', fontSize: 11 }} />
      {/* fontSize 16: iOS zooms into a focused field under 16 px. */}
      <select aria-label="Category" value={choices.some(c => c.code === value) ? value : ALL} onChange={e => onChange(e.target.value)} className="in-frame"
        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', margin: 0, opacity: 0, appearance: 'none', WebkitAppearance: 'none', fontSize: 16, cursor: 'pointer' }}>
        <option value={ALL}>All categories</option>
        {choices.map(c => <option key={c.code} value={c.code}>{c.name}</option>)}
      </select>
    </span>
  );
}
