import type { CSSProperties, ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faBan, faTriangleExclamation } from '@fortawesome/free-solid-svg-icons';
import type { PointsRewardItem, RewardRedemption } from '../../api/points.js';
import { upToText } from '../../api/rewardReceipts.js';
import { RedeemProblemLine, type RedeemProblem } from './useRedeem.js';
import { resolveRewardIcon } from '../../constants/pointsMeta.js';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import { RC, SectionLabel, EmptyCard, VIEW_ONLY_BAND_ID, cantRedeem, card, sectionGap, fmtPts, morePts } from './rewardsUi.js';
import { byLowestCost } from '../../utils/pointsOrder.js';
import { STAFF } from '../../components/common/staffTheme.js';
import { offStyle } from '../../components/common/staffButtons.js';

// The Rewards catalogue's cards (FB-102; UI-CONVENTIONS §5; BR-PTS-65, 201, 202): cheapest first, two across. Each
// has its own Redeem — always there, off with the reason above it when it can't be used. Anywhere else on a card opens
// the reward. No groups, chips or filters.

export default function RewardCatalogList({ rewards, balance, isOwner, to, onRedeem, problem, onView, aside }: {
  rewards: PointsRewardItem[]; balance: number; isOwner: boolean; to: (rewardId: string) => string;
  onRedeem: (item: PointsRewardItem) => void;
  /** Why the last redeem was refused, shown on that reward's card. */
  problem: RedeemProblem | null;
  /** Opens the redemption an "already went through" line names. */
  onView: (r: RewardRedemption) => void;
  /** The right of the heading row ("You have 1,070 pts"). */
  aside?: ReactNode;
}) {
  const { isMobile } = useIsMobile();
  const active = rewards.filter(r => r.active).sort(byLowestCost);
  if (active.length === 0) return <EmptyCard>No rewards to redeem yet.</EmptyCard>;
  return (
    <section aria-labelledby="rc-all" style={sectionGap}>
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'baseline', gap: '4px 12px', margin: '0 2px 8px' }}>
        <SectionLabel id="rc-all" flush>Rewards{'\u00a0'}· {active.length}</SectionLabel>
        {aside}
      </div>
      <style>{`
        /* The name's link covers the whole card; Redeem sits above it, so neither is inside the other. On touch screens
           main.tsx gives every link its own ::after (44 × 44) and a place to hang it: both are undone here. */
        .rc-open { position: static; text-decoration: none; }
        .rc-open::after { content: ''; position: absolute; inset: 0; width: auto; height: auto; transform: none; border-radius: 16px; }
        /* The ring goes round the card, not the name (main.tsx's own ring is !important). */
        .rc-open:focus-visible { outline: none !important; }
        .rc-open:focus-visible::after { outline: 2px solid ${RC.accent}; outline-offset: 2px; }
        .rc-card:has(.rc-open:active) { background: #f8fafc !important; }
        @media (hover: hover) { .rc-card:has(.rc-open:hover) { background: #f8fafc !important; } }
        /* Focus comes back here after a refusal, when a new price may have moved the card: clear of the top and bottom bars. */
        .rc-redeem { scroll-margin: 120px 0; }
        .rc-redeem:not([aria-disabled]):active { background-color: #6D28D9 !important; }
        /* Two across, one when the text is too big for two. An odd last card stays half wide. */
        .rc-wrap { display: flex; flex-wrap: wrap; }
        .rc-wrap > li, .rc-wrap.rc-odd::after { flex: 1 1 calc(50% - 6px); min-width: min-content; }
        .rc-wrap.rc-odd::after { content: ''; }
      `}</style>
      <ul className={`rc-wrap${active.length % 2 ? ' rc-odd' : ''}`} style={{ listStyle: 'none', margin: 0, padding: 0, gap: 12 }}>
        {active.map(r => (
          <RewardCard key={r.id} item={r} balance={balance} isOwner={isOwner} to={to(r.id)} isMobile={isMobile}
            onRedeem={() => onRedeem(r)} problem={problem?.rewardId === r.id ? problem : null} onView={onView} />
        ))}
      </ul>
    </section>
  );
}

/** A gift card's band: soft violet with a pale circle in two corners. */
const GIFT_BAND = 'radial-gradient(circle at calc(100% - 20px) 8px, rgba(255,255,255,.55) 0 34px, transparent 35px), '
  + 'radial-gradient(circle at 10px calc(100% + 4px), rgba(255,255,255,.4) 0 44px, transparent 45px), '
  + 'linear-gradient(135deg, #ede9fe, #d6cbfd)';

const clamp = (lines: number): CSSProperties => ({ display: '-webkit-box', WebkitBoxOrient: 'vertical', WebkitLineClamp: lines, overflow: 'hidden', overflowWrap: 'break-word' });

function RewardCard({ item, balance, isOwner, to, isMobile, onRedeem, problem, onView }: {
  item: PointsRewardItem; balance: number; isOwner: boolean; to: string; isMobile: boolean; onRedeem: () => void;
  problem: RedeemProblem | null; onView: (r: RewardRedemption) => void;
}) {
  const soldOut = item.stock === 'out';
  const short = item.cost - balance;
  const canRedeem = isOwner && !cantRedeem(item, balance);
  const reasonId = `rc-reason-${item.id}`;
  // A viewer's reason is the band on top of the page, said once.
  const describedBy = !isOwner ? VIEW_ONLY_BAND_ID : canRedeem ? undefined : reasonId;
  return (
    <li className="rc-card" style={{ ...card, position: 'relative', display: 'flex', flexDirection: 'column', padding: isMobile ? '0 12px 8px' : '0 12px 12px', boxSizing: 'border-box' }}>
      {/* Its own round corners: clipping the card would cut the focus ring off. Only sold out goes grey. */}
      <span aria-hidden style={{
        display: 'flex', alignItems: 'center', justifyContent: 'center', height: 92, margin: '0 -12px 12px', borderRadius: '15px 15px 0 0',
        fontSize: 40, color: soldOut ? RC.muted : '#6d28d9', background: soldOut ? '#f1f5f9' : GIFT_BAND,
      }}>
        <FontAwesomeIcon icon={resolveRewardIcon(item.icon)} />
      </span>
      <Link to={to} className="rc-open" style={{ ...clamp(3), fontSize: 15, fontWeight: 700, lineHeight: 1.3, color: RC.heading }}>
        {item.label}
      </Link>
      {item.sub && <span style={{ ...clamp(2), marginTop: 2, fontSize: 13, lineHeight: 1.4, color: RC.muted }}>{item.sub}</span>}
      <span style={{ marginTop: 6, fontSize: 13, fontWeight: 700, color: soldOut ? RC.sub : '#5b21b6', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
        <span style={{ fontSize: 20, fontWeight: 800, letterSpacing: '-0.01em' }}>{fmtPts(item.cost)}</span> pts
      </span>
      {upToText(item) && <span style={{ marginTop: 2, fontSize: 13, color: RC.sub, fontVariantNumeric: 'tabular-nums' }}>{upToText(item)}</span>}
      {/* Pushed down, so the buttons of cards side by side line up. */}
      <div style={{ marginTop: 'auto', paddingTop: 12, display: 'flex', flexDirection: 'column', gap: isMobile ? 4 : 8 }}>
        <Standing id={reasonId} soldOut={soldOut} short={short} fewLeft={item.stock === 'limited'} />
        {problem && <RedeemProblemLine problem={problem} onView={onView} />}
        <button type="button" className="rc-redeem" aria-label={`Redeem ${item.label}`}
          aria-disabled={!canRedeem || undefined} aria-describedby={describedBy}
          onClick={() => { if (canRedeem) onRedeem(); }}
          style={{
            position: 'relative', zIndex: 1, fontFamily: 'inherit', whiteSpace: 'nowrap', padding: '0 8px',
            // A phone: 44 to press, 36 to look at. The clear border is part of the button.
            ...(isMobile
              ? { minHeight: 44, margin: '0 -4px', border: '4px solid transparent', borderRadius: 22, fontSize: 14 }
              : { minHeight: 36, border: 'none', borderRadius: 18, fontSize: 13 }),
            // The staff primary when the points are there; otherwise the staff "can't use" grey (offStyle's), its reason above.
            backgroundColor: canRedeem ? STAFF.violet : offStyle.background as string, backgroundClip: 'padding-box',
            color: canRedeem ? '#fff' : STAFF.dusk, fontWeight: canRedeem ? 800 : 700, cursor: canRedeem ? 'pointer' : 'default',
          }}>
          Redeem
        </button>
      </div>
    </li>
  );
}

/** What stands between them and the reward: sold out, else the points still missing; and low stock, which stops no one. */
function Standing({ id, soldOut, short, fewLeft }: { id: string; soldOut: boolean; short: number; fewLeft: boolean }) {
  const line: CSSProperties = { display: 'block', fontSize: 13, lineHeight: 1.4, fontWeight: 600, color: RC.sub, fontVariantNumeric: 'tabular-nums' };
  if (soldOut) {
    return <span id={id} style={line}><FontAwesomeIcon icon={faBan} style={{ fontSize: 11, marginRight: 6 }} />Sold out</span>;
  }
  return (
    <>
      {short > 0 && <span id={id} style={line}>{morePts(short)} needed</span>}
      {fewLeft && (
        <span style={{ ...line, color: RC.amber }}>
          <FontAwesomeIcon icon={faTriangleExclamation} style={{ fontSize: 11, marginRight: 6 }} />Only a few left
        </span>
      )}
    </>
  );
}
