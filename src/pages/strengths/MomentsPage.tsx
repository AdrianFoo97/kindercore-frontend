import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { byMonth, fetchStrengthMoments, fetchStrengths, momentsKey, monthLabel, strengthsKey } from '../../api/strengths.js';
import { malaysiaDay } from '../../utils/malaysiaDate.js';
import { useFailedLoad } from '../../hooks/useFailedLoad.js';
import LoadMoreSentinel from '../../components/common/LoadMoreSentinel.js';
import { EmptyCard, LoadState, PAGE, RewardsFrame, SectionLabel, ViewOnlyBand, sectionGap, useRewardsViewer } from '../rewards/rewardsUi.js';
import MomentTimeline from './MomentRow.js';

// My strengths → See all (UI-CONVENTIONS §5 "Moments page"): every moment, newest first, grouped by the month of its
// Malaysian day — 20, then more as you scroll; a month carries on across the break. No count per month: one grant can be
// several moments, which would clash with the page's "times".

export default function MomentsPage() {
  const { id = '' } = useParams<{ id: string }>();
  const { isOwner, preview } = useRewardsViewer(id);
  const who = useQuery({ queryKey: strengthsKey(id), queryFn: () => fetchStrengths(id), enabled: !!id });
  const q = useQuery({ queryKey: momentsKey(id), queryFn: () => fetchStrengthMoments(id), enabled: !!id });
  const load = useFailedLoad(q);
  const [count, setCount] = useState(PAGE);
  const name = who.data?.name ?? null;
  const thisYear = Number(malaysiaDay(new Date()).slice(0, 4));
  const whose = isOwner ? 'your moments' : name ? `${name}’s moments` : 'their moments';

  const body = () => {
    if (!q.data) return <LoadState loading={q.isLoading && !load.failed} error={load.failed} busy={load.retrying} onRetry={load.retry} what={whose} />;
    if (q.data.length === 0) {
      return (
        <EmptyCard line={who.data && !who.data.coreValuesSetUp ? 'Your school hasn’t added its core values.'
          : isOwner ? 'When you’re recognised for a core value, it shows here.'
          : name ? `When ${name} is recognised for a core value, it shows here.` : 'When they’re recognised for a core value, it shows here.'}>
          No moments yet.
        </EmptyCard>
      );
    }
    return (
      <>
        {byMonth(q.data.slice(0, count)).map(g => (
          <section key={g.month} aria-labelledby={`moments-${g.month}`} style={sectionGap}>
            <SectionLabel id={`moments-${g.month}`}>{monthLabel(g.month, thisYear)}</SectionLabel>
            <MomentTimeline teacherId={id} moments={g.items} isOwner={isOwner} withYear={false} />
          </section>
        ))}
        {q.data.length > count && <LoadMoreSentinel key={count} onReach={() => setCount(c => c + PAGE)} />}
      </>
    );
  };

  return (
    <RewardsFrame title="Moments">
      {!isOwner && <ViewOnlyBand name={name} preview={preview} text={`${preview ? 'Preview of' : 'Viewing'} ${name ? `${name}’s` : 'their'} moments. From happiness points given. Not an appraisal.`} />}
      {body()}
    </RewardsFrame>
  );
}
