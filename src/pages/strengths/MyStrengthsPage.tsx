import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { MOMENTS_PREVIEW, fetchStrengthMoments, fetchStrengths, momentsKey, strengthLine, strengthsKey, timesLabel, type Strength } from '../../api/strengths.js';
import { iconFor } from '../../constants/coreValueIcons.js';
import { CoreValueZh } from '../../components/common/CoreValuesLine.js';
import { useFailedLoad } from '../../hooks/useFailedLoad.js';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import { EmptyCard, LoadState, RC, RewardsFrame, SectionLabel, ViewOnlyBand, card, sectionGap, useRewardsViewer } from '../rewards/rewardsUi.js';
import MomentTimeline from './MomentRow.js';
import { STAFF_RADIUS } from '../../components/common/staffTheme.js';

// My strengths (FB-116; ADR 0052; BR-PTS-183 to 199; UI-CONVENTIONS §5 "My strengths"): what others recognise the person
// for, counted from the points given to them. A flat heart tile, a level word, a count and plain words — never a bar, ring, medal,
// star, lock, % or "x / y" (that's rank and skill badges), never points, who granted it, or what anyone wrote.

const VIOLET = { deep: '#5b21b6', soft: '#f5f3ff' } as const;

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
    const { top, values, coreValuesSetUp, levels } = q.data;
    if (values.length === 0) {
      return (
        <EmptyCard line={coreValuesSetUp
          ? (isOwner ? 'When you’re recognised for a core value, it shows here.'
            : name ? `When ${name} is recognised for a core value, it shows here.` : 'When they’re recognised for a core value, it shows here.')
          : 'Your school hasn’t added its core values.'}>
          Nothing here yet.
        </EmptyCard>
      );
    }
    // Only the value they're known for; the other values aren't listed under it (user, 2026-12-27). Until one is shown
    // often enough to be "known for", the values they've been recognised for are listed instead, so the page isn't empty.
    return (
      <>
        {top ? <KnownFor s={top} /> : (
          <section aria-label="Shown" style={sectionGap}>
            <ul style={{ ...card, listStyle: 'none', margin: 0, padding: '0 16px' }}>
              {values.map((s, i) => <ValueRow key={s.id} s={s} first={i === 0} />)}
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

/** The value they're known for: its tile, name and count. No level names, bar or "more to" (user, 2026-12-23 / 24),
 *  and no visible heading (user, 2026-12-27). */
function KnownFor({ s }: { s: Strength }) {
  return (
    <section aria-label="Shown most" style={sectionGap}>
      <div style={{ ...card, padding: 20 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <span aria-hidden style={{
            width: 44, height: 44, borderRadius: STAFF_RADIUS.pill, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center',
            background: VIOLET.soft, color: RC.accent, fontSize: 18,
          }}>
            <FontAwesomeIcon icon={iconFor(s.icon)} />
          </span>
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

function ValueRow({ s, first }: { s: Strength; first: boolean }) {
  const line = strengthLine(s);
  return (
    <li style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 0', borderTop: first ? 'none' : `1px solid ${RC.hairline}` }}>
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ display: 'flex', alignItems: 'baseline', gap: 8, fontSize: 15, fontWeight: 700, color: RC.heading }}>
          <span aria-hidden style={{ width: 16, flexShrink: 0, display: 'inline-flex', justifyContent: 'center', fontSize: 14, color: RC.muted }}>
            <FontAwesomeIcon icon={iconFor(s.icon)} />
          </span>
          <span style={{ minWidth: 0, overflowWrap: 'anywhere' }}>{s.name}</span>
        </span>
        <CoreValueZh value={s} style={{ marginLeft: 24 }} />
        {/* "Recognised 4 times", like the top card (user, 2026-12-24). */}
        <span style={{ display: 'block', marginTop: 2, marginLeft: 24, fontSize: 13, color: RC.sub, fontVariantNumeric: 'tabular-nums' }}>
          Recognised {timesLabel(s.count)}{line ? ` · ${line}` : ''}
        </span>
      </span>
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
