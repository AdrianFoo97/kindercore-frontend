import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faChevronRight, faPlus, faTrash, faPen, faSackDollar, faGift, faBolt,
  faEye, faBoxOpen, faCircleExclamation,
} from '@fortawesome/free-solid-svg-icons';
import {
  fetchAllEarningRules, fetchAllRewards, fetchRedemptionSummary, REDEMPTION_SUMMARY_KEY, type RedemptionSummary,
  deleteRule as deleteRuleApi, deleteReward as deleteRewardApi,
  PointsEarningRule, type ManagedRewardItem,
} from '../../api/points.js';
import { RULE_CATEGORY_META, RuleCategory, resolveRuleIcon } from '../../constants/pointsMeta.js';
import { useDeleteDialog } from '../../components/common/DeleteDialog.js';
import { useToast } from '../../components/common/Toast.js';
import { fetchTeachers } from '../../api/planner.js';
import { C, POINTS_C, SHADOW_HOVER, SP, s, StatusBadge, SectionHeader, EmptyState, iconTile } from './pointsRewardsSettingsUi.js';
import { CatalogSection, NoRmValueNote } from './RewardCatalogSection.js';
import { daysAgoText } from '../../utils/lastDay.js';
import { todayInMalaysia } from '../../utils/malaysiaDate.js';

export default function PointsRewardsSettingsPage({ embedded = false }: { embedded?: boolean } = {}) {
  const qc = useQueryClient();
  const { confirm } = useDeleteDialog();
  const { showToast } = useToast();

  // First teacher serves as the "preview as a teacher" target. Settings
  // doesn't have its own teacher context, so we deep-link to a real
  // teacher's /rewards page — admins see exactly what teachers see.
  const { data: teachers = [] } = useQuery({
    queryKey: ['planner-teachers'],
    queryFn: fetchTeachers,
  });
  const previewTeacherId = (teachers as any[])[0]?.id ?? null;

  // Every rule and reward, live or not. The keys extend the staff lists' keys on purpose: same records, so a change
  // invalidating ['points-rules'] / ['points-rewards'] refreshes both (ADR 0037).
  const { data: earningRules = [] } = useQuery({ queryKey: ['points-rules', 'all'], queryFn: fetchAllEarningRules });
  const { data: rewardCatalog = [] } = useQuery({ queryKey: ['points-rewards', 'all'], queryFn: fetchAllRewards });
  const summary = useQuery({ queryKey: REDEMPTION_SUMMARY_KEY, queryFn: fetchRedemptionSummary });

  // ── Aggregates for the summary cards ────────────────────────────
  const activeRulesCount = earningRules.filter(r => r.active).length;
  const totalRulesCount = earningRules.length;
  const activeRewardsCount = rewardCatalog.filter(i => i.active).length;
  const totalRewardsCount = rewardCatalog.length;
  const highestRewardCost = rewardCatalog.length === 0
    ? 0
    : Math.max(...rewardCatalog.map(i => i.cost));
  const highestRewardLabel = rewardCatalog.length === 0
    ? null
    : rewardCatalog.reduce((a, b) => (a.cost >= b.cost ? a : b)).label;

  const handleDeleteRule = async (rule: PointsEarningRule) => {
    await confirm({
      entityType: 'Earning rule',
      entityName: rule.label,
      dependencies: [],
      onConfirm: async () => {
        await deleteRuleApi(rule.id);
        qc.invalidateQueries({ queryKey: ['points-rules'] });
        showToast('Rule deleted');
      },
    });
  };

  const handleDeleteReward = async (reward: ManagedRewardItem) => {
    await confirm({
      entityType: 'Reward',
      entityName: reward.label,
      dependencies: [],
      onConfirm: async () => {
        await deleteRewardApi(reward.id);
        qc.invalidateQueries({ queryKey: ['points-rewards'] });
        showToast('Reward deleted');
      },
    });
  };

  return (
    <div className={embedded ? undefined : 'm-pad'} style={embedded ? undefined : s.page}>
      <style>{`
        .prs-card { transition: border-color 160ms ease, box-shadow 160ms ease; }
        .prs-card:hover { border-color: ${C.cardBorderHover}; box-shadow: ${SHADOW_HOVER}; }
        .prs-edit:hover { background: ${POINTS_C.soft}; color: ${POINTS_C.accent}; border-color: ${POINTS_C.border}; }
        .prs-trash:hover { background: ${C.danger}; color: #fff; border-color: ${C.danger}; }
        .prs-row { transition: background 120ms ease; }
        .prs-row:hover { background: ${C.slateSoft}; }
        .prs-row:last-child { border-bottom: none; }
        @media (max-width: 767px) {
          .prs-card { overflow-x: auto !important; }
          .prs-head, .prs-row { min-width: 600px; }
          /* The rewards table has more fixed columns; wider so names aren't cut to two letters. */
          .prs-head--rewards, .prs-row--rewards { min-width: 720px; }
        }
        .prs-btn-primary:hover { background: ${POINTS_C.deep}; box-shadow: 0 4px 12px ${POINTS_C.accent}40; }
        .prs-btn-primary { transition: background 160ms ease, box-shadow 160ms ease, transform 140ms ease; }
        .prs-btn-ghost:hover { background: ${C.slateSoft}; color: ${C.text}; border-color: ${C.cardBorderHover}; }
        .prs-btn-ghost { transition: background 160ms ease, border-color 160ms ease, color 160ms ease; }
        .prs-empty-cta:hover { background: ${POINTS_C.deep}; }
        .prs-link-card { transition: border-color 160ms ease, background 160ms ease; }
        @media (hover: hover) { .prs-link-card:hover { background: #f8fafc; border-color: #cbd5e1; } .prs-text-link:hover { text-decoration: underline; } }
      `}</style>

      <div style={embedded ? undefined : s.inner}>
        {!embedded && (
          <>
            {/* ── Breadcrumb ───────────────────────────────────────────── */}
            <div style={s.breadcrumb}>
              <Link to="/" style={s.crumbLink}>Settings</Link>
              <FontAwesomeIcon icon={faChevronRight} style={{ fontSize: 9, color: C.mutedSoft }} />
              <span style={s.crumbCurrent}>Points & Rewards</span>
            </div>
          </>
        )}

        <NoRmValueNote rewards={rewardCatalog} />

        {/* ── Page header ──────────────────────────────────────────── */}
        <div style={s.pageHeader}>
          <div style={{ minWidth: 0, flex: 1 }}>
            {!embedded && (
              <>
                <div style={s.eyebrow}>
                  <FontAwesomeIcon icon={faSackDollar} style={{ fontSize: 10 }} />
                  Points & Rewards
                </div>
                <h1 style={s.heading}>Earning rules & redemption catalog</h1>
              </>
            )}
          </div>
          <Link to="/hr/points" className="prs-text-link" style={{ alignSelf: 'center', display: 'inline-flex', alignItems: 'center', minHeight: 44, fontSize: 13, fontWeight: 600, color: '#5a67d8', textDecoration: 'none', padding: '0 4px' }}>
            Grant points ›
          </Link>
          {previewTeacherId && (
            <Link
              to={`/teachers/${previewTeacherId}/rewards?preview=1`}
              className="prs-btn-ghost"
              style={s.btnGhost}
              title="See exactly what teachers see"
            >
              <FontAwesomeIcon icon={faEye} style={{ fontSize: 11 }} />
              Preview teacher view
            </Link>
          )}
        </div>

        {/* ── Summary cards ────────────────────────────────────────── */}
        <div style={s.summaryGrid}>
          <SummaryCard
            icon={faBolt}
            tone="accent"
            label="Active earning rules"
            value={activeRulesCount.toLocaleString('en-MY')}
            sub={`${totalRulesCount} total`}
          />
          <SummaryCard
            icon={faGift}
            tone="accent"
            label="Active rewards"
            value={activeRewardsCount.toLocaleString('en-MY')}
            sub={`${totalRewardsCount} total`}
          />
          <SummaryCard
            icon={faSackDollar}
            tone="muted"
            label="Highest reward cost"
            value={highestRewardCost > 0 ? highestRewardCost.toLocaleString('en-MY') : '—'}
            valueUnit={highestRewardCost > 0 ? 'pts' : undefined}
            sub={highestRewardLabel ?? 'No rewards configured'}
          />
          <ToDeliverCard summary={summary.data} failed={summary.isError} onRetry={() => void summary.refetch()} />
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: SP.xl }}>
          <EarningRulesSection rules={earningRules} onDelete={handleDeleteRule} />
          <CatalogSection items={rewardCatalog} onDelete={handleDeleteReward} />
        </div>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Summary cards
// ─────────────────────────────────────────────────────────────────────────────

function SummaryCard({
  icon, tone, label, value, valueUnit, sub, placeholder,
}: {
  icon: any;
  tone: 'accent' | 'muted';
  label: string;
  value: string;
  /** Optional unit suffix rendered smaller + muted next to value (e.g. "pts"). */
  valueUnit?: string;
  sub: string;
  /** Placeholder cards dim their value so they don't compete with
   *  cards that actually have data. */
  placeholder?: boolean;
}) {
  const iconBg = tone === 'accent' ? POINTS_C.soft : C.slateSoft;
  const iconFg = tone === 'accent' ? POINTS_C.accent : C.muted;
  const iconBorder = tone === 'accent' ? POINTS_C.border : C.cardBorder;
  return (
    <div className="prs-card" style={s.summaryCard}>
      <div style={{
        width: 38, height: 38, borderRadius: 10,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        background: iconBg, color: iconFg,
        border: `1px solid ${iconBorder}`,
        fontSize: 15, flexShrink: 0,
      }}>
        <FontAwesomeIcon icon={icon} />
      </div>
      <div style={{ minWidth: 0, flex: 1 }}>
        <div style={s.summaryLabel}>{label}</div>
        <div style={{
          ...s.summaryValue,
          color: placeholder ? C.mutedSoft : C.text,
        }}>
          {value}
          {valueUnit && (
            <span style={{
              marginLeft: 4, fontSize: 12, fontWeight: 600, color: C.muted,
              letterSpacing: 'normal',
            }}>
              {valueUnit}
            </span>
          )}
        </div>
        <div style={s.summarySub} title={sub}>{sub}</div>
      </div>
    </div>
  );
}

/** How long the oldest reward has waited: "Oldest today", "Oldest yesterday", "Oldest 17 days ago". */
const oldestText = (day: string, today: string): string => `Oldest ${daysAgoText(day, today).toLowerCase()}`;

/**
 * Rewards whole-school HR still has to deliver (FB-102 F3) — the whole card opens Rewards to deliver. Anything for staff
 * who are leaving (or have left) is said first, in amber. Blank while it loads (no "0" flash); not a link if it failed.
 */
function ToDeliverCard({ summary, failed, onRetry }: { summary: RedemptionSummary | undefined; failed: boolean; onRetry: () => void }) {
  const tile = (
    <div style={{
      width: 38, height: 38, borderRadius: 10, display: 'flex', alignItems: 'center', justifyContent: 'center',
      background: POINTS_C.soft, color: POINTS_C.accent, border: `1px solid ${POINTS_C.border}`, fontSize: 15, flexShrink: 0,
    }}>
      <FontAwesomeIcon icon={faBoxOpen} />
    </div>
  );
  if (failed) {
    return (
      <div style={s.summaryCard}>
        {tile}
        <div style={{ minWidth: 0, flex: 1 }}>
          <div style={s.summaryLabel}>To deliver</div>
          <div style={{ ...s.summaryValue, color: C.mutedSoft }}>—</div>
          <div style={{ ...s.summarySub, color: C.muted }}>
            Couldn’t load.{' '}
            <button type="button" onClick={onRetry} style={{ padding: '14px 8px', margin: '-14px -8px', border: 'none', background: 'none', color: '#5a67d8', fontSize: 'inherit', fontWeight: 700, fontFamily: 'inherit', cursor: 'pointer' }}>Retry</button>
          </div>
        </div>
      </div>
    );
  }
  const n = summary?.toDeliver;
  const sub = !summary ? '\u00a0'
    : summary.forLeavers > 0
      ? <span style={{ color: '#b45309', fontWeight: 600 }}><FontAwesomeIcon icon={faCircleExclamation} style={{ marginRight: 4 }} /><strong>{summary.forLeavers} for leavers</strong></span>
      : n && summary.oldestRedeemedDate ? oldestText(summary.oldestRedeemedDate, todayInMalaysia()) : 'Nothing waiting';
  return (
    <Link to="/hr/rewards" className="prs-link-card" aria-label={n === undefined ? 'Open Rewards to deliver' : `To deliver: ${n}. Open Rewards to deliver`}
      style={{ ...s.summaryCard, textDecoration: 'none', color: 'inherit' }}>
      {tile}
      <div style={{ minWidth: 0, flex: 1 }}>
        <div style={s.summaryLabel}>To deliver</div>
        <div style={{ ...s.summaryValue, color: C.text }}>{n === undefined ? '\u00a0' : n.toLocaleString('en-MY')}</div>
        <div style={{ ...s.summarySub, color: C.muted }}>{sub}</div>
      </div>
      <FontAwesomeIcon icon={faChevronRight} aria-hidden style={{ fontSize: 12, color: '#94a3b8', alignSelf: 'center' }} />
    </Link>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Earning rules
// ─────────────────────────────────────────────────────────────────────────────

function EarningRulesSection({ rules: earningRules, onDelete }: {
  rules: PointsEarningRule[];
  onDelete: (rule: PointsEarningRule) => void;
}) {
  return (
    <section className="prs-card" style={s.section}>
      <SectionHeader
        title="Earning rules"
        sub="Each rule grants points when teachers complete the activity."
        action={
          <Link to="/settings/points-rewards/add/rule" className="prs-btn-primary" style={s.btnPrimary}>
            <FontAwesomeIcon icon={faPlus} style={{ fontSize: 10 }} />
            Add rule
          </Link>
        }
      />
      {earningRules.length === 0 ? (
        <EmptyState
          icon={faBolt}
          title="No earning rules yet"
          hint="Define how teachers earn points — by completing missions, training, or other activities."
          ctaLabel="Add first rule"
          ctaTo="/settings/points-rewards/add/rule"
        />
      ) : (
        <>
          <div className="prs-head" style={{ ...s.tableHeader, gridTemplateColumns: RULES_GRID }}>
            <span>Rule</span>
            <span style={{ textAlign: 'right' }}>Points</span>
            <span>Status</span>
            <span style={{ textAlign: 'right' }}>Actions</span>
          </div>
          <div style={s.list}>
            {earningRules.map(r => (
              <RuleRow key={r.id} rule={r} onDelete={() => onDelete(r)} />
            ))}
          </div>
        </>
      )}
    </section>
  );
}

// Grid template shared between the rules header and each rule row.
// Keeps column edges perfectly aligned without giving the rows their
// own width math.
const RULES_GRID = 'minmax(0, 1fr) 120px 90px 100px';

function RuleRow({ rule, onDelete }: {
  rule: PointsEarningRule;
  onDelete: () => void;
}) {
  const dim = rule.active ? 1 : 0.5;
  const cat = RULE_CATEGORY_META[rule.category as RuleCategory] ?? RULE_CATEGORY_META.other;
  return (
    <div className="prs-row" style={{ ...s.row, gridTemplateColumns: RULES_GRID }}>
      {/* Rule column — icon + title row (name + subtle category badge)
          + description sub-line. Two-line layout fills the natural
          horizontal slack the row otherwise had. */}
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12, minWidth: 0, opacity: dim }}>
        <div style={{ ...iconTile(POINTS_C.soft, POINTS_C.accent, POINTS_C.border), marginTop: 1 }}>
          {rule.icon && <FontAwesomeIcon icon={resolveRuleIcon(rule.icon)} style={{ fontSize: 13 }} />}
        </div>
        <div style={{ minWidth: 0, flex: 1 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <span style={s.rowTitle}>{rule.label}</span>
            <span style={{
              display: 'inline-flex', alignItems: 'center',
              padding: '1px 7px', height: 18, borderRadius: 6,
              fontSize: 10, fontWeight: 600,
              background: cat.bg, color: cat.color,
              border: `1px solid ${cat.border}`,
              letterSpacing: '-0.005em',
              flexShrink: 0,
            }}>
              {cat.label}
            </span>
          </div>
          {rule.description && (
            <div style={s.rowDescription}>{rule.description}</div>
          )}
        </div>
      </div>

      {/* Points column — right-aligned, bold, tabular-nums */}
      <div style={{ ...s.amountCell, opacity: dim }}>
        <span style={s.amountValue}>+{rule.amount.toLocaleString('en-MY')}</span>
        <span style={s.amountUnit}>pts</span>
      </div>

      {/* Status column — pill badge (edit page to flip) */}
      <div style={s.statusCell}>
        <StatusBadge tone={rule.active ? 'success' : 'muted'} label={rule.active ? 'Active' : 'Inactive'} />
      </div>

      {/* Actions column */}
      <div style={s.actionsCell}>
        <Link
          to={`/settings/points-rewards/edit/rule/${rule.id}`}
          className="prs-edit"
          aria-label={`Edit ${rule.label}`}
          style={s.iconBtnEdit}
        >
          <FontAwesomeIcon icon={faPen} style={{ fontSize: 11 }} />
        </Link>
        <button
          type="button"
          onClick={onDelete}
          className="prs-trash"
          aria-label={`Remove ${rule.label}`}
          style={s.iconBtnDanger}
        >
          <FontAwesomeIcon icon={faTrash} style={{ fontSize: 11 }} />
        </button>
      </div>
    </div>
  );
}
