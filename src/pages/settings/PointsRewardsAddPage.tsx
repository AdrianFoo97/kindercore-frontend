import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useGoBack } from '../../hooks/useGoBack.js';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faChevronRight, faChevronLeft, faCheck, faSackDollar, faCircleExclamation,
} from '@fortawesome/free-solid-svg-icons';
import {
  fetchAllEarningRules, fetchAllRewards,
  createRule, updateRule as updateRuleApi,
  createReward, updateReward as updateRewardApi,
  PointsEarningRule, PointsRewardItem, POINTS_LIMITS, pointsProblem, rmValueProblem, rmValueUnfinished, type ManagedRewardItem,
} from '../../api/points.js';
import { ApiError } from '../../api/client.js';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import {
  REWARD_ICON_OPTIONS, RULE_ICON_OPTIONS,
  RULE_CATEGORY_META, RuleCategory,
} from '../../constants/pointsMeta.js';
import { useToast } from '../../components/common/Toast.js';
import LoadingSpinner from '../../components/common/LoadingSpinner.js';

// One page, four modes — picked from the route params. Same form
// chrome, icon picker, and validation for add vs edit; rule vs reward
// just swaps which fields show and which mutators run on save.
type Mode = 'rule' | 'reward';

const C = {
  bg: '#f8fafc',
  card: '#ffffff',
  cardBorder: '#eceef2',
  divider: '#eef0f3',
  text: '#0f172a',
  muted: '#64748b',
  mutedSoft: '#64748b',
  danger: '#dc2626',
};
const POINTS_C = {
  accent: '#7c3aed',
  soft: '#f5f3ff',
  border: '#ddd6fe',
};
const SP = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 24, xxxl: 32 };

export default function PointsRewardsAddPage() {
  // Mode + intent are encoded in the URL path:
  //   /settings/points-rewards/add/:kind          — new
  //   /settings/points-rewards/edit/:kind/:id     — edit existing
  // Keeps the page bookmarkable and avoids stuffing the same intent
  // into query state.
  const { kind, id } = useParams<{ kind: string; id?: string }>();
  const mode: Mode = kind === 'rule' ? 'rule' : 'reward';
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const goBack = useGoBack('/settings/points-rewards');
  const qc = useQueryClient();
  const { showToast } = useToast();
  const { isMobile } = useIsMobile();

  const iconOptions = mode === 'rule' ? RULE_ICON_OPTIONS : REWARD_ICON_OPTIONS;

  // Pre-fill state from the existing item when editing. There's no
  // single-item fetch endpoint — reuse the same list queries (and
  // cache keys) the settings page already populates, and find this
  // row client-side. Falls back to defaults if the id is bogus (e.g.
  // stale link) — the form is still usable as an add.
  const { data: rulesList, isLoading: rulesLoading } = useQuery({
    queryKey: ['points-rules', 'all'], queryFn: fetchAllEarningRules, enabled: mode === 'rule',
  });
  const { data: rewardsList, isLoading: rewardsLoading } = useQuery({
    queryKey: ['points-rewards', 'all'], queryFn: fetchAllRewards, enabled: mode === 'reward',
  });
  const existing = isEdit
    ? (mode === 'rule' ? rulesList?.find(r => r.id === id) : rewardsList?.find(r => r.id === id))
    : undefined;
  const stillLoadingExisting = isEdit && (mode === 'rule' ? rulesLoading : rewardsLoading) && !existing;

  const [iconName, setIconName] = useState<string>(iconOptions[0].name);
  const [label, setLabel] = useState('');
  // Rule mode reuses `sub` state to hold the rule's description so we
  // don't need a parallel variable. The shape difference between rule
  // and reward is hidden behind the save function below.
  const [sub, setSub] = useState('');
  const [category, setCategory] = useState<RuleCategory>('mission');
  // Kept as typed (never clamped); `amountProblem` says what's wrong and keeps Save off.
  const [amountText, setAmountText] = useState<string>(mode === 'rule' ? '50' : '100');
  const [stock, setStock] = useState<PointsRewardItem['stock']>('in');
  // The reward's RM value as typed — never changed; HR-only (BR-PTS-26).
  const [rmText, setRmText] = useState('');
  // The server's words when it refuses the value (shown under the field until the next edit).
  const [serverRmProblem, setServerRmProblem] = useState<string | null>(null);
  // Active state is editable here. New items default to active so they
  // immediately surface to teachers; admins can flip them off here or
  // any time later from the settings list.
  const [active, setActive] = useState<boolean>(true);
  const [saving, setSaving] = useState(false);

  // Sync form fields once the existing row has loaded (edit mode only —
  // runs once, guarded by `hydrated` so it never clobbers user edits).
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => {
    if (!isEdit || !existing || hydrated) return;
    setIconName(existing.icon);
    setLabel(existing.label);
    if (mode === 'rule') {
      const r = existing as PointsEarningRule;
      setSub(r.description ?? '');
      setCategory((r.category as RuleCategory) ?? 'mission');
      setAmountText(String(r.amount));
    } else {
      const r = existing as ManagedRewardItem;
      setSub(r.sub ?? '');
      setAmountText(String(r.cost));
      setStock(r.stock);
      setRmText(r.rmValue ?? '');
    }
    setActive(existing.active);
    setHydrated(true);
  }, [existing, isEdit, hydrated, mode]);

  const amountProblem = mode === 'rule'
    ? pointsProblem(amountText, POINTS_LIMITS.ruleMin, POINTS_LIMITS.ruleMax)
    : pointsProblem(amountText, POINTS_LIMITS.costMin, POINTS_LIMITS.costMax);
  const amount = Number(amountText.trim());
  // RM value (BR-PTS-26): a new reward needs one, and a set one can't be cleared. A reward made before it was asked for
  // may still be saved for other changes while it has none — flagged, not blocked.
  const rmTyped = rmText.trim();
  const rmProblem = mode === 'reward' ? rmValueProblem(rmText) ?? serverRmProblem : null;
  const noValueYet = isEdit && !!existing && !(existing as ManagedRewardItem).rmValue && rmTyped === '';
  const rmBlocks = rmProblem !== null && !noValueYet;
  // Red (and announced) only for a real problem — not before anything is typed, nor mid-way through "15.".
  const rmWrong = rmBlocks && !rmValueUnfinished(rmText);
  const canSave = label.trim().length > 0 && !amountProblem && !rmBlocks && !saving;

  const selectedIcon = iconOptions.find(o => o.name === iconName)?.icon
    ?? iconOptions[0].icon;

  const save = async () => {
    if (!canSave) return;
    setSaving(true);
    try {
      if (mode === 'rule') {
        const payload = {
          icon: iconName, label: label.trim(),
          description: sub.trim() || null, amount, category, active,
        };
        if (isEdit && id) await updateRuleApi(id, payload);
        else await createRule(payload);
        qc.invalidateQueries({ queryKey: ['points-rules'] });
      } else {
        const payload = {
          icon: iconName, label: label.trim(), sub: sub.trim() || null,
          cost: amount, stock, active,
        };
        // Sent as typed. An edit with no value yet leaves it out, so the reward keeps none.
        if (isEdit && id) await updateRewardApi(id, rmTyped === '' ? payload : { ...payload, rmValue: rmTyped });
        else await createReward({ ...payload, rmValue: rmTyped });
        qc.invalidateQueries({ queryKey: ['points-rewards'] });
      }
      navigate('/settings/points-rewards');
    } catch (err) {
      setSaving(false);
      // A refused RM value: the server's words under the field. Anything else: the toast.
      const errors = err instanceof ApiError ? (err.body?.errors as { path?: unknown[]; message: string }[] | undefined) : undefined;
      const rm = errors?.find(e => e.path?.[0] === 'rmValue');
      if (rm) { setServerRmProblem(rm.message); return; }
      showToast(`Could not save this ${mode === 'rule' ? 'rule' : 'reward'}`, 'error');
    }
  };

  const title = isEdit
    ? (mode === 'rule' ? 'Edit earning rule' : 'Edit reward')
    : (mode === 'rule' ? 'Add earning rule' : 'Add reward');
  const subtitle = mode === 'rule'
    ? 'Define an activity that grants points when teachers complete it.'
    : 'Define a reward teachers can redeem with their points.';
  const amountLabel = mode === 'rule' ? 'Points granted' : 'Cost (points)';
  const saveLabel = saving ? 'Saving…' : isEdit ? 'Save changes' : (mode === 'rule' ? 'Save rule' : 'Save reward');

  if (stillLoadingExisting) {
    return (
      <div className="m-pad" style={{ padding: '28px 32px', background: C.bg, minHeight: '100vh', color: C.text }}>
        <div style={{ maxWidth: 680, margin: '0 auto', padding: '48px 0', textAlign: 'center', color: C.muted, fontSize: 13 }}>
          <LoadingSpinner />
        </div>
      </div>
    );
  }

  return (
    <div className="m-pad" style={{ padding: '28px 32px', background: C.bg, minHeight: '100vh', color: C.text }}>
      <style>{`
        .pra-icon-btn:not([aria-pressed="true"]):hover { background: #f1f5f9; border-color: #cbd5e1; color: ${C.text}; }
        .pra-input:focus { outline: none; border-color: ${POINTS_C.accent}; box-shadow: 0 0 0 3px ${POINTS_C.accent}1a; }
        .pra-cancel:hover { background: #f1f5f9; }
        .pra-back-btn:hover { background: #f1f5f9; color: ${C.text}; border-color: #cbd5e1; }
      `}</style>

      <div style={{ maxWidth: 680, margin: '0 auto' }}>
        {/* Back button + breadcrumb row */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 14 }}>
          <button
            type="button"
            onClick={goBack}
            className="pra-back-btn back-btn"
            title="Back to Points & Rewards"
            aria-label="Back"
            style={{
              width: 32, height: 32, borderRadius: 8,
              border: `1px solid ${C.cardBorder}`,
              background: '#fff', color: C.muted,
              display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
              fontSize: 12, cursor: 'pointer', flexShrink: 0,
              transition: 'background 120ms ease, color 120ms ease, border-color 120ms ease',
            }}
          >
            <FontAwesomeIcon icon={faChevronLeft} style={{ fontSize: 11 }} />
          </button>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, flexWrap: 'wrap', rowGap: 4, minWidth: 0 }}>
            <Link to="/" style={{ color: C.muted, textDecoration: 'none', fontWeight: 500 }}>Settings</Link>
            <FontAwesomeIcon icon={faChevronRight} style={{ fontSize: 9, color: C.mutedSoft }} />
            <Link to="/settings/points-rewards" style={{ color: C.muted, textDecoration: 'none', fontWeight: 500 }}>Points & Rewards</Link>
            <FontAwesomeIcon icon={faChevronRight} style={{ fontSize: 9, color: C.mutedSoft }} />
            <span style={{ color: C.text, fontWeight: 600 }}>
              {isEdit
                ? (mode === 'rule' ? 'Edit rule' : 'Edit reward')
                : (mode === 'rule' ? 'Add rule' : 'Add reward')}
            </span>
          </div>
        </div>

        {/* Header */}
        <div style={{ marginBottom: SP.lg }}>
          <div style={{
            fontSize: 10, fontWeight: 700, color: POINTS_C.accent,
            textTransform: 'uppercase', letterSpacing: '0.1em',
            display: 'inline-flex', alignItems: 'center', gap: 6,
          }}>
            <FontAwesomeIcon icon={faSackDollar} style={{ fontSize: 10 }} />
            Points & Rewards
          </div>
          <h1 style={{
            margin: '4px 0 0', fontSize: 22, fontWeight: 800, color: C.text,
            letterSpacing: '-0.02em',
          }}>
            {title}
          </h1>
          <p style={{
            margin: '6px 0 0', fontSize: 13, fontWeight: 500, color: C.muted,
            lineHeight: 1.55,
          }}>
            {subtitle}
          </p>
        </div>

        {/* Form card */}
        <div style={{
          background: C.card, border: `1px solid ${C.cardBorder}`, borderRadius: 14,
          boxShadow: '0 1px 2px rgba(15,23,42,0.03)',
          padding: SP.xl, display: 'flex', flexDirection: 'column', gap: SP.lg,
        }}>
          {/* Icon picker */}
          <Field label="Icon" hint="Pick the icon that best represents this item.">
            <div style={{
              display: 'grid', gap: 8,
              gridTemplateColumns: 'repeat(auto-fill, minmax(56px, 1fr))',
            }}>
              {iconOptions.map(opt => {
                const active = opt.name === iconName;
                return (
                  <button
                    key={opt.name}
                    type="button"
                    onClick={() => setIconName(opt.name)}
                    className="pra-icon-btn"
                    aria-pressed={active}
                    title={opt.name}
                    style={{
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      height: 56, borderRadius: 10,
                      background: active ? POINTS_C.soft : '#fff',
                      color: active ? POINTS_C.accent : C.muted,
                      border: `1px solid ${active ? POINTS_C.accent : C.cardBorder}`,
                      cursor: 'pointer', fontSize: 18,
                      transition: 'background 120ms ease, border-color 120ms ease, color 120ms ease',
                      boxShadow: active ? `0 0 0 3px ${POINTS_C.accent}1a` : 'none',
                    }}
                  >
                    <FontAwesomeIcon icon={opt.icon} />
                  </button>
                );
              })}
            </div>
          </Field>

          {/* Label */}
          <Field
            label={mode === 'rule' ? 'Activity' : 'Reward name'}
            hint={mode === 'rule' ? 'e.g. "Complete a mission".' : 'e.g. "Coffee voucher".'}
          >
            <input
              className="pra-input"
              value={label}
              onChange={e => setLabel(e.target.value)}
              placeholder={mode === 'rule' ? 'Complete a mission' : 'Coffee voucher'}
              style={inputStyle}
            />
          </Field>

          {/* Category — rule only. Drives the subtle badge in the list. */}
          {mode === 'rule' && (
            <Field label="Category" hint="Subtle badge shown next to the rule name in the admin list.">
              <select
                className="pra-input"
                value={category}
                onChange={e => setCategory(e.target.value as RuleCategory)}
                style={inputStyle}
              >
                {(Object.keys(RULE_CATEGORY_META) as RuleCategory[]).map(k => (
                  <option key={k} value={k}>{RULE_CATEGORY_META[k].label}</option>
                ))}
              </select>
            </Field>
          )}

          {/* Description — shown for both rules and rewards. For rules it's the awarded-when context; for rewards the
              short detail staff read under the name (never the RM value — that's its own HR-only field below). */}
          <Field
            label="Description"
            hint={mode === 'rule'
              ? 'One-line context shown under the rule name (e.g. when the rule fires).'
              : 'Staff see this under the name, e.g. “Any drink at the café”.'}
          >
            <textarea
              className="pra-input"
              value={sub}
              onChange={e => setSub(e.target.value)}
              placeholder={mode === 'rule'
                ? 'Awarded when a teacher completes an approved mission.'
                : 'Any drink at the café'}
              rows={3}
              style={{
                ...inputStyle,
                resize: 'vertical',
                minHeight: 72,
                lineHeight: 1.5,
              }}
            />
          </Field>

          {/* Status — flips whether the item is shown to teachers. */}
          <Field
            label="Status"
            hint="Only active items appear on the teacher's rewards page. Toggle off to hide without deleting."
          >
            <div style={{
              display: 'flex', alignItems: 'center', gap: 12,
              padding: '8px 12px',
              border: `1px solid ${C.cardBorder}`, borderRadius: 8,
              background: '#fff',
            }}>
              <ActiveToggle
                active={active}
                onChange={() => setActive(v => !v)}
                label={active ? 'Deactivate' : 'Activate'}
              />
              <span style={{
                fontSize: 13, fontWeight: 600,
                color: active ? '#059669' : C.muted,
              }}>
                {active ? 'Active' : 'Inactive'}
              </span>
              <span style={{
                marginLeft: 'auto', fontSize: 11, fontWeight: 500,
                color: C.muted,
              }}>
                {active ? 'Visible to teachers' : 'Hidden from teachers'}
              </span>
            </div>
          </Field>

          {/* Reward: Cost | RM value, then Stock (one column on a phone). Rule: the amount, full width. */}
          <div style={{
            display: 'grid', gap: SP.md,
            gridTemplateColumns: mode === 'reward' && !isMobile ? 'minmax(0, 1fr) minmax(0, 1fr)' : '1fr',
          }}>
            {/* The problem line sits outside the <label> so it describes the field rather than naming it. */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0 }}>
              <Field label={amountLabel} hint={mode === 'reward' ? 'What staff spend.' : undefined}>
                <input
                  className="pra-input"
                  type="text" inputMode="numeric"
                  value={amountText}
                  onChange={e => setAmountText(e.target.value)}
                  aria-invalid={!!amountProblem}
                  aria-describedby={amountProblem ? 'pra-amount-problem' : undefined}
                  style={{ ...inputStyle, ...(isMobile ? phoneInput : {}), textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}
                />
              </Field>
              {amountProblem && (
                <span id="pra-amount-problem" role="alert" style={{ fontSize: 12, fontWeight: 600, color: '#b91c1c', lineHeight: 1.4 }}>
                  {amountProblem}
                </span>
              )}
            </div>
            {mode === 'reward' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0 }}>
                <Field label="RM value" hint="Staff never see this.">
                  <span style={{ position: 'relative', display: 'block' }}>
                    <span aria-hidden style={{
                      position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)',
                      fontSize: 13, fontWeight: 600, color: C.muted, pointerEvents: 'none',
                    }}>RM</span>
                    <input
                      className="pra-input"
                      type="text" inputMode="decimal" placeholder="0.00"
                      value={rmText}
                      onChange={e => { setRmText(e.target.value); setServerRmProblem(null); }}
                      aria-invalid={rmWrong}
                      aria-describedby={rmProblem ? 'pra-rm-problem' : undefined}
                      style={{ ...inputStyle, ...(isMobile ? phoneInput : {}), paddingLeft: 40, fontVariantNumeric: 'tabular-nums' }}
                    />
                  </span>
                </Field>
                <RmValueLine problem={rmProblem} noValueYet={noValueYet} wrong={rmWrong} />
              </div>
            )}
            {mode === 'reward' && (
              <Field label="Stock">
                <select
                  className="pra-input"
                  value={stock}
                  onChange={e => setStock(e.target.value as PointsRewardItem['stock'])}
                  style={inputStyle}
                >
                  <option value="in">In stock</option>
                  <option value="limited">Limited</option>
                  <option value="out">Out of stock</option>
                </select>
              </Field>
            )}
          </div>

          {/* Footer */}
          <div style={{
            display: 'flex', justifyContent: 'flex-end', gap: 10,
            paddingTop: SP.md,
            borderTop: `1px solid ${C.divider}`,
          }}>
            <button
              type="button"
              onClick={goBack}
              className="pra-cancel"
              style={{
                display: 'inline-flex', alignItems: 'center',
                height: 34, padding: '0 16px', borderRadius: 8,
                background: '#fff', color: C.muted,
                border: `1px solid ${C.cardBorder}`,
                fontSize: 13, fontWeight: 600, fontFamily: 'inherit',
                cursor: 'pointer',
              }}
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={save}
              disabled={!canSave}
              style={{
                display: 'inline-flex', alignItems: 'center', gap: 6,
                height: 34, padding: '0 16px', borderRadius: 8,
                background: canSave ? POINTS_C.accent : '#cbd5e1',
                color: '#fff', border: 'none',
                fontSize: 13, fontWeight: 700, fontFamily: 'inherit',
                cursor: canSave ? 'pointer' : 'default',
              }}
            >
              {!saving && <FontAwesomeIcon icon={faCheck} style={{ fontSize: 11 }} />}
              {saveLabel}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// Inline switch — violet when active, slate when inactive. Used in
// the Status field above; flips active state without leaving the form.
function ActiveToggle({
  active, onChange, label,
}: {
  active: boolean; onChange: () => void; label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={active}
      aria-label={label} title={label}
      onClick={onChange}
      style={{
        position: 'relative',
        width: 36, height: 20, borderRadius: 999,
        background: active ? POINTS_C.accent : '#cbd5e1',
        border: 'none', cursor: 'pointer',
        padding: 0, flexShrink: 0,
        transition: 'background 160ms ease',
      }}
    >
      <span style={{
        position: 'absolute',
        top: 2, left: active ? 18 : 2,
        width: 16, height: 16, borderRadius: '50%',
        background: '#fff',
        boxShadow: '0 1px 2px rgba(15,23,42,0.18)',
        transition: 'left 160ms cubic-bezier(0.4, 0, 0.2, 1)',
      }} />
    </button>
  );
}

/**
 * Under the RM value: amber on a reward that has had no value since before it was asked for (saves anyway); red when
 * what's typed can't be kept (`wrong`); grey while it's still being typed (nothing is wrong yet).
 */
function RmValueLine({ problem, noValueYet, wrong }: { problem: string | null; noValueYet: boolean; wrong: boolean }) {
  if (!problem) return null;
  const line: React.CSSProperties = { fontSize: 12, lineHeight: 1.4 };
  if (noValueYet) {
    return (
      <span id="pra-rm-problem" style={{ ...line, fontWeight: 600, color: '#b45309', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
        <FontAwesomeIcon icon={faCircleExclamation} style={{ fontSize: 11 }} /> No RM value yet. Other changes still save.
      </span>
    );
  }
  if (!wrong) return <span id="pra-rm-problem" style={{ ...line, color: C.muted }}>{problem}</span>;
  return <span id="pra-rm-problem" role="alert" style={{ ...line, fontWeight: 600, color: '#b91c1c' }}>{problem}</span>;
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label style={{ display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0 }}>
      <span style={{
        fontSize: 11, fontWeight: 700, color: C.text,
        letterSpacing: '-0.005em',
      }}>
        {label}
      </span>
      {hint && (
        <span style={{ fontSize: 11, fontWeight: 500, color: C.muted, lineHeight: 1.4 }}>
          {hint}
        </span>
      )}
      {children}
    </label>
  );
}

/** Phone inputs: 44 high, 16 px so iOS doesn't zoom in. */
const phoneInput: React.CSSProperties = { minHeight: 44, fontSize: 16 };

const inputStyle: React.CSSProperties = {
  width: '100%', minWidth: 0,
  padding: '8px 12px', borderRadius: 8,
  border: `1px solid ${C.cardBorder}`,
  background: '#fff', color: C.text,
  fontSize: 13, fontFamily: 'inherit',
  boxSizing: 'border-box',
  transition: 'border-color 120ms ease, box-shadow 120ms ease',
};
