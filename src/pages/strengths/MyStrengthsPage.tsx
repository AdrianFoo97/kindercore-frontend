import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { MOMENTS_PREVIEW, fetchStrengthMoments, fetchStrengths, levelsLine, momentsKey, strengthLine, strengthsKey, timesLabel, type Strength } from '../../api/strengths.js';
import { iconFor } from '../../constants/coreValueIcons.js';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import { EmptyCard, LoadState, RC, RewardsFrame, SectionLabel, ViewOnlyBand, card, sectionGap, useRewardsViewer } from '../rewards/rewardsUi.js';
import MomentTimeline from './MomentRow.js';

// My strengths (FB-116; ADR 0052; BR-PTS-183 to 199; UI-CONVENTIONS §5 "My strengths"): what others recognise the person
// for, counted from the points given to them. A flat heart tile, a level word, a count and plain words — never a bar, ring, medal,
// star, lock, % or "x / y" (that's rank and skill badges), never points, who granted it, or what anyone wrote.

const VIOLET = { deep: '#5b21b6', soft: '#f5f3ff' } as const;

export default function MyStrengthsPage() {
  const { id = '' } = useParams<{ id: string }>();
  const { isOwner, preview, link } = useRewardsViewer(id);
  const q = useQuery({ queryKey: strengthsKey(id), queryFn: () => fetchStrengths(id), enabled: !!id });
  // The strengths reply names them — someone above them without HR can't read their points to get the name.
  const name = q.data?.name ?? null;
  const whose = isOwner ? 'your strengths' : name ? `${name}’s strengths` : 'their strengths';

  const body = () => {
    if (!q.data) return <LoadState loading={q.isLoading} error={q.isError} onRetry={() => q.refetch()} what={whose} />;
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
    const others = values.filter(v => v.id !== top?.id);
    return (
      <>
        {top && <KnownFor s={top} />}
        {others.length > 0 && (
          <section aria-labelledby="strengths-others" style={sectionGap}>
            <SectionLabel id="strengths-others">{top ? 'Also recognised for' : 'Recognised for'}</SectionLabel>
            <ul style={{ ...card, listStyle: 'none', margin: 0, padding: '0 16px' }}>
              {others.map((s, i) => <ValueRow key={s.id} s={s} first={i === 0} />)}
            </ul>
          </section>
        )}
        {/* The key to the levels (option B): 8 under the last values card, 24 above Moments. */}
        {levels.length > 0 && <p style={{ margin: '-16px 2px 24px', fontSize: 13, color: RC.muted }}>{levelsLine(levels)}</p>}
        <Moments teacherId={id} isOwner={isOwner} seeAll={link(`/teachers/${id}/my-strengths/moments`)} />
      </>
    );
  };

  return (
    <RewardsFrame title="My strengths">
      {!isOwner && <ViewOnlyBand name={name} preview={preview} text={`${preview ? 'Preview of' : 'Viewing'} ${name ? `${name}’s` : 'their'} strengths. From points given. Not an appraisal.`} />}
      {body()}
    </RewardsFrame>
  );
}

/** The value they're known for: its tile, name, level and count. No bar or "more to" (user, 2026-12-23: "i don't think it's needed"). */
function KnownFor({ s }: { s: Strength }) {
  return (
    <section aria-labelledby="strengths-top" style={sectionGap}>
      <SectionLabel id="strengths-top">Known for</SectionLabel>
      <div style={{ ...card, padding: 20 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <span aria-hidden style={{
            width: 44, height: 44, borderRadius: 12, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center',
            background: VIOLET.soft, color: RC.accent, fontSize: 18,
          }}>
            <FontAwesomeIcon icon={iconFor(s.icon)} />
          </span>
          <span style={{ flex: 1, minWidth: 0 }}>
            <span style={{ display: 'block', fontSize: 22, fontWeight: 800, color: RC.text, letterSpacing: '-0.01em', lineHeight: 1.2, overflowWrap: 'anywhere' }}>{s.name}</span>
            <span style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginTop: 4 }}>
              {s.level && (
                <span style={{ padding: '2px 8px', borderRadius: 999, background: VIOLET.soft, color: VIOLET.deep, fontSize: 12, fontWeight: 700 }}>{s.level}</span>
              )}
              <span style={{ fontSize: 13, color: RC.sub }}>{timesLabel(s.count)}</span>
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
        <span style={{ display: 'flex', alignItems: 'baseline', gap: 8, fontSize: 15, fontWeight: 700, color: RC.text }}>
          <span aria-hidden style={{ width: 16, flexShrink: 0, display: 'inline-flex', justifyContent: 'center', fontSize: 14, color: RC.muted }}>
            <FontAwesomeIcon icon={iconFor(s.icon)} />
          </span>
          <span style={{ minWidth: 0, overflowWrap: 'anywhere' }}>{s.name}</span>
        </span>
        {line && <span style={{ display: 'block', marginTop: 2, marginLeft: 24, fontSize: 13, color: RC.muted }}>{line}</span>}
      </span>
      <span style={{ flexShrink: 0, fontSize: 15, fontWeight: 800, color: RC.text, fontVariantNumeric: 'tabular-nums' }}>{timesLabel(s.count)}</span>
    </li>
  );
}

/** The latest moments, newest first; "See all 23" opens the Moments page once there are more than shown. One grant = one row. */
function Moments({ teacherId, isOwner, seeAll }: { teacherId: string; isOwner: boolean; seeAll: string }) {
  const m = useQuery({ queryKey: momentsKey(teacherId), queryFn: () => fetchStrengthMoments(teacherId) });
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
      {!m.data ? <LoadState loading={m.isLoading} error={m.isError} onRetry={() => m.refetch()} what="moments" /> : (
        <MomentTimeline teacherId={teacherId} moments={m.data.slice(0, MOMENTS_PREVIEW)} isOwner={isOwner} withYear />
      )}
    </section>
  );
}
