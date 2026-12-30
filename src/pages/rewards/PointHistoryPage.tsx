import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useFailedLoad } from '../../hooks/useFailedLoad.js';
import { fetchTeacherPoints, fetchTransactions, type PointTransaction } from '../../api/points.js';
import { LEDGER_KIND_WORD } from '../../constants/pointsMeta.js';
import { ON_RETURN } from '../../api/refresh.js';
import CoreValuesLine from '../../components/common/CoreValuesLine.js';
import LoadMoreSentinel from '../../components/common/LoadMoreSentinel.js';
import { PAGE, RC, RewardsFrame, LoadState, EmptyCard, ViewOnlyBand, card, fmtDay, fmtPts, textButton, useRewardsViewer, whoDoes } from './rewardsUi.js';

// Rewards → Point history (FB-102; BR-PTS-9, 132, 135): the whole ledger, newest first. A points notification opens it.

export default function PointHistoryPage() {
  const { id = '' } = useParams<{ id: string }>();
  const { isOwner, preview, link } = useRewardsViewer(id);
  const points = useQuery({ queryKey: ['points-teacher', id], queryFn: () => fetchTeacherPoints(id), enabled: !!id && !isOwner, ...ON_RETURN });
  const q = useQuery({ queryKey: ['points-tx', id], queryFn: () => fetchTransactions(id), enabled: !!id, ...ON_RETURN });
  const load = useFailedLoad(q);
  const [count, setCount] = useState(PAGE);
  const name = isOwner ? null : points.data?.name;

  const body = () => {
    if (!q.data) return <LoadState loading={q.isLoading} error={load.failed} busy={load.retrying} onRetry={load.retry} what="the happiness point history" />;
    if (q.data.length === 0) {
      // Its own screen now, with no balance card above: the way to earn is said here (AC-PTS-151).
      return (
        <EmptyCard line={<>
          {`Happiness points ${whoDoes(isOwner, name, 'earn')} show here.`}{' '}
          <Link to={link(`/teachers/${id}/rewards/earn`)} style={{ ...textButton, display: 'inline-flex', alignItems: 'center', textDecoration: 'none' }}>How to earn ›</Link>
        </>}>
          {name ? `${name} has no happiness points yet.` : 'No happiness points yet.'}
        </EmptyCard>
      );
    }
    return (
      <>
        <ul style={{ ...card, listStyle: 'none', margin: 0, padding: '0 16px' }}>
          {q.data.slice(0, count).map((t, i) => <ActivityRow key={t.id} t={t} first={i === 0} isOwner={isOwner} />)}
        </ul>
        {q.data.length > count && <LoadMoreSentinel key={count} onReach={() => setCount(c => c + PAGE)} />}
      </>
    );
  };
  return (
    <RewardsFrame title="Happiness point history">
      {!isOwner && <ViewOnlyBand name={points.data?.name} preview={preview} what="happiness point history" />}
      {body()}
    </RewardsFrame>
  );
}

function ActivityRow({ t, first, isOwner }: { t: PointTransaction; first: boolean; isOwner: boolean }) {
  const word = LEDGER_KIND_WORD[t.kind];
  const plus = t.delta > 0;
  // Green only for points earned — a cancelled reward's points back is neutral (BR-PTS-9).
  return (
    <li style={{ display: 'flex', alignItems: 'center', gap: 12, minHeight: 56, padding: '10px 0', borderTop: first ? 'none' : `1px solid ${RC.hairline}` }}>
      <div style={{ flex: 1, minWidth: 0 }}>
        <span style={{ display: 'block', fontSize: 15, fontWeight: 600, color: RC.heading }}>{word ? `${word}: ${t.label}` : t.label}</span>
        <CoreValuesLine values={t.coreValues ?? []} />
        {/* From a colleague's request: who suggested it (ADR 0045); never who approved it or what was written. */}
        <span style={{ display: 'block', marginTop: 2, fontSize: 13, color: RC.muted }}>{fmtDay(t.date)}{t.selfRequested ? (isOwner ? ' · Your nomination' : ' · Self-nominated') : t.suggestedByName ? ` · Nominated by ${t.suggestedByName}` : ''}</span>
      </div>
      <span style={{ fontSize: 15, fontWeight: 800, color: t.kind === 'earned' ? RC.green : RC.body, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
        {plus ? '+' : '−'}{fmtPts(Math.abs(t.delta))}
      </span>
    </li>
  );
}
