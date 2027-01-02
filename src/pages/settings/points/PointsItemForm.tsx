import { useId, useState, type FormEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faChevronDown, faCircleExclamation } from '@fortawesome/free-solid-svg-icons';
import {
  createReward, createRule, updateReward, updateRule, POINTS_LIMITS, pointsProblem, requestLimitProblem, rmValueProblem, rmValueUnfinished, switchesOf,
  type ManagedEarningRule, type ManagedRewardItem, type PointsRewardItem, type RewardBody, type RuleBody,
} from '../../../api/points.js';
import { fetchFreedByUseApprovalOff, rewardSwitchProblem } from '../../../api/rewardReceipts.js';
import { ApiError } from '../../../api/client.js';
import ConfirmDialog from '../../../components/common/ConfirmDialog.js';
import { FormSwitch } from '../../../components/common/FormRow.js';
import { useToast } from '../../../components/common/Toast.js';
import { REWARD_ICON_OPTIONS, RULE_ICON_OPTIONS, STOCK_LABEL } from '../../../constants/pointsMeta.js';
import { useIsMobile } from '../../../hooks/useIsMobile.js';
import { useOnScreen } from '../../../hooks/useOnScreen.js';
import { tooLongText } from '../../../utils/tooLongText.js';
import { listCard } from '../orderedList/orderedListStyles.js';
import CoreValuesField from './CoreValuesField.js';
import { Field, ItemIconButton, RmBox, pointsInput, problemLine, quietLine } from './PointsFields.js';
import EvidenceField from './EvidenceField.js';
import RequestLimitField, { type LimitMode } from './RequestLimitField.js';
import UseWithinField, { useWithinProblem, type UseWithinMode } from './UseWithinField.js';
import { C, filledBtn, stillToDeliver, type PointsItem, type PointsItemKind } from './pointsSettings.js';

/** The fields of an earning rule or a reward, as typed — a rule's description and a reward's detail are the same box. */
function startingValues(kind: PointsItemKind, item: PointsItem | null) {
  const rule = kind === 'rule' ? item as ManagedEarningRule | null : null;
  const reward = kind === 'reward' ? item as ManagedRewardItem | null : null;
  return {
    icon: item?.icon ?? (kind === 'rule' ? RULE_ICON_OPTIONS : REWARD_ICON_OPTIONS)[0].name,
    label: item?.label ?? '',
    labelZh: rule?.labelZh ?? '',
    detail: rule?.description ?? reward?.sub ?? '',
    coreValues: rule?.coreValues ?? [],
    // Points and RM value stay exactly as typed; the line under the box says what's wrong and keeps Save off. Empty on a
    // new one: a number filled in for them gets saved by accident.
    points: String(rule?.amount ?? reward?.cost ?? ''),
    stock: reward?.stock ?? 'in' as PointsRewardItem['stock'],
    rmValue: reward?.rmValue ?? '',
    // A received reward's days to use it in: no limit (the default), or a number — kept as typed.
    useWithinMode: (reward?.useWithinDays ? 'set' : 'none') as UseWithinMode,
    useWithinDays: String(reward?.useWithinDays ?? 90),
    // How it's used (ADR 0073): HR's OK on for a new reward and every existing one; the other two off.
    ...switchesOf(reward ?? {}),
    active: item?.active ?? true,
    staffCanRequest: rule?.staffCanRequest ?? false,
    // Each kind's limit (ADR 0049, 0055): a set number (1 at first) or no limit. With no limit the box still holds 1.
    limitMode: (rule?.requestLimit === null ? 'none' : 'set') as LimitMode,
    limit: String(rule?.requestLimit ?? 1),
    staffCanRequestSelf: rule?.staffCanRequestSelf ?? false,
    selfLimitMode: (rule?.selfRequestLimit === null ? 'none' : 'set') as LimitMode,
    selfLimit: String(rule?.selfRequestLimit ?? 1),
    // How often one person may be given it a month (BR-PTS-286): every rule starts on no limit; a set number starts at 1.
    receiveLimitMode: (typeof rule?.receiveLimit === 'number' ? 'set' : 'none') as LimitMode,
    receiveLimit: String(rule?.receiveLimit ?? 1),
    // A nomination needs a file (ADR 0081): Optional for a new rule and every existing one (BR-PTS-362, 363).
    evidenceRequired: rule?.evidenceRequired ?? false,
  };
}
type Values = ReturnType<typeof startingValues>;

const ruleBody = (v: Values): RuleBody => ({
  icon: v.icon, label: v.label.trim(), labelZh: v.labelZh.trim() || null, description: v.detail.trim() || null, amount: Number(v.points.trim()),
  coreValueIds: v.coreValues.map(c => c.id).sort(), active: v.active,
  receiveLimit: v.receiveLimitMode === 'none' ? null : Number(v.receiveLimit.trim()),
  staffCanRequest: v.staffCanRequest,
  requestLimit: v.limitMode === 'none' ? null : Number(v.limit.trim()),
  staffCanRequestSelf: v.staffCanRequestSelf,
  selfRequestLimit: v.selfLimitMode === 'none' ? null : Number(v.selfLimit.trim()),
  evidenceRequired: v.evidenceRequired,
});
/** A new rule with no Chinese name leaves the field out. */
const newRuleBody = (v: Values): RuleBody => {
  const { labelZh, ...body } = ruleBody(v);
  return labelZh ? { ...body, labelZh } : body;
};
/**
 * While a kind of nomination is off, its limit isn't shown and saves as it was saved, whatever was typed before switching
 * off, so a hidden limit never holds Save off (BR-PTS-223, 244). Switched on again, what was typed comes back.
 */
const withSavedLimit = (start: Values, v: Values): Values => ({
  ...v,
  ...(v.staffCanRequest ? {} : { limitMode: start.limitMode, limit: start.limit }),
  ...(v.staffCanRequestSelf ? {} : { selfLimitMode: start.selfLimitMode, selfLimit: start.selfLimit }),
});
/** While HR's OK is off, Ready at once and a receipt keep their place on screen but save as off (UI-CONVENTIONS §5). */
const rewardBody = (v: Values): RewardBody => ({
  icon: v.icon, label: v.label.trim(), sub: v.detail.trim() || null, cost: Number(v.points.trim()), rmValue: v.rmValue.trim(),
  stock: v.stock, active: v.active, useWithinDays: v.useWithinMode === 'none' ? null : Number(v.useWithinDays.trim()),
  needsUseApproval: v.needsUseApproval, readyAtOnce: v.needsUseApproval && v.readyAtOnce, needsReceipt: v.needsUseApproval && v.needsReceipt,
});
/** What an edit sends: only what was changed here, so it never undoes a switch or stock change made in the list meanwhile. */
function changesOnly<T extends object>(before: T, after: T): Partial<T> {
  const same = (key: string) => JSON.stringify(before[key as keyof T]) === JSON.stringify(after[key as keyof T]);
  return Object.fromEntries(Object.entries(after).filter(([key]) => !same(key))) as Partial<T>;
}

/**
 * Saves it. An edit that changed nothing sends nothing. `expectedFreed`: turning a reward's HR's OK off, the count of
 * redemptions it frees that the person confirmed (ADR 0073 §2).
 */
async function send(kind: PointsItemKind, item: PointsItem | null, start: Values, typed: Values, expectedFreed?: number): Promise<void> {
  const v = withSavedLimit(start, typed);
  if (!item) { await (kind === 'rule' ? createRule(newRuleBody(v)) : createReward(rewardBody(v))); return; }
  if (kind === 'rule') {
    const changes = changesOnly(ruleBody(start), ruleBody(v));
    if (Object.keys(changes).length) await updateRule(item.id, changes);
    return;
  }
  const changes = changesOnly(rewardBody(start), rewardBody(v));
  if (Object.keys(changes).length) await updateReward(item.id, { ...changes, ...(changes.needsUseApproval === false ? { expectedFreed } : {}) });
}
/** An edit turning the reward's HR's OK off: its open redemptions may be freed, so it's counted and asked first. */
const turnsUseApprovalOff = (kind: PointsItemKind, item: PointsItem | null, start: Values, v: Values) =>
  kind === 'reward' && !!item && start.needsUseApproval && !v.needsUseApproval;

/** Add or edit one earning rule or reward. `item`: the one being edited, already loaded; null adds a new one. */
export default function PointsItemForm({ kind, item, onDone }: { kind: PointsItemKind; item: PointsItem | null; onDone: () => void }) {
  const qc = useQueryClient();
  const { showToast } = useToast();
  const { isMobile, width } = useIsMobile();
  const wide = width >= TWO_COLUMNS_FROM;
  const isRule = kind === 'rule';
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
  const zhTooLong = isRule ? tooLongText(v.labelZh.trim(), POINTS_LIMITS.labelZhMax) : null;
  const detailTooLong = tooLongText(v.detail.trim(), isRule ? POINTS_LIMITS.ruleDescriptionMax : POINTS_LIMITS.rewardDescriptionMax);
  // Checked only while it can be changed and a number is wanted (BR-PTS-223).
  const limitWrong = isRule && v.staffCanRequest && v.limitMode === 'set' ? requestLimitProblem(v.limit) : null;
  const selfLimitWrong = isRule && v.staffCanRequestSelf && v.selfLimitMode === 'set' ? requestLimitProblem(v.selfLimit) : null;
  const receiveLimitWrong = isRule && v.receiveLimitMode === 'set' ? requestLimitProblem(v.receiveLimit) : null;
  const useWithinWrong = !isRule && v.useWithinMode === 'set' ? useWithinProblem(v.useWithinDays) : null;
  // A receipt needs an RM value above 0 (BR-PTS-312): the switch is off until there is one; on, and the value then cleared,
  // the RM value says so in red.
  const switchWrong = isRule ? null : rewardSwitchProblem(
    { needsUseApproval: v.needsUseApproval, readyAtOnce: v.needsUseApproval && v.readyAtOnce, needsReceipt: v.needsUseApproval && v.needsReceipt }, v.rmValue);
  const noRmForReceipt = !isRule && rewardSwitchProblem({ needsUseApproval: true, readyAtOnce: false, needsReceipt: true }, v.rmValue) !== null;
  const canSave = !nameMissing && !nameTooLong && !zhTooLong && !detailTooLong && !pointsWrong && !rmBlocks && !limitWrong && !selfLimitWrong
    && !receiveLimitWrong && !useWithinWrong && !switchWrong && !saving;
  /** Turning HR's OK off frees this many redeemed ones: asked before saving (ADR 0073 §2). */
  const [freeing, setFreeing] = useState<number | null>(null);
  const nominationsId = useId();
  const receiveLimitId = useId();
  const usingItId = useId();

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
  /** Saves, with the freed count the person confirmed; asked again when it has changed meanwhile. */
  const sendSave = async (expectedFreed?: number) => {
    setSaving(true);
    try {
      await send(kind, item, start, v, expectedFreed);
    } catch (err) {
      setSaving(false);
      if (err instanceof ApiError && err.code === 'FREED_COUNT_CHANGED' && typeof err.body?.count === 'number') {
        const count = err.body.count as number;
        if (count > 0) setFreeing(count); else void sendSave(0);
        return;
      }
      explain(err);
      return;
    }
    // Waited for, so opening the item again straight away never shows (and saves back) the old values.
    await qc.invalidateQueries({ queryKey: [isRule ? 'points-rules' : 'points-rewards'] });
    showToast(item ? 'Saved' : isRule ? 'Rule added' : 'Reward added');
    if (onScreen.current) onDone();
  };
  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!canSave) return;
    if (!turnsUseApprovalOff(kind, item, start, v)) { await sendSave(); return; }
    // Asked at Save, not at the flip: how many it frees, counted now and never cached.
    setSaving(true);
    let count: number;
    try {
      count = (await fetchFreedByUseApprovalOff(item!.id)).count;
    } catch (err) {
      setSaving(false);
      explain(err);
      return;
    }
    setSaving(false);
    if (count > 0) setFreeing(count); else await sendSave(0);
  };

  const box = pointsInput(isMobile);
  const saveLabel = saving ? 'Saving…' : item ? 'Save' : isRule ? 'Add rule' : 'Add reward';
  const waiting = item && 'waiting' in item ? item.waiting : 0;
  // A fact about this reward, not advice: while it's off, what's still owed (BR-PTS-211).
  const activeHint = !isRule && !v.active && waiting ? stillToDeliver(waiting) : undefined;
  const limitLine = (wrong: string | null, typed: string) =>
    wrong && (typed.trim() === '' ? <span style={quietLine}>{wrong}</span> : <Wrong>{wrong}</Wrong>);
  const whatGroup = (
    <div style={group}>
      <Field label={isRule ? 'Activity' : 'Reward name'}
        problem={nameMissing ? <span style={quietLine}>{isRule ? 'Enter the activity.' : 'Enter the reward’s name.'}</span> : nameTooLong && <Wrong>{nameTooLong}</Wrong>}>
        {a11y => (
          <div style={{ display: 'flex', alignItems: 'stretch' }}>
            <ItemIconButton options={isRule ? RULE_ICON_OPTIONS : REWARD_ICON_OPTIONS} fallback={isRule ? 'excellence' : 'gift'}
              value={v.icon} onChange={icon => set({ icon })}
              mobile={isMobile} sheetTitle={isRule ? 'Icon for this rule' : 'Icon for this reward'} />
            <input {...a11y} aria-invalid={!!nameTooLong} className="pts-input" autoFocus={!item} value={v.label} onChange={e => set({ label: e.target.value })}
              placeholder={isRule ? 'Complete a mission' : 'Coffee voucher'} style={{ ...box, borderRadius: '0 8px 8px 0' }} />
          </div>
        )}
      </Field>
      {isRule && (
        <Field label="Activity in Chinese" problem={zhTooLong && <Wrong>{zhTooLong}</Wrong>}>
          {a11y => (
            <input {...a11y} aria-invalid={!!zhTooLong} className="pts-input" lang="zh" value={v.labelZh}
              onChange={e => set({ labelZh: e.target.value })} style={box} />
          )}
        </Field>
      )}
      <Field label="Description" problem={detailTooLong && <Wrong>{detailTooLong}</Wrong>}>
        {a11y => (
          // Grows to about 6 rows, then scrolls inside, so the form still fits the screen.
          <textarea {...a11y} aria-invalid={!!detailTooLong} className="pts-input pts-grow" rows={2} value={v.detail} onChange={e => set({ detail: e.target.value })}
            placeholder={isRule ? 'Given when a mission is approved' : 'Any drink at the café'}
            style={{ ...box, resize: 'vertical', lineHeight: 1.5, minHeight: 'calc(3em + 18px)', maxHeight: 'calc(9em + 18px)', overflowY: 'auto' }} />
        )}
      </Field>
    </div>
  );
  const stockField = !isRule && (
    <Field label="Stock">
      {a11y => (
        // The app's chevron, not the browser's arrow pressed against the edge.
        <span style={{ position: 'relative', display: 'block', width: isMobile ? undefined : STOCK_WIDTH }}>
          <select {...a11y} className="pts-input" value={v.stock} onChange={e => set({ stock: e.target.value as PointsRewardItem['stock'] })}
            style={{ ...box, appearance: 'none', paddingRight: 32, cursor: 'pointer' }}>
            {(Object.keys(STOCK_LABEL) as PointsRewardItem['stock'][]).map(k => <option key={k} value={k}>{STOCK_LABEL[k]}</option>)}
          </select>
          <FontAwesomeIcon icon={faChevronDown} aria-hidden
            style={{ position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)', fontSize: 11, color: C.muted, pointerEvents: 'none' }} />
        </span>
      )}
    </Field>
  );
  // Rule: points | core values. Reward: cost | RM value.
  const worthGroup = (
    <div style={{ display: 'grid', gap: FIELD_GAP, alignItems: 'start', gridTemplateColumns: wide ? `${NUMBER_COLUMN}px minmax(0, 1fr)` : isMobile ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)' }}>
      <Field label={isRule ? 'Happiness points granted' : 'Cost (happiness points)'}
        problem={pointsWrong && (noPointsYet ? <span style={quietLine}>{pointsWrong}</span> : <Wrong>{pointsWrong}</Wrong>)}>
        {a11y => (
          <input {...a11y} className="pts-input" type="text" inputMode="numeric" value={v.points} onChange={e => set({ points: e.target.value })}
            aria-invalid={!!pointsWrong && !noPointsYet} style={{ ...box, fontVariantNumeric: 'tabular-nums' }} />
        )}
      </Field>
      {isRule ? (
        <CoreValuesField picked={v.coreValues} onChange={coreValues => { set({ coreValues }); setRemovedValues([]); }} removed={removedValues} />
      ) : (
        <Field label="RM value" problem={rmProblem ? <RmValueLine problem={rmProblem} noValueYet={noValueYet} wrong={rmWrong} />
          : switchWrong && v.needsReceipt && <Wrong>{switchWrong}</Wrong>}>
          {a11y => (
            <RmBox {...a11y} mobile={isMobile} value={v.rmValue} aria-invalid={rmWrong || (!!switchWrong && v.needsReceipt)}
              onChange={e => { set({ rmValue: e.target.value }); setServerRmProblem(null); }} />
          )}
        </Field>
      )}
    </div>
  );
  const activeSwitch = <FormSwitch on={v.active} onChange={active => set({ active })} title="Active" trailing={isMobile} hint={activeHint} />;
  // Who may nominate under it (ADR 0045, 0055). Each limit shows only while its switch is on; what was typed is kept.
  const nominations = isRule && (
    <div role="group" aria-labelledby={nominationsId} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div>
        <span id={nominationsId} style={{ display: 'block', fontSize: 13, fontWeight: 600, color: C.text }}>Nominations</span>
        {!v.active && <span style={{ display: 'block', marginTop: 4, fontSize: 12, color: C.muted }}>No one can nominate for this rule while it’s inactive.</span>}
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: FIELD_GAP }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <FormSwitch on={v.staffCanRequest} onChange={staffCanRequest => set({ staffCanRequest })} title="Staff can nominate a colleague"
            trailing={isMobile} controls={v.staffCanRequest ? `${nominationsId}-colleague` : undefined} />
          {v.staffCanRequest && (
            <RequestLimitField id={`${nominationsId}-colleague`} mobile={isMobile} forWhom="colleague" mode={v.limitMode} limit={v.limit}
              problem={limitLine(limitWrong, v.limit)} onMode={limitMode => set({ limitMode })} onLimit={limit => set({ limit })} />
          )}
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <FormSwitch on={v.staffCanRequestSelf} onChange={staffCanRequestSelf => set({ staffCanRequestSelf })} title="Staff can nominate themselves"
            trailing={isMobile} controls={v.staffCanRequestSelf ? `${nominationsId}-self` : undefined} />
          {v.staffCanRequestSelf && (
            <RequestLimitField id={`${nominationsId}-self`} mobile={isMobile} forWhom="self" mode={v.selfLimitMode} limit={v.selfLimit}
              problem={limitLine(selfLimitWrong, v.selfLimit)} onMode={selfLimitMode => set({ selfLimitMode })} onLimit={selfLimit => set({ selfLimit })} />
          )}
        </div>
        {(v.staffCanRequest || v.staffCanRequestSelf) && (
          <EvidenceField mobile={isMobile} required={v.evidenceRequired} onChange={evidenceRequired => set({ evidenceRequired })} />
        )}
      </div>
    </div>
  );
  // How often one person may be given it a month, however it comes (BR-PTS-286): its own group, above the nominations —
  // it works with both switches off and while the rule is inactive.
  const receiveLimitField = isRule && (
    <RequestLimitField id={receiveLimitId} mobile={isMobile} forWhom="person" mode={v.receiveLimitMode} limit={v.receiveLimit}
      problem={limitLine(receiveLimitWrong, v.receiveLimit)} onMode={receiveLimitMode => set({ receiveLimitMode })}
      onLimit={receiveLimit => set({ receiveLimit })} />
  );
  // How it's used (ADR 0073; UI-CONVENTIONS §5): HR's OK, then — under it — ready at once, a receipt and Use within.
  // While HR's OK is off the other two show off (what Save sends), with the reason; what was picked comes back if HR's
  // OK is turned on again in the same edit.
  const onlyWithOk = v.needsUseApproval ? undefined : 'Only when it needs HR’s OK to use.';
  const usingIt = !isRule && (
    <div role="group" aria-labelledby={usingItId} style={{ display: 'flex', flexDirection: 'column', gap: FIELD_GAP }}>
      <span id={usingItId} style={{ display: 'block', fontSize: 13, fontWeight: 600, color: '#334155' }}>Using it</span>
      <FormSwitch on={v.needsUseApproval} onChange={needsUseApproval => set({ needsUseApproval })} title="Needs HR’s OK to use" trailing={isMobile} />
      <div style={{ display: 'flex', flexDirection: 'column', gap: FIELD_GAP, paddingLeft: isMobile ? 0 : UNDER_SWITCH }}>
        <FormSwitch on={v.needsUseApproval && v.readyAtOnce} onChange={readyAtOnce => set({ readyAtOnce })} title="Ready to use at once" trailing={isMobile}
          disabled={!v.needsUseApproval} hint={onlyWithOk} />
        <FormSwitch on={v.needsUseApproval && v.needsReceipt} onChange={needsReceipt => set({ needsReceipt })} title="Needs a receipt" trailing={isMobile}
          disabled={!v.needsUseApproval || (noRmForReceipt && !v.needsReceipt)}
          hint={onlyWithOk ?? (noRmForReceipt && !v.needsReceipt ? 'Set an RM value first.' : undefined)} />
        <UseWithinField mobile={isMobile} mode={v.useWithinMode} days={v.useWithinDays} problem={limitLine(useWithinWrong, v.useWithinDays)}
          note={v.needsUseApproval ? undefined : 'Doesn’t apply while it needs no OK to use.'}
          onMode={useWithinMode => set({ useWithinMode })} onDays={useWithinDays => set({ useWithinDays })} />
      </div>
    </div>
  );
  // Who: a reward's stock first (240 wide; full width on a phone) and how it's used, then Active, then a rule's limit per
  // person and its nominations.
  const whoGroup = (
    <div style={{ display: 'flex', flexDirection: 'column', gap: WHO_GAP }}>
      {stockField}
      {usingIt}
      {activeSwitch}
      {receiveLimitField}
      {nominations}
    </div>
  );

  return (
    // Three groups by whitespace only (What · Worth · Who): 16 between fields in a group, 32 between groups. From 1200 px
    // wide, two columns so the whole form fits a 13-inch laptop: What and Worth on the left, Who on the right (§3).
    <form onSubmit={save} noValidate style={{ ...listCard, padding: isMobile ? 16 : 24, display: 'flex', flexDirection: 'column', gap: GROUP_GAP }}>
      <style>{`
        .pts-input:focus { outline: none; border-color: ${C.accent}; box-shadow: 0 0 0 3px ${C.accentSoft}; }
        .pts-grow { field-sizing: content; }
        .pts-icon-btn:focus-visible { outline: 2px solid ${C.accent}; outline-offset: 2px; }
        @media (hover: hover) {
          .pts-icon-btn:hover { border-color: #cbd5e1 !important; }
          .pts-cancel:hover { background: ${C.tint}; }
        }
      `}</style>

      {wide ? (
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', columnGap: COLUMN_GAP, alignItems: 'start' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: GROUP_GAP }}>{whatGroup}{worthGroup}</div>
          {whoGroup}
        </div>
      ) : (
        <>{whatGroup}{worthGroup}{whoGroup}</>
      )}

      {/* The foot as before: 24 above its hairline, 16 under it. */}
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: FOOT_GAP - GROUP_GAP, paddingTop: 16, borderTop: `1px solid ${C.line}` }}>
        <button type="button" onClick={onDone} className="pts-cancel" style={{ ...filledBtn(isMobile), ...(isMobile ? half : {}), background: '#fff', color: C.body, border: `1px solid ${C.border}` }}>Cancel</button>
        <button type="submit" disabled={!canSave} style={{ ...filledBtn(isMobile, !canSave), ...(isMobile ? half : {}) }}>{saveLabel}</button>
      </div>
      {freeing !== null && (
        <ConfirmDialog title={`Stop needing your OK for “${v.label.trim()}”?`}
          message={`${freeing.toLocaleString('en-MY')} redeemed “${v.label.trim()}” will no longer need your OK to use.`}
          confirmLabel="Save" loading={saving} loadingLabel="Saving…"
          onConfirm={() => { const n = freeing; setFreeing(null); void sendSave(n); }} onCancel={() => setFreeing(null)} />
      )}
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

/** What can't be kept as typed, in red and announced. */
function Wrong({ children }: { children: string }) {
  return <span role="alert" style={problemLine(C.red)}>{children}</span>;
}

/** Between fields in a group, and between groups (UI-CONVENTIONS §5 "The earning rule and reward form, redesigned"). */
const FIELD_GAP = 16;
const GROUP_GAP = 32;
/** Above the foot's hairline, as before the redesign. */
const FOOT_GAP = 24;
/** From this wide the form is two columns, gap 48; a number box beside its pair is 160 wide; the stock select 240. */
const TWO_COLUMNS_FROM = 1200;
const COLUMN_GAP = 48;
const NUMBER_COLUMN = 160;
const STOCK_WIDTH = 240;
/** Under a switch's title, as the nomination limits: the switch and its gap. */
const UNDER_SWITCH = 48;
/** Inside Who: 24 between the stock, Active and the nominations. */
const WHO_GAP = 24;
const group: React.CSSProperties = { display: 'flex', flexDirection: 'column', gap: FIELD_GAP };
/** Phone: Cancel and Save as equal halves. */
const half: React.CSSProperties = { flex: 1 };
