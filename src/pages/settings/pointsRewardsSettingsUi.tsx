import { Link } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faPlus } from '@fortawesome/free-solid-svg-icons';

// Settings → Points & rewards: the page's tokens, the pieces both of its tables use (status pill, section header, empty
// state, icon tile) and its styles. Split from PointsRewardsSettingsPage.tsx at B9.

// ─── Tokens ───────────────────────────────────────────────────────────────
// Matches the rest of the settings surfaces. Page owns its own palette
// so the points-specific violet doesn't bleed into other pages, but the
// neutrals are aligned with TeacherCompensationPage / TeacherRewardsPage.
export const C = {
  bg: '#f8fafc',
  card: '#ffffff',
  cardBorder: '#eceef2',
  cardBorderHover: '#d8dde7',
  divider: '#eef0f3',
  text: '#0f172a',
  textSub: '#3f4b5c',
  muted: '#64748b',
  mutedSoft: '#64748b',
  primary: '#5a67d8',
  primarySoft: '#eef2ff',
  primaryBorder: '#c7d2fe',
  success: '#059669',
  successSoft: '#ecfdf5',
  successBorder: '#a7f3d0',
  warning: '#d97706',
  warningSoft: '#fffbeb',
  warningBorder: '#fde68a',
  danger: '#dc2626',
  dangerSoft: '#fef2f2',
  dangerBorder: '#fecaca',
  slateSoft: '#f1f5f9',
};

export const POINTS_C = {
  accent: '#7c3aed',
  soft: '#f5f3ff',
  border: '#ddd6fe',
  deep: '#5b21b6',
};

export const SP = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 24, xxxl: 32 };
export const RADIUS = 12;
export const RADIUS_LG = 14;
export const SHADOW = '0 1px 2px rgba(15,23,42,0.03)';
export const SHADOW_HOVER = '0 1px 2px rgba(15,23,42,0.04), 0 6px 18px rgba(15,23,42,0.05)';

// ─────────────────────────────────────────────────────────────────────────────
// Shared bits
// ─────────────────────────────────────────────────────────────────────────────

// Unified status pill — used for Active/Inactive AND for In Stock /
// Limited / Out of Stock. Same shape across the page so the column
// reads as a true "Status" column with consistent grammar.
export type BadgeTone = 'success' | 'warning' | 'muted' | 'danger';
export function StatusBadge({ tone, label }: { tone: BadgeTone; label: string }) {
  const palette =
    tone === 'success' ? { color: C.success, bg: C.successSoft, border: C.successBorder }
    : tone === 'warning' ? { color: C.warning, bg: C.warningSoft, border: C.warningBorder }
    : tone === 'danger'  ? { color: C.danger,  bg: C.dangerSoft,  border: C.dangerBorder }
    :                      { color: C.muted,   bg: C.slateSoft,   border: '#e2e8f0' };
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center',
      padding: '2px 8px', height: 20, borderRadius: 999,
      fontSize: 10, fontWeight: 700,
      background: palette.bg, color: palette.color,
      border: `1px solid ${palette.border}`,
      textTransform: 'uppercase', letterSpacing: '0.06em',
      whiteSpace: 'nowrap',
    }}>
      {label}
    </span>
  );
}

export function SectionHeader({
  title, sub, action, titleId,
}: {
  title: string; sub?: string; action?: React.ReactNode;
  /** Lets a link elsewhere on the page move focus to this heading. */
  titleId?: string;
}) {
  return (
    <div style={s.sectionHeader}>
      <div style={{ minWidth: 0 }}>
        <h2 id={titleId} tabIndex={titleId ? -1 : undefined} style={{ ...s.sectionTitle, outline: 'none' }}>{title}</h2>
        {sub && <p style={s.sectionSub}>{sub}</p>}
      </div>
      {action}
    </div>
  );
}

export function EmptyState({
  icon, title, hint, ctaLabel, ctaTo,
}: {
  icon: any; title: string; hint: string; ctaLabel: string; ctaTo: string;
}) {
  return (
    <div style={s.emptyState}>
      <div style={{
        width: 48, height: 48, borderRadius: 14,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        background: POINTS_C.soft, color: POINTS_C.accent,
        border: `1px solid ${POINTS_C.border}`,
        fontSize: 18, marginBottom: 12,
      }}>
        <FontAwesomeIcon icon={icon} />
      </div>
      <h3 style={{
        margin: '0 0 4px', fontSize: 15, fontWeight: 800, color: C.text,
        letterSpacing: '-0.012em',
      }}>
        {title}
      </h3>
      <p style={{
        margin: '0 auto 14px', fontSize: 13, color: C.muted, lineHeight: 1.55,
        maxWidth: 380,
      }}>
        {hint}
      </p>
      <Link to={ctaTo} className="prs-empty-cta" style={{
        display: 'inline-flex', alignItems: 'center', gap: 6,
        height: 32, padding: '0 14px', borderRadius: 8,
        background: POINTS_C.accent, color: '#fff',
        fontSize: 12, fontWeight: 700, textDecoration: 'none',
        transition: 'background 160ms ease',
      }}>
        <FontAwesomeIcon icon={faPlus} style={{ fontSize: 10 }} />
        {ctaLabel}
      </Link>
    </div>
  );
}

export function iconTile(bg: string, fg: string, border: string): React.CSSProperties {
  return {
    width: 36, height: 36, borderRadius: 9,
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    background: bg, color: fg,
    border: `1px solid ${border}`,
    flexShrink: 0,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Styles
// ─────────────────────────────────────────────────────────────────────────────

export const s: Record<string, React.CSSProperties> = {
  page: {
    padding: `${SP.xxl}px ${SP.xxl}px ${SP.xxxl + SP.lg}px`,
    background: C.bg, minHeight: '100vh', color: C.text,
    fontFamily: 'system-ui, -apple-system, "Segoe UI", sans-serif',
  },
  inner: { maxWidth: 1200, margin: '0 auto' },

  // Breadcrumb
  breadcrumb: {
    display: 'flex', alignItems: 'center', gap: SP.sm, fontSize: 12,
    flexWrap: 'wrap', rowGap: 4, minWidth: 0,
    marginBottom: 14,
  },
  crumbLink: { color: C.muted, textDecoration: 'none', fontWeight: 500 },
  crumbCurrent: { color: C.text, fontWeight: 600 },

  // Page header
  pageHeader: {
    display: 'flex', alignItems: 'flex-start',
    flexWrap: 'wrap', gap: SP.md,
    marginBottom: SP.xl,
  },
  eyebrow: {
    fontSize: 10, fontWeight: 800, color: POINTS_C.accent,
    textTransform: 'uppercase' as const, letterSpacing: '0.1em',
    display: 'inline-flex', alignItems: 'center', gap: 6,
  },
  heading: {
    margin: '4px 0 0', fontSize: 26, fontWeight: 800, color: C.text,
    letterSpacing: '-0.025em', lineHeight: 1.15,
  },

  // Summary cards
  summaryGrid: {
    display: 'grid', gap: SP.md,
    gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
    marginBottom: SP.xl,
  },
  summaryCard: {
    background: C.card, border: `1px solid ${C.cardBorder}`,
    borderRadius: RADIUS, padding: SP.lg,
    boxShadow: SHADOW,
    display: 'flex', alignItems: 'center', gap: SP.md,
    minWidth: 0,
  },
  summaryLabel: {
    fontSize: 11, fontWeight: 700, color: C.muted,
    textTransform: 'uppercase' as const, letterSpacing: '0.06em',
  },
  summaryValue: {
    marginTop: 2, fontSize: 22, fontWeight: 800,
    letterSpacing: '-0.018em', lineHeight: 1.1,
    fontVariantNumeric: 'tabular-nums' as const,
  },
  summarySub: {
    marginTop: 2, fontSize: 11, fontWeight: 500, color: C.mutedSoft,
    lineHeight: 1.4,
    overflow: 'hidden' as const, textOverflow: 'ellipsis' as const,
    display: '-webkit-box' as const,
    WebkitLineClamp: 2 as any,
    WebkitBoxOrient: 'vertical' as any,
  },

  // Section card
  section: {
    background: C.card, border: `1px solid ${C.cardBorder}`,
    borderRadius: RADIUS_LG, boxShadow: SHADOW,
    overflow: 'hidden',
  },
  sectionHeader: {
    display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between',
    gap: SP.md, padding: '18px 20px',
    borderBottom: `1px solid ${C.divider}`,
  },
  sectionTitle: {
    margin: 0, fontSize: 16, fontWeight: 800, color: C.text,
    letterSpacing: '-0.012em',
  },
  sectionSub: {
    margin: '4px 0 0', fontSize: 12, fontWeight: 500, color: C.muted,
    lineHeight: 1.5, maxWidth: 640,
  },

  // Table header — column labels above the rows. Mirrors the row's
  // grid template so columns line up perfectly with their data.
  tableHeader: {
    display: 'grid', alignItems: 'center', gap: 16,
    padding: '10px 20px',
    background: C.slateSoft,
    borderBottom: `1px solid ${C.divider}`,
    fontSize: 10, fontWeight: 800, color: C.muted,
    textTransform: 'uppercase' as const, letterSpacing: '0.08em',
  },
  // List + rows — grid-based so columns align with the table header.
  // Each row component sets its own gridTemplateColumns (RULES_GRID
  // or REWARDS_GRID) so rules and rewards can have different layouts.
  list: { display: 'flex', flexDirection: 'column' as const },
  row: {
    display: 'grid', alignItems: 'center', gap: 16,
    padding: '10px 20px',
    borderBottom: `1px solid ${C.divider}`,
  },
  rowDescription: {
    marginTop: 2, fontSize: 12, fontWeight: 500, color: C.muted,
    lineHeight: 1.4,
    overflow: 'hidden' as const, textOverflow: 'ellipsis' as const,
    display: '-webkit-box' as const,
    WebkitLineClamp: 2 as any,
    WebkitBoxOrient: 'vertical' as any,
  },
  // Cell helpers — each maps to a column in the table.
  amountCell: {
    display: 'inline-flex', alignItems: 'baseline', justifyContent: 'flex-end',
    gap: 4, whiteSpace: 'nowrap' as const,
  },
  statusCell: {
    display: 'inline-flex', alignItems: 'center', gap: 10,
  },
  actionsCell: {
    display: 'inline-flex', alignItems: 'center', justifyContent: 'flex-end',
    gap: 6,
  },
  rowTitle: {
    fontSize: 14, fontWeight: 700, color: C.text,
    letterSpacing: '-0.005em',
    overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' as const,
  },
  // Points value typography — bold, deep violet, tabular-nums so
  // column values line up perfectly down the table.
  amountValue: {
    fontSize: 16, fontWeight: 800, color: POINTS_C.deep,
    letterSpacing: '-0.018em', fontVariantNumeric: 'tabular-nums' as const,
  },
  amountUnit: {
    fontSize: 11, fontWeight: 600, color: C.muted,
  },
  iconBtnEdit: {
    display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
    width: 32, height: 32, borderRadius: 8,
    background: '#fff', color: C.muted,
    border: `1px solid ${C.cardBorder}`,
    cursor: 'pointer', fontFamily: 'inherit', flexShrink: 0,
    textDecoration: 'none',
    transition: 'background 120ms ease, color 120ms ease, border-color 120ms ease',
  },
  iconBtnDanger: {
    display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
    width: 32, height: 32, borderRadius: 8,
    background: '#fff', color: C.danger,
    border: `1px solid ${C.dangerBorder}`,
    cursor: 'pointer', fontFamily: 'inherit', flexShrink: 0,
    transition: 'background 120ms ease, color 120ms ease, border-color 120ms ease',
  },

  // Primary CTA (Add rule / Add reward)
  btnPrimary: {
    display: 'inline-flex', alignItems: 'center', gap: 6,
    height: 32, padding: '0 14px', borderRadius: 8,
    fontSize: 12, fontWeight: 700, fontFamily: 'inherit',
    background: POINTS_C.accent, color: '#fff', border: 'none',
    cursor: 'pointer', flexShrink: 0,
    textDecoration: 'none',
    boxShadow: `0 1px 2px ${POINTS_C.accent}40`,
  },

  // Secondary ghost (Preview teacher view)
  btnGhost: {
    display: 'inline-flex', alignItems: 'center', gap: 6,
    height: 36, padding: '0 14px', borderRadius: 10,
    fontSize: 13, fontWeight: 600, fontFamily: 'inherit',
    background: C.card, color: C.textSub,
    border: `1px solid ${C.cardBorder}`,
    cursor: 'pointer', flexShrink: 0,
    textDecoration: 'none',
  },

  // Empty state
  emptyState: {
    padding: '40px 20px', textAlign: 'center' as const,
    display: 'flex', flexDirection: 'column' as const, alignItems: 'center',
  },
};
