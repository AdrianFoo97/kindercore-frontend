import type { ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faChevronRight, faHandHoldingHeart, faListCheck } from '@fortawesome/free-solid-svg-icons';
import type { IconDefinition } from '@fortawesome/fontawesome-svg-core';
import { fetchEarningRules, fetchMyPointsRequests, fetchTeacherPoints } from '../api/points.js';
import { ON_RETURN } from '../api/refresh.js';
import CoreValuesLine from '../components/common/CoreValuesLine.js';
import { resolveRuleIcon } from '../constants/pointsMeta.js';
import { byMostPoints } from '../utils/pointsOrder.js';
import { RC, RewardsFrame, LoadState, EmptyCard, Tile, card, fmtPts, offStyle, onlyOwnerCanUse, useRewardsViewer } from './rewards/rewardsUi.js';
import { useAskOff } from './rewards/useAskOff.js';

// How to earn points (FB-102; UI-CONVENTIONS §5), opened from Rewards. The earning rules are what a manager may grant
// points for — points are never automatic (BR-PTS-1), so a rule is a reason, not a promise. Each names its core
// values, if it has any (BR-PTS-160). Above them, asking for points for a colleague and the person's own requests
// (ADR 0045).

export default function TeacherEarnPointsPage() {
  const { id = '' } = useParams<{ id: string }>();
  const { isOwner, link } = useRewardsViewer(id);
  const q = useQuery({ queryKey: ['points-rules'], queryFn: fetchEarningRules });
  // Only the owner's requests are theirs to count; nobody else gets a request call (the server answers only the owner).
  const mine = useQuery({ queryKey: ['points-requests', id], queryFn: () => fetchMyPointsRequests(id), enabled: !!id && isOwner, ...ON_RETURN });
  const owner = useQuery({ queryKey: ['points-teacher', id], queryFn: () => fetchTeacherPoints(id), enabled: !!id && !isOwner });
  const rules = (q.data ?? []).filter(r => r.active).sort(byMostPoints);
  const waiting = (mine.data ?? []).filter(r => r.status === 'WAITING').length;

  const askOff = useAskOff(isOwner, owner.data?.name);

  return (
    <RewardsFrame title="How to earn points">
      <ul style={{ ...card, listStyle: 'none', margin: '0 0 24px', padding: '0 16px' }}>
        <HubRow first icon={faHandHoldingHeart} label="Request points for a colleague" to={link(`/teachers/${id}/rewards/requests/new`)} off={askOff} />
        <HubRow icon={faListCheck} label="My requests" to={link(`/teachers/${id}/rewards/requests`)}
          off={isOwner ? null : onlyOwnerCanUse(owner.data?.name)}
          extra={isOwner && waiting > 0 ? `${fmtPts(waiting)} waiting` : null} />
      </ul>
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
                <CoreValuesLine names={(rule.coreValues ?? []).map(v => v.name)} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </RewardsFrame>
  );
}

/**
 * One row of the requests card: a link with a chevron, or — `off` (a string, its reason under the label; '' while that
 * isn't shown yet) — still there and reachable by keyboard, but greyed, with no chevron (never hidden).
 */
function HubRow({ icon, label, to, off, extra, first = false }: {
  icon: IconDefinition; label: string; to: string; off: string | null; extra?: string | null; first?: boolean;
}) {
  const reasonId = `earn-${label.replace(/\W+/g, '-').toLowerCase()}-why`;
  const isOff = off !== null;
  const body: ReactNode = (
    <>
      <span aria-hidden style={{
        width: 36, height: 36, borderRadius: 10, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center',
        fontSize: 15, ...(isOff ? { background: offStyle.background, color: offStyle.color } : { background: RC.accentSoft, color: RC.accent }),
      }}>
        <FontAwesomeIcon icon={icon} />
      </span>
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ display: 'block', fontSize: 15, fontWeight: 700, color: isOff ? RC.muted : RC.text, overflowWrap: 'anywhere' }}>{label}</span>
        {off && <span id={reasonId} style={{ display: 'block', marginTop: 2, fontSize: 13, color: RC.muted }}>{off}</span>}
      </span>
      {!isOff && extra && <span style={{ fontSize: 13, color: RC.muted, whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>{extra}</span>}
      {!isOff && <FontAwesomeIcon icon={faChevronRight} aria-hidden style={{ fontSize: 12, color: RC.muted }} />}
    </>
  );
  const row = { display: 'flex', alignItems: 'center', gap: 12, minHeight: 56, padding: '10px 0', textDecoration: 'none', color: 'inherit' } as const;
  return (
    <li style={{ borderTop: first ? 'none' : `1px solid ${RC.hairline}` }}>
      {isOff
        ? <div role="link" tabIndex={0} aria-disabled="true" aria-describedby={off ? reasonId : undefined} style={{ ...row, cursor: 'default' }}>{body}</div>
        : <Link to={to} style={row}>{body}</Link>}
    </li>
  );
}
