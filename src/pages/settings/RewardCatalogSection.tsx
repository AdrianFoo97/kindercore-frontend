import { Link } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faPlus, faTrash, faPen, faGift, faCircleExclamation } from '@fortawesome/free-solid-svg-icons';
import type { ManagedRewardItem } from '../../api/points.js';
import { stockMeta, resolveRewardIcon } from '../../constants/pointsMeta.js';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import { formatMoney } from '../../utils/money.js';
import SettingsNote from './SettingsNote.js';
import { C, POINTS_C, s, StatusBadge, SectionHeader, EmptyState, iconTile } from './pointsRewardsSettingsUi.js';

// The reward catalogue on Settings → Points & rewards, with each reward's RM value (HR only, BR-PTS-26), and the note
// naming rewards that have none yet. Split from PointsRewardsSettingsPage.tsx at B9.

/**
 * Rewards with no RM value yet (made before it was asked for, BR-PTS-26): named at the top until HR sets one — one by
 * name with a link to it, several by count with a link down to the catalogue. Gone once the last is set.
 */
export function NoRmValueNote({ rewards }: { rewards: ManagedRewardItem[] }) {
  const missing = rewards.filter(r => !r.rmValue);
  if (missing.length === 0) return null;
  const link: React.CSSProperties = { fontSize: 13, fontWeight: 600, color: '#92400e', textDecoration: 'underline', marginLeft: 6 };
  if (missing.length === 1) {
    return (
      <SettingsNote tone="warning">
        <strong>{missing[0].label}</strong> has no RM value. Its redemptions are recorded without one.
        <Link to={`/settings/points-rewards/edit/reward/${missing[0].id}`} style={link}>Set value</Link>
      </SettingsNote>
    );
  }
  const showRewards = () => {
    const heading = document.getElementById('reward-catalog-title');
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    heading?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
    heading?.focus({ preventScroll: true });
  };
  return (
    <SettingsNote tone="warning">
      <strong>{missing.length} rewards</strong> have no RM value. Their redemptions are recorded without one.
      <button type="button" onClick={showRewards}
        style={{ ...link, border: 'none', background: 'none', padding: 0, cursor: 'pointer', fontFamily: 'inherit' }}>
        Show rewards
      </button>
    </SettingsNote>
  );
}

export function CatalogSection({ items: rewardCatalog, onDelete }: {
  items: ManagedRewardItem[];
  onDelete: (item: ManagedRewardItem) => void;
}) {
  // On a phone the value goes under the name — a column would sit off-screen in the sideways-scrolling table.
  const { isMobile } = useIsMobile();
  const grid = isMobile ? REWARDS_GRID_PHONE : REWARDS_GRID;
  return (
    <section id="reward-catalog" className="prs-card" style={s.section}>
      <SectionHeader
        title="Reward catalog"
        titleId="reward-catalog-title"
        sub="Items teachers can redeem with their points balance. Stock state controls availability; active toggle controls visibility."
        action={
          <Link to="/settings/points-rewards/add/reward" className="prs-btn-primary" style={s.btnPrimary}>
            <FontAwesomeIcon icon={faPlus} style={{ fontSize: 10 }} />
            Add reward
          </Link>
        }
      />
      {rewardCatalog.length === 0 ? (
        <EmptyState
          icon={faGift}
          title="No rewards yet"
          hint="Add items teachers can redeem with their points — vouchers, leave days, branded merch, and more."
          ctaLabel="Add first reward"
          ctaTo="/settings/points-rewards/add/reward"
        />
      ) : (
        <>
          <div className="prs-head prs-head--rewards" style={{ ...s.tableHeader, gridTemplateColumns: grid }}>
            <span>Reward</span>
            <span>Stock</span>
            <span style={{ textAlign: 'right' }}>Cost</span>
            {!isMobile && <span style={{ textAlign: 'right' }}>Value</span>}
            <span>Status</span>
            <span style={{ textAlign: 'right' }}>Actions</span>
          </div>
          <div style={s.list}>
            {rewardCatalog.map(it => (
              <RewardRow key={it.id} item={it} onDelete={() => onDelete(it)} isMobile={isMobile} grid={grid} />
            ))}
          </div>
        </>
      )}
    </section>
  );
}

const REWARDS_GRID = 'minmax(0, 1fr) 110px 110px 120px 90px 100px';
const REWARDS_GRID_PHONE = 'minmax(0, 1fr) 110px 110px 90px 100px';
const NOT_SET_COLOR = '#b45309';

/** "RM 15.00", or "Not set" with its flag where HR can fix it (never dimmed, so it keeps its contrast). */
function RmValue({ value, phone }: { value: string | null; phone: boolean }) {
  if (value) {
    return <span style={{ fontSize: phone ? 12 : 13, fontWeight: 600, color: phone ? '#475569' : C.text, fontVariantNumeric: 'tabular-nums' }}>{formatMoney(Number(value))}</span>;
  }
  return (
    <span title="No RM value yet. Edit the reward to add one." style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 600, color: NOT_SET_COLOR }}>
      <FontAwesomeIcon icon={faCircleExclamation} style={{ fontSize: 12 }} /> {phone ? 'No RM value' : 'Not set'}
    </span>
  );
}

function RewardRow({ item, onDelete, isMobile, grid }: {
  item: ManagedRewardItem;
  onDelete: () => void;
  isMobile: boolean;
  grid: string;
}) {
  const sm = stockMeta(item.stock);
  const stockTone = sm.palette === 'success' ? 'success'
    : sm.palette === 'warning' ? 'warning'
    : 'muted';
  const dim = item.active ? 1 : 0.5;
  return (
    <div className="prs-row prs-row--rewards" style={{ ...s.row, gridTemplateColumns: grid }}>
      {/* Reward column — icon + label + description sub-line */}
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12, minWidth: 0, opacity: dim }}>
        <div style={{ ...iconTile(POINTS_C.soft, POINTS_C.accent, POINTS_C.border), marginTop: 1 }}>
          {item.icon && <FontAwesomeIcon icon={resolveRewardIcon(item.icon)} style={{ fontSize: 13 }} />}
        </div>
        <div style={{ minWidth: 0, flex: 1 }}>
          <div style={s.rowTitle}>{item.label}</div>
          {item.sub && <div style={s.rowDescription}>{item.sub}</div>}
        </div>
      </div>
      {isMobile && (
        // The whole row's width, so "RM" never splits from the figure; right under the detail line, in line with the name.
        <div style={{ gridColumn: '1 / -1', gridRow: 2, marginTop: -12, paddingLeft: 48, whiteSpace: 'nowrap', opacity: item.rmValue ? dim : 1 }}>
          <RmValue value={item.rmValue} phone />
        </div>
      )}

      {/* Stock column */}
      <div style={{ opacity: dim }}>
        <StatusBadge tone={stockTone} label={sm.text} />
      </div>

      {/* Cost column — bold, right-aligned, tabular-nums */}
      <div style={{ ...s.amountCell, opacity: dim }}>
        <span style={s.amountValue}>{item.cost.toLocaleString('en-MY')}</span>
        <span style={s.amountUnit}>pts</span>
      </div>

      {/* Value column — HR's only; "Not set" isn't dimmed on an inactive row */}
      {!isMobile && (
        <div style={{ textAlign: 'right', opacity: item.rmValue ? dim : 1 }}>
          <RmValue value={item.rmValue} phone={false} />
        </div>
      )}

      {/* Status column — pill badge (edit page to flip) */}
      <div style={s.statusCell}>
        <StatusBadge tone={item.active ? 'success' : 'muted'} label={item.active ? 'Active' : 'Inactive'} />
      </div>

      {/* Actions column */}
      <div style={s.actionsCell}>
        <Link
          to={`/settings/points-rewards/edit/reward/${item.id}`}
          className="prs-edit"
          aria-label={`Edit ${item.label}`}
          style={s.iconBtnEdit}
        >
          <FontAwesomeIcon icon={faPen} style={{ fontSize: 11 }} />
        </Link>
        <button
          type="button"
          onClick={onDelete}
          className="prs-trash"
          aria-label={`Remove ${item.label}`}
          style={s.iconBtnDanger}
        >
          <FontAwesomeIcon icon={faTrash} style={{ fontSize: 11 }} />
        </button>
      </div>
    </div>
  );
}
