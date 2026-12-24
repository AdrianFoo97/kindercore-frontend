import { useQuery } from '@tanstack/react-query';
import { fetchEarningRules } from '../api/points.js';
import CoreValuesLine from '../components/common/CoreValuesLine.js';
import { resolveRuleIcon } from '../constants/pointsMeta.js';
import { byMostPoints } from '../utils/pointsOrder.js';
import { RC, RewardsFrame, LoadState, EmptyCard, Tile, card, fmtPts } from './rewards/rewardsUi.js';

// How to earn points (FB-102; UI-CONVENTIONS §5), opened from Rewards. The earning rules are what a manager may grant
// points for — points are never automatic (BR-PTS-1), so a rule is a reason, not a promise. Each names its core
// values, if it has any (BR-PTS-160). Nominating and My nominations live on the Nominate page (user, 2026-12-24).

export default function TeacherEarnPointsPage() {
  const q = useQuery({ queryKey: ['points-rules'], queryFn: fetchEarningRules });
  const rules = (q.data ?? []).filter(r => r.active).sort(byMostPoints);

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
              display: 'flex', alignItems: 'flex-start', gap: 12, padding: '12px 0',
              borderTop: i === 0 ? 'none' : `1px solid ${RC.hairline}`,
            }}>
              <Tile icon={resolveRuleIcon(rule.icon)} />
              <div style={{ flex: 1, minWidth: 0 }}>
                {/* The name and its points on one line, level with the icon; the rest has the full width below. */}
                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', alignContent: 'center', gap: '0 12px', minHeight: 36 }}>
                  <span style={{ flex: '1 1 8em', minWidth: 0, fontSize: 15, fontWeight: 700, color: RC.text, overflowWrap: 'anywhere' }}>{rule.label}</span>
                  <span style={{ marginLeft: 'auto', fontSize: 15, fontWeight: 800, color: RC.strong, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
                    +{fmtPts(rule.amount)} pts
                  </span>
                </div>
                {rule.description && (
                  <span style={{ display: 'block', fontSize: 13, color: RC.muted, lineHeight: 1.45 }}>{rule.description}</span>
                )}
                <CoreValuesLine values={rule.coreValues ?? []} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </RewardsFrame>
  );
}

