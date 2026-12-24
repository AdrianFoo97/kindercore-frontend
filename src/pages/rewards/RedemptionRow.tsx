import { Link } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faChevronRight } from '@fortawesome/free-solid-svg-icons';
import type { RewardRedemption } from '../../api/points.js';
import { EXPIRED_REWARD, STAFF_REWARD_STATUS, resolveRewardIcon } from '../../constants/pointsMeta.js';
import { RC, Tile, StatusPill, fmtDay, fmtPts, cancelledDay, deliveredDay, usedDay } from './rewardsUi.js';

// One redeemed reward in a list — Rewards' Pending rewards and Received, and the Past rewards screen. `showPill`: off
// where the list's heading already says the status.

export default function RedemptionRow({ to, r, first, isMobile, showPill = true }: {
  to: string; r: RewardRedemption; first: boolean; isMobile: boolean; showPill?: boolean;
}) {
  const pill = showPill && <StatusPill {...(r.expired ? EXPIRED_REWARD : STAFF_REWARD_STATUS[r.status])} />;
  // Cancelled: muted, and the day it was cancelled with the points that came back (never green — BR-PTS-9). Used and
  // expired: muted too, with the day it ended. One still to use says when it must be used by.
  const cancelled = r.status === 'cancelled';
  const ended = cancelled || r.status === 'used' || r.expired;
  const when = cancelled
    ? `${fmtDay(cancelledDay(r))} · ${fmtPts(r.pointsSpent)} pts back`
    : r.status === 'used' ? `Used ${fmtDay(usedDay(r))}`
    : r.expired && r.expiresOn ? `Expired ${fmtDay(r.expiresOn)}`
    : r.status === 'delivered' || r.status === 'use_requested'
      ? `${fmtDay(deliveredDay(r))} · ${fmtPts(r.pointsSpent)} pts${r.expiresOn ? ` · Use by ${fmtDay(r.expiresOn)}` : ''}`
      : `${fmtDay(r.redeemedDate)} · ${fmtPts(r.pointsSpent)} pts`;
  return (
    <li style={{ borderTop: first ? 'none' : `1px solid ${RC.hairline}` }}>
      <Link to={to}
        style={{ display: 'flex', alignItems: 'center', gap: 12, minHeight: 56, padding: '10px 0', textDecoration: 'none', color: 'inherit' }}>
        <Tile icon={resolveRewardIcon(r.icon)} />
        <span style={{ flex: 1, minWidth: 0 }}>
          <span style={{ display: 'block', fontSize: 15, fontWeight: 700, color: ended ? RC.muted : RC.text }}>{r.label}</span>
          {/* Phone: the pill on line 2 so it never squeezes the name; the date wraps under it if it must. */}
          <span style={{
            display: 'flex', flexWrap: 'wrap', alignItems: 'center', columnGap: 8, rowGap: 4, marginTop: 2,
            fontSize: 13, color: RC.muted, fontVariantNumeric: 'tabular-nums',
          }}>
            {isMobile && pill}
            <span>{when}</span>
          </span>
        </span>
        {!isMobile && pill}
        <FontAwesomeIcon icon={faChevronRight} style={{ fontSize: 12, color: RC.muted }} />
      </Link>
    </li>
  );
}
