import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faHeart } from '@fortawesome/free-solid-svg-icons';
import { fetchStrengthMoments, fetchStrengths, momentsKey, strengthLine, strengthsKey, timesLabel, type Strength, type StrengthMoment } from '../../api/strengths.js';
import LoadMoreSentinel from '../../components/common/LoadMoreSentinel.js';
import { EmptyCard, LoadState, PAGE, RC, RewardsFrame, SectionLabel, ViewOnlyBand, card, fmtDay, sectionGap, useRewardsViewer } from '../rewards/rewardsUi.js';

// My strengths (FB-116; ADR 0052; BR-PTS-183 to 199; UI-CONVENTIONS §5 "My strengths"): what others recognise the person
// for, counted from the points given to them. A flat heart tile, a straight bar and plain words — never a ring, medal,
// star, lock, % or "x / y" (that's rank and skill badges), never points, who granted it, or what anyone wrote.

const VIOLET = { deep: '#5b21b6', soft: '#f5f3ff', track: '#ede9fe' } as const;

export default function MyStrengthsPage() {
  const { id = '' } = useParams<{ id: string }>();
  const { isOwner, preview } = useRewardsViewer(id);
  const q = useQuery({ queryKey: strengthsKey(id), queryFn: () => fetchStrengths(id), enabled: !!id });
  // The strengths reply names them — someone above them without HR can't read their points to get the name.
  const name = q.data?.name ?? null;
  const whose = isOwner ? 'your strengths' : name ? `${name}’s strengths` : 'their strengths';

  const body = () => {
    if (!q.data) return <LoadState loading={q.isLoading} error={q.isError} onRetry={() => q.refetch()} what={whose} />;
    const { top, values, coreValuesSetUp } = q.data;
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
        <Moments teacherId={id} />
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

/** The value they're known for: its tile, name, level, count, and — until Champion — a bar to the next level. */
function KnownFor({ s }: { s: Strength }) {
  const pct = s.next ? Math.round((s.count / (s.count + s.next.more)) * 100) : 100;
  return (
    <section aria-labelledby="strengths-top" style={sectionGap}>
      <SectionLabel id="strengths-top">Known for</SectionLabel>
      <div style={{ ...card, padding: 20 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <span aria-hidden style={{
            width: 44, height: 44, borderRadius: 12, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center',
            background: VIOLET.soft, color: RC.accent, fontSize: 18,
          }}>
            <FontAwesomeIcon icon={faHeart} />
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
        {s.next && (
          <>
            {/* The words below say the same; the bar is only a picture of them. */}
            <div aria-hidden style={{ height: 8, borderRadius: 999, background: VIOLET.track, marginTop: 16, overflow: 'hidden' }}>
              <div style={{ width: `${pct}%`, height: '100%', borderRadius: 999, background: RC.accent }} />
            </div>
            <p style={{ margin: '8px 0 0', fontSize: 13, fontWeight: 700, color: VIOLET.deep }}>{s.next.more} more to {s.next.level}</p>
          </>
        )}
      </div>
    </section>
  );
}

function ValueRow({ s, first }: { s: Strength; first: boolean }) {
  return (
    <li style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 0', borderTop: first ? 'none' : `1px solid ${RC.hairline}` }}>
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ display: 'block', fontSize: 15, fontWeight: 700, color: RC.text, overflowWrap: 'anywhere' }}>{s.name}</span>
        <span style={{ display: 'block', marginTop: 2, fontSize: 13, color: RC.muted }}>{strengthLine(s)}</span>
      </span>
      <span style={{ flexShrink: 0, fontSize: 15, fontWeight: 800, color: RC.text, fontVariantNumeric: 'tabular-nums' }}>{timesLabel(s.count)}</span>
    </li>
  );
}

/** Each grant that carried a value, newest first — 20, then more as you scroll. One grant = one row. */
function Moments({ teacherId }: { teacherId: string }) {
  const m = useQuery({ queryKey: momentsKey(teacherId), queryFn: () => fetchStrengthMoments(teacherId) });
  const [count, setCount] = useState(PAGE);
  if (m.data?.length === 0) return null;
  return (
    <section aria-labelledby="strengths-moments" style={sectionGap}>
      <SectionLabel id="strengths-moments">Moments</SectionLabel>
      {!m.data ? <LoadState loading={m.isLoading} error={m.isError} onRetry={() => m.refetch()} what="moments" /> : (
        <>
          <ul style={{ ...card, listStyle: 'none', margin: 0, padding: '0 16px' }}>
            {m.data.slice(0, count).map((x, i) => <MomentRow key={x.id} m={x} first={i === 0} />)}
          </ul>
          {m.data.length > count && <LoadMoreSentinel key={count} onReach={() => setCount(c => c + PAGE)} />}
        </>
      )}
    </section>
  );
}

function MomentRow({ m, first }: { m: StrengthMoment; first: boolean }) {
  const when = [fmtDay(m.date), m.suggestedByName ? `Suggested by ${m.suggestedByName}` : null].filter(Boolean).join(' · ');
  return (
    <li style={{ padding: '12px 0', borderTop: first ? 'none' : `1px solid ${RC.hairline}` }}>
      <span style={{ display: 'block', fontSize: 15, fontWeight: 600, color: RC.text, overflowWrap: 'anywhere' }}>{m.rule}</span>
      <span style={{ display: 'block', marginTop: 2, fontSize: 13, color: RC.sub, overflowWrap: 'anywhere' }}>{m.values.join(' · ')}</span>
      <span style={{ display: 'block', marginTop: 2, fontSize: 13, color: RC.muted }}>{when}</span>
    </li>
  );
}
