import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCircleExclamation } from '@fortawesome/free-solid-svg-icons';
import {
  createReward, createRule, updateReward, updateRule, POINTS_LIMITS, pointsProblem, rmValueProblem, rmValueUnfinished,
  type ManagedRewardItem, type PointsEarningRule, type PointsRewardItem,
} from '../../../api/points.js';
import { ApiError } from '../../../api/client.js';
import { FormSwitch } from '../../../components/common/FormRow.js';
import { useToast } from '../../../components/common/Toast.js';
import { REWARD_ICON_OPTIONS, RULE_CATEGORY_META, RULE_ICON_OPTIONS, STOCK_LABEL, type RuleCategory } from '../../../constants/pointsMeta.js';
import { useIsMobile } from '../../../hooks/useIsMobile.js';
import { listCard } from '../orderedList/orderedListStyles.js';
import { C, filledBtn, type PointsItemKind } from './pointsSettings.js';

/** Child safety (BR-PTS-41): points for “nothing happened” teach people to stay quiet. */
const SAFETY_HINT = 'Don’t reward having no incidents, complaints or sick days. It stops people reporting. Reward reporting and training instead.';

/** The fields of an earning rule or a reward, as typed — a rule's description and a reward's detail are the same box. */
function startingValues(kind: PointsItemKind, item: PointsEarningRule | ManagedRewardItem | null) {
  const rule = kind === 'rule' ? item as PointsEarningRule | null : null;
  const reward = kind === 'reward' ? item as ManagedRewardItem | null : null;
  return {
    icon: item?.icon ?? (kind === 'rule' ? RULE_ICON_OPTIONS : REWARD_ICON_OPTIONS)[0].name,
    label: item?.label ?? '',
    detail: rule?.description ?? reward?.sub ?? '',
    category: (rule?.category ?? 'mission') as RuleCategory,
    // Points and RM value stay exactly as typed; the problem under the box says what's wrong and keeps Save off.
    points: String(rule?.amount ?? reward?.cost ?? (kind === 'rule' ? 50 : 100)),
    stock: reward?.stock ?? 'in' as PointsRewardItem['stock'],
    rmValue: reward?.rmValue ?? '',
    active: item?.active ?? true,
  };
}

/** Add or edit one earning rule or reward. `item`: the one being edited, already loaded; null adds a new one. */
export default function PointsItemForm({ kind, item, onDone }: {
  kind: PointsItemKind; item: PointsEarningRule | ManagedRewardItem | null; onDone: () => void;
}) {
  const qc = useQueryClient();
  const { showToast } = useToast();
  const { isMobile } = useIsMobile();
  const isRule = kind === 'rule';
  const [v, setV] = useState(() => startingValues(kind, item));
  const set = (patch: Partial<typeof v>) => setV(old => ({ ...old, ...patch }));
  const [saving, setSaving] = useState(false);
  // Left while it saves (Cancel, Back, the menu): the save finishes, but mustn't move them again.
  const onScreen = useRef(false);
  useEffect(() => {
    onScreen.current = true;
    return () => { onScreen.current = false; };
  }, []);
  // The server's words when it refuses the RM value (under the field until the next edit).
  const [serverRmProblem, setServerRmProblem] = useState<string | null>(null);

  const pointsWrong = isRule
    ? pointsProblem(v.points, POINTS_LIMITS.ruleMin, POINTS_LIMITS.ruleMax)
    : pointsProblem(v.points, POINTS_LIMITS.costMin, POINTS_LIMITS.costMax);
  // RM value (BR-PTS-26): a new reward needs one, and a set one can't be cleared. A reward made before it was asked for
  // may still be saved for other changes while it has none — flagged, not blocked.
  const rmTyped = v.rmValue.trim();
  const rmProblem = isRule ? null : rmValueProblem(v.rmValue) ?? serverRmProblem;
  const noValueYet = !isRule && !!item && !(item as ManagedRewardItem).rmValue && rmTyped === '';
  const rmBlocks = rmProblem !== null && !noValueYet;
  // Red (and announced) only for a real problem — not before anything is typed, nor mid-way through "15.".
  const rmWrong = rmBlocks && !rmValueUnfinished(v.rmValue);
  const nameMissing = v.label.trim() === '';
  const canSave = !nameMissing && !pointsWrong && !rmBlocks && !saving;

  const send = async () => {
    const shared = { icon: v.icon, label: v.label.trim(), active: v.active };
    const detail = v.detail.trim() || null;
    const points = Number(v.points.trim());
    if (isRule) {
      const body = { ...shared, description: detail, amount: points, category: v.category };
      await (item ? updateRule(item.id, body) : createRule(body));
    } else {
      const body = { ...shared, sub: detail, cost: points, stock: v.stock };
      // Sent as typed. An edit with no value yet leaves it out, so the reward keeps none.
      if (item) await updateReward(item.id, rmTyped === '' ? body : { ...body, rmValue: rmTyped });
      else await createReward({ ...body, rmValue: rmTyped });
    }
  };
  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!canSave) return;
    setSaving(true);
    try {
      await send();
    } catch (err) {
      setSaving(false);
      // A refused RM value: the server's words under the field. Anything else: the toast.
      const errors = err instanceof ApiError ? (err.body?.errors as { path?: unknown[]; message: string }[] | undefined) : undefined;
      const refused = errors?.find(x => x.path?.[0] === 'rmValue');
      if (refused) setServerRmProblem(refused.message);
      else showToast(`Couldn’t save the ${kind}.`, 'error');
      return;
    }
    // Waited for, so opening the item again straight away never shows (and saves back) the old values.
    await qc.invalidateQueries({ queryKey: [isRule ? 'points-rules' : 'points-rewards'] });
    showToast(item ? 'Saved' : isRule ? 'Rule added' : 'Reward added');
    if (onScreen.current) onDone();
  };

  const box: React.CSSProperties = { ...input, ...(isMobile ? { minHeight: 44, fontSize: 16 } : { minHeight: 36 }) };
  const saveLabel = saving ? 'Saving…' : item ? 'Save' : isRule ? 'Add rule' : 'Add reward';
  return (
    <form onSubmit={save} noValidate style={{ ...listCard, padding: isMobile ? 16 : 24, display: 'flex', flexDirection: 'column', gap: 24 }}>
      <style>{`
        .pts-input:focus { outline: none; border-color: ${C.accent}; box-shadow: 0 0 0 3px ${C.accentSoft}; }
        @media (hover: hover) {
          .pts-icon:not([aria-pressed="true"]):hover { background: ${C.greySoft}; }
          .pts-cancel:hover { background: ${C.tint}; }
        }
      `}</style>

      <IconPicker options={isRule ? RULE_ICON_OPTIONS : REWARD_ICON_OPTIONS} value={v.icon} onChange={icon => set({ icon })} />

      <Field label={isRule ? 'Activity' : 'Reward name'} hint={isRule ? SAFETY_HINT : undefined}
        problem={nameMissing && <span style={quietLine}>{isRule ? 'Enter the activity.' : 'Enter the reward’s name.'}</span>}>
        {a11y => <input {...a11y} className="pts-input" value={v.label} onChange={e => set({ label: e.target.value })} placeholder={isRule ? 'Complete a mission' : 'Coffee voucher'} style={box} />}
      </Field>

      {isRule && (
        <Field label="Category">
          {a11y => (
            <select {...a11y} className="pts-input" value={v.category} onChange={e => set({ category: e.target.value as RuleCategory })} style={box}>
              {(Object.keys(RULE_CATEGORY_META) as RuleCategory[]).map(k => <option key={k} value={k}>{RULE_CATEGORY_META[k].label}</option>)}
            </select>
          )}
        </Field>
      )}

      <Field label="Description" hint={isRule ? 'Staff see this under the name, e.g. when the points are given.' : 'Staff see this under the name, e.g. “Any drink at the café”.'}>
        {a11y => (
          <textarea {...a11y} className="pts-input" rows={3} value={v.detail} onChange={e => set({ detail: e.target.value })}
            placeholder={isRule ? 'Given when a mission is approved' : 'Any drink at the café'} style={{ ...box, resize: 'vertical', minHeight: 72, lineHeight: 1.5 }} />
        )}
      </Field>

      {/* Reward: cost and RM value side by side, then stock (one column on a phone). Rule: the points alone. */}
      <div style={{ display: 'grid', gap: 16, gridTemplateColumns: !isRule && !isMobile ? 'minmax(0, 1fr) minmax(0, 1fr)' : 'minmax(0, 1fr)' }}>
        <Field label={isRule ? 'Points granted' : 'Cost (points)'} hint={isRule ? undefined : 'What staff spend.'}
          problem={pointsWrong && <span role="alert" style={problemLine(C.red)}>{pointsWrong}</span>}>
          {a11y => (
            <input {...a11y} className="pts-input" type="text" inputMode="numeric" value={v.points} onChange={e => set({ points: e.target.value })}
              aria-invalid={!!pointsWrong} style={{ ...box, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }} />
          )}
        </Field>
        {!isRule && (
          <Field label="RM value" hint="Staff never see this." problem={rmProblem && <RmValueLine problem={rmProblem} noValueYet={noValueYet} wrong={rmWrong} />}>
            {a11y => (
              <span style={{ position: 'relative', display: 'block' }}>
                <span aria-hidden style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', fontSize: 13, fontWeight: 600, color: C.muted, pointerEvents: 'none' }}>RM</span>
                <input {...a11y} className="pts-input" type="text" inputMode="decimal" placeholder="0.00" value={v.rmValue}
                  onChange={e => { set({ rmValue: e.target.value }); setServerRmProblem(null); }}
                  aria-invalid={rmWrong} style={{ ...box, paddingLeft: 40, fontVariantNumeric: 'tabular-nums' }} />
              </span>
            )}
          </Field>
        )}
        {!isRule && (
          <Field label="Stock">
            {a11y => (
              <select {...a11y} className="pts-input" value={v.stock} onChange={e => set({ stock: e.target.value as PointsRewardItem['stock'] })} style={box}>
                {(Object.keys(STOCK_LABEL) as PointsRewardItem['stock'][]).map(k => <option key={k} value={k}>{STOCK_LABEL[k]}</option>)}
              </select>
            )}
          </Field>
        )}
      </div>

      <FormSwitch on={v.active} onChange={active => set({ active })} title="Active" trailing={isMobile}
        hint={v.active ? 'Staff can see it.' : isRule ? 'Inactive: staff don’t see it and it can’t be picked when granting points.' : 'Inactive: staff don’t see it in the catalogue.'} />

      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, paddingTop: 16, borderTop: `1px solid ${C.line}` }}>
        <button type="button" onClick={onDone} className="pts-cancel" style={{ ...filledBtn(isMobile), background: '#fff', color: C.body, border: `1px solid ${C.border}` }}>Cancel</button>
        <button type="submit" disabled={!canSave} style={filledBtn(isMobile, !canSave)}>{saveLabel}</button>
      </div>
    </form>
  );
}

function IconPicker({ options, value, onChange }: { options: typeof RULE_ICON_OPTIONS; value: string; onChange: (name: string) => void }) {
  const id = useId();
  return (
    <div role="group" aria-labelledby={id} style={stack}>
      <span id={id} style={fieldLabel}>Icon</span>
      <div style={{ display: 'grid', gap: 8, gridTemplateColumns: 'repeat(auto-fill, minmax(56px, 1fr))' }}>
        {options.map(o => {
          const picked = o.name === value;
          return (
            <button key={o.name} type="button" className="pts-icon" onClick={() => onChange(o.name)} aria-pressed={picked} title={o.name}
              style={{
                display: 'flex', alignItems: 'center', justifyContent: 'center', height: 48, borderRadius: 8, fontSize: 18, cursor: 'pointer',
                background: picked ? C.accentSoft : '#fff', color: picked ? C.accent : C.muted, border: `1px solid ${picked ? C.accent : C.border}`,
              }}>
              <FontAwesomeIcon icon={o.icon} />
            </button>
          );
        })}
      </div>
    </div>
  );
}

/**
 * Under the RM value: amber on a reward that has had no value since before it was asked for (saves anyway); red when
 * what's typed can't be kept (`wrong`); grey while it's still being typed (nothing is wrong yet).
 */
function RmValueLine({ problem, noValueYet, wrong }: { problem: string; noValueYet: boolean; wrong: boolean }) {
  if (noValueYet) {
    return (
      <span style={problemLine(C.amber)}>
        <FontAwesomeIcon icon={faCircleExclamation} style={{ fontSize: 11 }} /> No RM value yet. Other changes still save.
      </span>
    );
  }
  if (!wrong) return <span style={quietLine}>{problem}</span>;
  return <span role="alert" style={problemLine(C.red)}>{problem}</span>;
}

/** A label, its box, and what's said about it. The hint and the problem describe the box (`a11y`) rather than naming it. */
function Field({ label, hint, problem, children }: {
  label: string; hint?: string; problem?: ReactNode; children: (a11y: { id: string; 'aria-describedby'?: string }) => ReactNode;
}) {
  const id = useId();
  const describedBy = [hint && `${id}-hint`, problem && `${id}-problem`].filter(Boolean).join(' ') || undefined;
  return (
    <div style={stack}>
      <label htmlFor={id} style={fieldLabel}>{label}</label>
      {hint && <span id={`${id}-hint`} style={{ fontSize: 12, color: C.muted, lineHeight: 1.4 }}>{hint}</span>}
      {children({ id, 'aria-describedby': describedBy })}
      {problem && <div id={`${id}-problem`} style={{ display: 'flex' }}>{problem}</div>}
    </div>
  );
}

const stack: React.CSSProperties = { display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 };
const fieldLabel: React.CSSProperties = { fontSize: 13, fontWeight: 600, color: C.text };
const problemLine = (color: string): React.CSSProperties => ({ fontSize: 12, fontWeight: 600, lineHeight: 1.4, color });
/** Still to fill in or half typed: nothing is wrong yet. */
const quietLine: React.CSSProperties = { ...problemLine(C.muted), fontWeight: 400 };
const input: React.CSSProperties = {
  width: '100%', minWidth: 0, boxSizing: 'border-box', padding: '8px 12px', borderRadius: 8, border: `1px solid ${C.border}`,
  background: '#fff', color: C.text, fontSize: 13, fontFamily: 'inherit',
};
