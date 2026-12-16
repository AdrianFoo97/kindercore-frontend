import { useQuery } from '@tanstack/react-query';
import { fetchEarningRules } from '../api/points.js';
import { resolveRuleIcon } from '../constants/pointsMeta.js';
import { RC, RewardsFrame, LoadState, EmptyCard, Tile, card, fmtPts } from './rewards/rewardsUi.js';

// How to earn points (FB-102; UI-CONVENTIONS §5), opened from Rewards. The earning rules are what a manager may grant
// points for — points are never automatic (BR-PTS-1), so a rule is a reason, not a promise. Highest first.

export default function TeacherEarnPointsPage() {
  const q = useQuery({ queryKey: ['points-rules'], queryFn: fetchEarningRules });
  const rules = (q.data ?? []).filter(r => r.active).sort((a, b) => b.amount - a.amount);

  return (
    <RewardsFrame title="How to earn points">
      {!q.data ? (
        <LoadState loading={q.isLoading} error={q.isError} onRetry={() => q.refetch()} what="the ways to earn" />
      ) : rules.length === 0 ? (
        <EmptyCard>No ways to earn points yet.</EmptyCard>
      ) : (
        <ul style={{ ...card, listStyle: 'none', margin: 0, padding: '0 16px' }}>
          {rules.map((rule, i) => (
            <li key={rule.id} style={{
              display: 'flex', alignItems: 'center', gap: 12, minHeight: 56, padding: '12px 0',
              borderTop: i === 0 ? 'none' : `1px solid ${RC.hairline}`,
            }}>
              <Tile icon={resolveRuleIcon(rule.icon)} />
              <span style={{ flex: 1, minWidth: 0 }}>
                <span style={{ display: 'block', fontSize: 15, fontWeight: 700, color: RC.text }}>{rule.label}</span>
                {rule.description && (
                  <span style={{ display: 'block', marginTop: 2, fontSize: 13, color: RC.muted, lineHeight: 1.45 }}>{rule.description}</span>
                )}
              </span>
              <span style={{ fontSize: 15, fontWeight: 800, color: RC.strong, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
                +{fmtPts(rule.amount)} pts
              </span>
            </li>
          ))}
        </ul>
      )}
    </RewardsFrame>
  );
}
