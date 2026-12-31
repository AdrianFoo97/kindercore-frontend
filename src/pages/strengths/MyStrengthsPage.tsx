import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { MOMENTS_PREVIEW, fetchStrengthMoments, fetchStrengths, momentsKey, NO_CORE_VALUES, NO_LONGER_A_VALUE, NOT_YET, strengthsKey, timesLabel, type Strength } from '../../api/strengths.js';
import { iconFor } from '../../constants/coreValueIcons.js';
import { CoreValueZh } from '../../components/common/CoreValuesLine.js';
import { useFailedLoad } from '../../hooks/useFailedLoad.js';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import { EmptyCard, LoadState, RC, RewardsFrame, SectionLabel, ViewOnlyBand, card, sectionGap, useRewardsViewer } from '../rewards/rewardsUi.js';
import MomentTimeline from './MomentRow.js';
import { STAFF_RADIUS } from '../../components/common/staffTheme.js';
import { valueColours } from '../../utils/companyProfile.js';
import { SR_ONLY } from '../../utils/srOnly.js';

// My strengths (FB-116; ADR 0052; BR-PTS-183 to 199; UI-CONVENTIONS §5 "My strengths"): what others recognise the person
// for, counted from the points given to them. Every school value, each on a flat tile in its own Settings colour, with a
// count or "Not yet" (§6.28a; BR-PTS-372 to 377) — never a bar, ring, medal, star, lock, % or "x / y" (that's rank and skill
// badges), never points, who granted it, or what anyone wrote.

export default function MyStrengthsPage() {
  const { id = '' } = useParams<{ id: string }>();
  const { isOwner, preview, link } = useRewardsViewer(id);
  const q = useQuery({ queryKey: strengthsKey(id), queryFn: () => fetchStrengths(id), enabled: !!id });
  const load = useFailedLoad(q);
  // The strengths reply names them — someone above them without HR can't read their points to get the name.
  const name = q.data?.name ?? null;
  const whose = isOwner ? 'your values in action' : name ? `${name}’s values in action` : 'their values in action';

  const body = () => {
    if (!q.data) return <LoadState loading={q.isLoading && !load.failed} error={load.failed} busy={load.retrying} onRetry={load.retry} what={whose} />;
    const { top, values, coreValuesSetUp } = q.data;
    if (!coreValuesSetUp) return <EmptyCard line={NO_CORE_VALUES}>Nothing here yet.</EmptyCard>;
    // The server sends every value in the order to show; the Known for value has its own card and isn't listed again.
    const others = values.filter(v => v.id !== top?.id);
    return (
      <>
        {top && <KnownFor s={top} />}
        {others.length > 0 && (
          <section aria-labelledby={top ? 'strengths-others' : undefined} style={sectionGap}>
            {top && <SectionLabel id="strengths-others">Other values</SectionLabel>}
            <ul style={{ ...card, listStyle: 'none', margin: 0, padding: '4px 0' }}>
              {others.map((v, i) => <ValueRow key={v.id} s={v} first={i === 0} />)}
            </ul>
          </section>
        )}
        <Moments teacherId={id} isOwner={isOwner} seeAll={link(`/teachers/${id}/my-strengths/moments`)} />
      </>
    );
  };

  return (
    <RewardsFrame title="My values in action">
      {!isOwner && <ViewOnlyBand name={name} preview={preview} text={`${preview ? 'Preview of' : 'Viewing'} ${name ? `${name}’s` : 'their'} values in action. From happiness points given. Not an appraisal.`} />}
      {body()}
    </RewardsFrame>
  );
}

/** A value's round tile: its icon on its Settings colours (grey once removed), decoration only. */
function ValueTile({ s, size }: { s: Strength; size: 36 | 44 }) {
  const c = valueColours(s);
  return (
    <span aria-hidden style={{
      width: size, height: size, borderRadius: STAFF_RADIUS.pill, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center',
      background: c.background, color: c.color, fontSize: size === 44 ? 18 : 14,
    }}>
      <FontAwesomeIcon icon={iconFor(s.icon)} />
    </span>
  );
}

/** The value they're known for: its tile, name and count. No level names, bar or "more to" (user, 2026-12-23 / 24),
 *  and no visible heading (user, 2026-12-27). */
function KnownFor({ s }: { s: Strength }) {
  return (
    <section aria-label="Shown most" style={sectionGap}>
      <div style={{ ...card, padding: 20 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <ValueTile s={s} size={44} />
          <span style={{ flex: 1, minWidth: 0 }}>
            <span style={{ display: 'block', fontSize: 20, fontWeight: 800, color: RC.heading, letterSpacing: '-0.01em', lineHeight: 1.2, overflowWrap: 'anywhere' }}>{s.name}</span>
            <CoreValueZh value={s} />
            <span style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginTop: 4 }}>
              <span style={{ fontSize: 13, color: RC.sub }}>Recognised {timesLabel(s.count)}</span>
            </span>
          </span>
        </div>
      </div>
    </section>
  );
}

/** One value: tile, name, and at the right "3 times" or a calm "Not yet" (BR-PTS-374) — never "0 times". Doesn't open anything. */
function ValueRow({ s, first }: { s: Strength; first: boolean }) {
  return (
    <li style={{ display: 'flex', alignItems: 'center', gap: 12, minHeight: 60, padding: '10px 16px', position: 'relative', boxSizing: 'border-box' }}>
      {/* The hairline starts past the tile, as other staff lists. */}
      {!first && <span aria-hidden style={{ position: 'absolute', top: 0, left: 64, right: 0, height: 1, background: RC.hairline }} />}
      <ValueTile s={s} size={36} />
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ display: 'block', fontSize: 15, fontWeight: 700, color: RC.heading, lineHeight: 1.3, overflowWrap: 'anywhere' }}>{s.name}</span>
        <CoreValueZh value={s} />
        {s.removed && <span style={{ display: 'block', fontSize: 13, color: RC.muted }}>{NO_LONGER_A_VALUE}</span>}
      </span>
      {s.count > 0 ? (
        <span style={{ flexShrink: 0, whiteSpace: 'nowrap', fontSize: 14, fontWeight: 700, color: RC.body, fontVariantNumeric: 'tabular-nums' }}>
          <span style={SR_ONLY}>Recognised </span><span>{timesLabel(s.count)}</span>
        </span>
      ) : (
        <span style={{ flexShrink: 0, whiteSpace: 'nowrap', fontSize: 14, fontWeight: 500, color: RC.muted }}>
          <span style={SR_ONLY}>Not yet recognised</span><span aria-hidden>{NOT_YET}</span>
        </span>
      )}
    </li>
  );
}

/** The latest moments, newest first; "See all 23" opens the Moments page once there are more than shown. One grant = one row. */
function Moments({ teacherId, isOwner, seeAll }: { teacherId: string; isOwner: boolean; seeAll: string }) {
  const m = useQuery({ queryKey: momentsKey(teacherId), queryFn: () => fetchStrengthMoments(teacherId) });
  const mLoad = useFailedLoad(m);
  const { isMobile } = useIsMobile();
  if (m.data?.length === 0) return null;
  const total = m.data?.length ?? 0;
  return (
    <section aria-labelledby="strengths-moments" style={sectionGap}>
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 16, margin: '0 2px 8px' }}>
        <SectionLabel id="strengths-moments" flush>Moments</SectionLabel>
        {total > MOMENTS_PREVIEW && (
          <Link to={seeAll} aria-label={`See all ${total} moments`} style={{
            display: 'inline-flex', alignItems: 'flex-end', minHeight: isMobile ? 44 : 28,
            // Its extra height reaches up into the gap above, so the heading row stays as tall as the heading.
            marginTop: isMobile ? -28 : -12,
            fontSize: 13, fontWeight: 700, color: RC.accent, textDecoration: 'none',
          }}>See all {total}</Link>
        )}
      </div>
      {!m.data ? <LoadState loading={m.isLoading && !mLoad.failed} error={mLoad.failed} busy={mLoad.retrying} onRetry={mLoad.retry} what="moments" /> : (
        <MomentTimeline teacherId={teacherId} moments={m.data.slice(0, MOMENTS_PREVIEW)} isOwner={isOwner} withYear />
      )}
    </section>
  );
}
