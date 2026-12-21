import { useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCircleExclamation } from '@fortawesome/free-solid-svg-icons';
import {
  createReward, createRule, updateReward, updateRule, POINTS_LIMITS, pointsProblem, requestLimitProblem, rmValueProblem, rmValueUnfinished,
  type ManagedEarningRule, type ManagedRewardItem, type PointsRewardItem, type RewardBody, type RuleBody,
} from '../../../api/points.js';
import { ApiError } from '../../../api/client.js';
import { FormSwitch } from '../../../components/common/FormRow.js';
import Segmented from '../../../components/common/Segmented.js';
import { useToast } from '../../../components/common/Toast.js';
import { REWARD_ICON_OPTIONS, RULE_ICON_OPTIONS, STOCK_LABEL } from '../../../constants/pointsMeta.js';
import { useIsMobile } from '../../../hooks/useIsMobile.js';
import { useOnScreen } from '../../../hooks/useOnScreen.js';
import { tooLongText } from '../../../utils/tooLongText.js';
import { listCard } from '../orderedList/orderedListStyles.js';
import CoreValuesField from './CoreValuesField.js';
import { Field, IconPicker, RmBox, pointsInput, problemLine, quietLine } from './PointsFields.js';
import { C, filledBtn, itemsQuery, stillToDeliver, type PointsItem, type PointsItemKind } from './pointsSettings.js';

/** Child safety (BR-PTS-41): points for “nothing happened” teach people to stay quiet. */
const SAFETY_HINT = 'Don’t reward having no incidents, complaints or sick days. It stops people reporting. Reward reporting and training instead.';

/** The fields of an earning rule or a reward, as typed — a rule's description and a reward's detail are the same box. */
function startingValues(kind: PointsItemKind, item: PointsItem | null) {
  const rule = kind === 'rule' ? item as ManagedEarningRule | null : null;
  const reward = kind === 'reward' ? item as ManagedRewardItem | null : null;
  return {
    icon: item?.icon ?? (kind === 'rule' ? RULE_ICON_OPTIONS : REWARD_ICON_OPTIONS)[0].name,
    label: item?.label ?? '',
    detail: rule?.description ?? reward?.sub ?? '',
    coreValues: rule?.coreValues ?? [],
    // Points and RM value stay exactly as typed; the line under the box says what's wrong and keeps Save off. Empty on a
    // new one: a number filled in for them gets saved by accident.
    points: String(rule?.amount ?? reward?.cost ?? ''),
    stock: reward?.stock ?? 'in' as PointsRewardItem['stock'],
    rmValue: reward?.rmValue ?? '',
    active: item?.active ?? true,
    staffCanRequest: rule?.staffCanRequest ?? false,
    // The request limit (ADR 0049): a set number (1 at first) or no limit. With no limit the box still holds 1.
    limitMode: (rule?.requestLimit === null ? 'none' : 'set') as 'set' | 'none',
    limit: String(rule?.requestLimit ?? 1),
  };
}
type Values = ReturnType<typeof startingValues>;

const ruleBody = (v: Values): RuleBody => ({
  icon: v.icon, label: v.label.trim(), description: v.detail.trim() || null, amount: Number(v.points.trim()),
  coreValueIds: v.coreValues.map(c => c.id).sort(), active: v.active, staffCanRequest: v.staffCanRequest,
  requestLimit: v.limitMode === 'none' ? null : Number(v.limit.trim()),
});
/**
 * While requests are off, the limit can't be changed: it shows and saves as it was saved, whatever was typed before
 * switching off, so an off field never holds Save off (BR-PTS-223).
 */
const withSavedLimit = (start: Values, v: Values): Values => (v.staffCanRequest ? v : { ...v, limitMode: start.limitMode, limit: start.limit });
const rewardBody = (v: Values): RewardBody => ({
  icon: v.icon, label: v.label.trim(), sub: v.detail.trim() || null, cost: Number(v.points.trim()), rmValue: v.rmValue.trim(),
  stock: v.stock, active: v.active,
});
/** What an edit sends: only what was changed here, so it never undoes a switch or stock change made in the list meanwhile. */
function changesOnly<T extends object>(before: T, after: T): Partial<T> {
  const same = (key: string) => JSON.stringify(before[key as keyof T]) === JSON.stringify(after[key as keyof T]);
  return Object.fromEntries(Object.entries(after).filter(([key]) => !same(key))) as Partial<T>;
}

/** Saves it. An edit that changed nothing sends nothing. */
async function send(kind: PointsItemKind, item: PointsItem | null, start: Values, typed: Values): Promise<void> {
  const v = withSavedLimit(start, typed);
  if (!item) { await (kind === 'rule' ? createRule(ruleBody(v)) : createReward(rewardBody(v))); return; }
  const changes = kind === 'rule' ? changesOnly(ruleBody(start), ruleBody(v)) : changesOnly(rewardBody(start), rewardBody(v));
  if (Object.keys(changes).length) await (kind === 'rule' ? updateRule(item.id, changes) : updateReward(item.id, changes));
}

/** What the others that are on give or cost, to compare with; nothing when there are fewer than two. */
function othersHint(kind: PointsItemKind, items: PointsItem[], itemId?: string): string | undefined {
  const points = items.filter(i => i.active && i.id !== itemId).map(i => ('cost' in i ? i.cost : i.amount));
  if (points.length < 2) return undefined;
  const range = [...new Set([Math.min(...points), Math.max(...points)])].map(n => n.toLocaleString('en-MY')).join(' to ');
  return kind === 'rule' ? `Other rules give ${range} points.` : `Other rewards cost ${range} points.`;
}

/** Add or edit one earning rule or reward. `item`: the one being edited, already loaded; null adds a new one. */
export default function PointsItemForm({ kind, item, onDone }: { kind: PointsItemKind; item: PointsItem | null; onDone: () => void }) {
  const qc = useQueryClient();
  const { showToast } = useToast();
  const { isMobile } = useIsMobile();
  const isRule = kind === 'rule';
  const { data: items = [] } = useQuery(itemsQuery(kind));
  const [start, setStart] = useState(() => startingValues(kind, item));
  const [v, setV] = useState(start);
  // The item may have opened from an older copy of the list. When a newer one comes, the fields they haven't touched show
  // it (a save sends only what they changed, so an old value left on screen would look saved); what they typed stays.
  const [shownItem, setShownItem] = useState(item);
  if (item !== shownItem) {
    const fresh = startingValues(kind, item);
    setShownItem(item);
    setStart(fresh);
    setV(old => ({ ...fresh, ...changesOnly(start, old) }));
  }
  const set = (patch: Partial<Values>) => setV(old => ({ ...old, ...patch }));
  const [saving, setSaving] = useState(false);
  // Left while it saves (Cancel, Back, the menu): the save finishes, but mustn't move them again.
  const onScreen = useOnScreen();
  // What the server refused, said under its field until the next edit there: the RM value in its own words, and the names
  // of core values removed meanwhile.
  const [serverRmProblem, setServerRmProblem] = useState<string | null>(null);
  const [removedValues, setRemovedValues] = useState<string[]>([]);

  const pointsWrong = isRule
    ? pointsProblem(v.points, POINTS_LIMITS.ruleMin, POINTS_LIMITS.ruleMax)
    : pointsProblem(v.points, POINTS_LIMITS.costMin, POINTS_LIMITS.costMax);
  const noPointsYet = v.points.trim() === '';
  // RM value (BR-PTS-26): a new reward needs one, and a set one can't be cleared. A reward made before it was asked for
  // may still be saved for other changes while it has none — flagged, not blocked.
  const rmProblem = isRule ? null : rmValueProblem(v.rmValue) ?? serverRmProblem;
  const noValueYet = !isRule && !!item && start.rmValue === '' && v.rmValue.trim() === '';
  const rmBlocks = rmProblem !== null && !noValueYet;
  // Red (and announced) only for a real problem — not before anything is typed, nor mid-way through "15.".
  const rmWrong = rmBlocks && !rmValueUnfinished(v.rmValue);
  const nameMissing = v.label.trim() === '';
  const nameTooLong = tooLongText(v.label.trim(), POINTS_LIMITS.itemLabelMax);
  const detailTooLong = tooLongText(v.detail.trim(), isRule ? POINTS_LIMITS.ruleDescriptionMax : POINTS_LIMITS.rewardDescriptionMax);
  // Checked only while it can be changed and a number is wanted (BR-PTS-223).
  const shownLimit = withSavedLimit(start, v);
  const limitWrong = isRule && v.staffCanRequest && v.limitMode === 'set' ? requestLimitProblem(v.limit) : null;
  const noLimitYet = v.limit.trim() === '';
  const canSave = !nameMissing && !nameTooLong && !detailTooLong && !pointsWrong && !rmBlocks && !limitWrong && !saving;

  /** Why the server refused it: said under the field it's about, or in a toast. */
  const explain = (err: unknown) => {
    const body = err instanceof ApiError ? err.body : undefined;
    const badRmValue = (body?.errors as { path?: unknown[]; message: string }[] | undefined)?.find(x => x.path?.[0] === 'rmValue');
    if (badRmValue) { setServerRmProblem(badRmValue.message); return; }
    if (err instanceof ApiError && err.code === 'CORE_VALUES_GONE') {
      const goneIds = body?.coreValueIds as string[];
      setRemovedValues(v.coreValues.filter(c => goneIds.includes(c.id)).map(c => c.name));
      setV(old => ({ ...old, coreValues: old.coreValues.filter(c => !goneIds.includes(c.id)) }));
      void qc.invalidateQueries({ queryKey: ['settings'] });
      return;
    }
    showToast(`Couldn’t save the ${kind}.`, 'error');
  };
  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!canSave) return;
    setSaving(true);
    try {
      await send(kind, item, start, v);
    } catch (err) {
      setSaving(false);
      explain(err);
      return;
    }
    // Waited for, so opening the item again straight away never shows (and saves back) the old values.
    await qc.invalidateQueries({ queryKey: [isRule ? 'points-rules' : 'points-rewards'] });
    showToast(item ? 'Saved' : isRule ? 'Rule added' : 'Reward added');
    if (onScreen.current) onDone();
  };

  const box = pointsInput(isMobile);
  const saveLabel = saving ? 'Saving…' : item ? 'Save' : isRule ? 'Add rule' : 'Add reward';
  const waiting = item && 'waiting' in item ? item.waiting : 0;
  const offHint = isRule
    ? 'Inactive: staff don’t see it and it can’t be picked when granting points.'
    : `Inactive: staff don’t see it in the catalogue.${waiting ? ` ${stillToDeliver(waiting)}` : ''}`;
  return (
    <form onSubmit={save} noValidate style={{ ...listCard, padding: isMobile ? 16 : 24, display: 'flex', flexDirection: 'column', gap: 24 }}>
      <style>{`
        .pts-input:focus { outline: none; border-color: ${C.accent}; box-shadow: 0 0 0 3px ${C.accentSoft}; }
        .pts-grow { field-sizing: content; }
        @media (hover: hover) {
          .pts-icon:not([aria-pressed="true"]):hover { background: ${C.greySoft}; }
          .pts-cancel:hover { background: ${C.tint}; }
        }
      `}</style>

      <Field label={isRule ? 'Activity' : 'Reward name'} hint={isRule ? SAFETY_HINT : undefined}
        problem={nameMissing ? <span style={quietLine}>{isRule ? 'Enter the activity.' : 'Enter the reward’s name.'}</span> : nameTooLong && <Wrong>{nameTooLong}</Wrong>}>
        {a11y => <input {...a11y} aria-invalid={!!nameTooLong} className="pts-input" autoFocus={!item} value={v.label} onChange={e => set({ label: e.target.value })} placeholder={isRule ? 'Complete a mission' : 'Coffee voucher'} style={box} />}
      </Field>

      <Field label="Description" hint={isRule ? 'Staff see this under the name, e.g. when the points are given.' : 'Staff see this under the name, e.g. “Any drink at the café”.'}
        problem={detailTooLong && <Wrong>{detailTooLong}</Wrong>}>
        {a11y => (
          <textarea {...a11y} aria-invalid={!!detailTooLong} className="pts-input pts-grow" rows={2} value={v.detail} onChange={e => set({ detail: e.target.value })}
            placeholder={isRule ? 'Given when a mission is approved' : 'Any drink at the café'}
            style={{ ...box, resize: 'vertical', lineHeight: 1.5, minHeight: 'calc(3em + 18px)' }} />
        )}
      </Field>

      {/* Half the form wide each, one column on a phone. Reward: cost and RM value, then stock. Rule: the points alone. */}
      <div style={{ display: 'grid', gap: '24px 16px', gridTemplateColumns: isMobile ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)' }}>
        <Field label={isRule ? 'Points granted' : 'Cost (points)'} hint={othersHint(kind, items, item?.id) ?? (isRule ? undefined : 'What staff spend.')}
          problem={pointsWrong && (noPointsYet ? <span style={quietLine}>{pointsWrong}</span> : <Wrong>{pointsWrong}</Wrong>)}>
          {a11y => (
            <input {...a11y} className="pts-input" type="text" inputMode="numeric" value={v.points} onChange={e => set({ points: e.target.value })}
              aria-invalid={!!pointsWrong && !noPointsYet} style={{ ...box, fontVariantNumeric: 'tabular-nums' }} />
          )}
        </Field>
        {!isRule && (
          <Field label="RM value" hint="Staff never see this." problem={rmProblem && <RmValueLine problem={rmProblem} noValueYet={noValueYet} wrong={rmWrong} />}>
            {a11y => (
              <RmBox {...a11y} mobile={isMobile} value={v.rmValue} aria-invalid={rmWrong}
                onChange={e => { set({ rmValue: e.target.value }); setServerRmProblem(null); }} />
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

      {isRule && (
        <CoreValuesField picked={v.coreValues} onChange={coreValues => { set({ coreValues }); setRemovedValues([]); }} removed={removedValues} />
      )}

      <IconPicker options={isRule ? RULE_ICON_OPTIONS : REWARD_ICON_OPTIONS} value={v.icon} onChange={icon => set({ icon })} />

      {isRule ? (
        // A colleague may ask for it (ADR 0045): right after Active, as it only matters while the rule is on.
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <FormSwitch on={v.active} onChange={active => set({ active })} title="Active" trailing={isMobile} hint={v.active ? 'Staff can see it.' : offHint} />
          <FormSwitch on={v.staffCanRequest} onChange={staffCanRequest => set({ staffCanRequest })} title="Staff can request it for a colleague" trailing={isMobile}
            hint={!v.active ? 'Can’t be requested while the rule is inactive.'
              : v.staffCanRequest ? 'Someone who can grant that person points approves each one.'
              : 'Only those who grant points can give it.'} />
          <RequestLimitField mobile={isMobile} canChange={v.staffCanRequest} mode={shownLimit.limitMode} limit={shownLimit.limit}
            problem={limitWrong && (noLimitYet ? <span style={quietLine}>{limitWrong}</span> : <Wrong>{limitWrong}</Wrong>)}
            onMode={limitMode => set({ limitMode })} onLimit={limit => set({ limit })} />
        </div>
      ) : (
        <FormSwitch on={v.active} onChange={active => set({ active })} title="Active" trailing={isMobile} hint={v.active ? 'Staff can see it.' : offHint} />
      )}

      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, paddingTop: 16, borderTop: `1px solid ${C.line}` }}>
        <button type="button" onClick={onDone} className="pts-cancel" style={{ ...filledBtn(isMobile), background: '#fff', color: C.body, border: `1px solid ${C.border}` }}>Cancel</button>
        <button type="submit" disabled={!canSave} style={filledBtn(isMobile, !canSave)}>{saveLabel}</button>
      </div>
    </form>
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
  return <Wrong>{problem}</Wrong>;
}

/**
 * How often one person may ask for the same colleague under the rule, a month (BR-PTS-223, UI-CONVENTIONS §5): "A set
 * number · No limit", then the box. Off, with the reason, while requests are off; with No limit the box is off but keeps
 * what was typed.
 */
function RequestLimitField({ mobile, canChange, mode, limit, problem, onMode, onLimit }: {
  mobile: boolean; canChange: boolean; mode: 'set' | 'none'; limit: string; problem: React.ReactNode;
  onMode: (mode: 'set' | 'none') => void; onLimit: (limit: string) => void;
}) {
  const boxOff = !canChange || mode === 'none';
  const hint = !canChange ? 'Turn on requests to set a limit.'
    : mode === 'none' ? 'No limit is set.'
    : 'The most times one person may ask for the same colleague under this rule, each month.';
  return (
    <Field label="Request limit" hint={hint} problem={canChange && mode === 'set' ? problem : null}>
      {a11y => (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ maxWidth: mobile ? undefined : 280 }}>
            <Segmented<'set' | 'none'> label="Request limit" height={mobile ? 44 : 36} isOn={k => k === mode} onPick={onMode}
              options={[{ key: 'set', text: 'A set number', disabled: !canChange }, { key: 'none', text: 'No limit', disabled: !canChange }]} />
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <input {...a11y} className="pts-input" type="text" inputMode="numeric" value={limit} disabled={boxOff}
              onChange={e => onLimit(e.target.value)} aria-invalid={!boxOff && !!problem}
              style={{ ...pointsInput(mobile), width: mobile ? 120 : 96, fontVariantNumeric: 'tabular-nums',
                ...(boxOff ? { background: '#f8fafc', color: '#64748b', cursor: 'default' } : {}) }} />
            <span style={{ fontSize: 13, color: '#475569' }}>times a month</span>
          </div>
        </div>
      )}
    </Field>
  );
}

/** What can't be kept as typed, in red and announced. */
function Wrong({ children }: { children: string }) {
  return <span role="alert" style={problemLine(C.red)}>{children}</span>;
}
