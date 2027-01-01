import { useId, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { fetchAllRewards, rmValueProblem, rmValueUnfinished, setMissingRmValues, type ManagedRewardItem } from '../../../api/points.js';
import LoadingSpinner from '../../../components/common/LoadingSpinner.js';
import { useToast } from '../../../components/common/Toast.js';
import { useDelayedFlag } from '../../../hooks/useDelayedFlag.js';
import { useIsMobile } from '../../../hooks/useIsMobile.js';
import { useOnScreen } from '../../../hooks/useOnScreen.js';
import { formatMoney } from '../../../utils/money.js';
import { byLowestCost, onFirst } from '../../../utils/pointsOrder.js';
import SettingsNote from '../SettingsNote.js';
import { listCard, listLinkBtn } from '../orderedList/orderedListStyles.js';
import { RmBox, problemLine, quietLine } from './PointsFields.js';
import PointsFormFrame, { Body, Title, useBackToList } from './PointsFormFrame.js';
import { C, LIST_PATH, filledBtn, itemsQuery } from './pointsSettings.js';

/** A list of rows, not a two-column form: it keeps the narrower width (UI-CONVENTIONS §5 "Set RM values"). */
const RM_VALUES_WIDTH = 680;

/** Settings → Rewards → Set RM values: only the rewards with none, on or off, filled in together (BR-PTS-213, 214). */
export default function RmValuesPage() {
  const goBack = useBackToList('reward');
  return <PointsFormFrame kind="reward" goBack={goBack}><Title>Set RM values</Title><Body width={RM_VALUES_WIDTH}><MissingValues goBack={goBack} /></Body></PointsFormFrame>;
}

function MissingValues({ goBack }: { goBack: () => void }) {
  const { isMobile } = useIsMobile();
  const query = useQuery({ ...itemsQuery('reward'), queryFn: fetchAllRewards });
  // An older copy of the list may hold rewards that have a value by now.
  const waiting = query.isFetching && !query.isError;
  const showSpinner = useDelayedFlag(waiting);
  const [rewards, setRewards] = useState<ManagedRewardItem[] | null>(null);
  // Taken once, when the list is in: a refresh later never takes away a row that's being typed in.
  if (!rewards && query.data && !query.isFetching && !query.isError) {
    setRewards(query.data.filter(r => !r.rmValue).sort(onFirst<ManagedRewardItem>(byLowestCost)));
  }
  if (rewards) return <ValuesForm rewards={rewards} onSaved={left => setRewards(left)} goBack={goBack} />;
  if (waiting) {
    return <div aria-busy style={{ ...listCard, height: 200, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{showSpinner && <LoadingSpinner inline />}</div>;
  }
  return (
    <div style={line}>
      <span role="alert">Couldn’t load the rewards.</span>
      <button type="button" onClick={() => void query.refetch()} disabled={query.isFetching} style={listLinkBtn(isMobile)}>Retry</button>
    </div>
  );
}

function ValuesForm({ rewards, onSaved, goBack }: { rewards: ManagedRewardItem[]; onSaved: (left: ManagedRewardItem[]) => void; goBack: () => void }) {
  const qc = useQueryClient();
  const { showToast } = useToast();
  const { isMobile } = useIsMobile();
  const [typed, setTyped] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  // Left while it saves (Cancel, Back, the menu): the save finishes, but mustn't move them again.
  const onScreen = useOnScreen();
  /** The ones the last save left alone, because someone else had set or deleted them. */
  const [notSaved, setNotSaved] = useState<string[]>([]);

  const filled = rewards.filter(r => (typed[r.id] ?? '').trim() !== '');
  const blocked = filled.some(r => rmValueProblem(typed[r.id]) !== null);
  const wrong = filled.some(r => isWrong(typed[r.id]));
  const canSave = filled.length > 0 && !blocked && !saving;

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!canSave) return;
    setSaving(true);
    try {
      const { set, kept, gone } = await setMissingRmValues(filled.map(r => ({ id: r.id, rmValue: typed[r.id].trim() })));
      await qc.invalidateQueries({ queryKey: ['points-rewards'] });
      if (set.length) showToast('Values saved');
      if (!onScreen.current) return;
      if (kept.length + gone.length === 0) { goBack(); return; }
      setNotSaved([
        ...kept.map(r => (r.rmValue === null
          ? `${r.label} has no money value now, so yours wasn’t saved.`
          : `${r.label} already has ${formatMoney(Number(r.rmValue))}, so yours wasn’t saved.`)),
        ...gone.map(id => `${rewards.find(r => r.id === id)?.label} was deleted.`),
      ]);
      const done = new Set([...set, ...kept.map(r => r.id), ...gone]);
      onSaved(rewards.filter(r => !done.has(r.id)));
    } catch {
      showToast('Couldn’t save the values.', 'error');
    }
    setSaving(false);
  };

  return (
    <form onSubmit={save} noValidate>
      {rewards.length > 0 && (
        <p style={{ margin: '0 0 16px', fontSize: 13, lineHeight: 1.5, color: C.body }}>
          Used from now on. Past redemptions keep what was recorded. Staff never see these values.
        </p>
      )}
      {/* Always there, so a screen reader hears what's put in it. */}
      <div role="status">{notSaved.length > 0 && <SettingsNote>{notSaved.map(text => <div key={text}>{text}</div>)}</SettingsNote>}</div>
      {rewards.length === 0 ? (
        <div style={line}>
          Every reward has an RM value.
          <Link to={LIST_PATH.reward} replace style={{ ...listLinkBtn(isMobile), display: 'inline-flex', alignItems: 'center', textDecoration: 'none' }}>Back to Rewards</Link>
        </div>
      ) : (
      <div style={listCard}>
        {rewards.map((reward, i) => (
          <ValueRow key={reward.id} reward={reward} first={i === 0} value={typed[reward.id] ?? ''} locked={saving}
            onChange={text => setTyped(old => ({ ...old, [reward.id]: text }))} />
        ))}
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'flex-end', gap: 8, padding: isMobile ? 16 : '16px 24px', borderTop: `1px solid ${C.line}` }}>
          {!saving && !canSave && (
            <span style={{ ...(wrong ? problemLine(C.red) : quietLine), marginRight: 'auto' }}>{wrong ? 'Fix the values marked above.' : blocked ? 'Finish the value above.' : 'Enter at least one value.'}</span>
          )}
          <button type="button" onClick={goBack} style={{ ...filledBtn(isMobile), background: '#fff', color: C.body, border: `1px solid ${C.border}` }}>Cancel</button>
          <button type="submit" disabled={!canSave} style={filledBtn(isMobile, !canSave)}>{saving ? 'Saving…' : 'Save'}</button>
        </div>
      </div>
      )}
    </form>
  );
}

/** Can't be kept as typed — and not just on its way there ("15." before "15.50"), or empty, which is skipped. */
const isWrong = (text: string): boolean => rmValueProblem(text) !== null && !rmValueUnfinished(text);

function ValueRow({ reward, first, value, locked, onChange }: {
  reward: ManagedRewardItem; first: boolean; value: string; locked: boolean; onChange: (text: string) => void;
}) {
  const { isMobile } = useIsMobile();
  const id = useId();
  // An empty box is skipped, so it says nothing.
  const problem = value.trim() === '' ? null : rmValueProblem(value);
  const wrong = isWrong(value);
  const about = [reward.active ? null : 'Off', `${reward.cost.toLocaleString('en-MY')} pts`, reward.sub].filter(Boolean).join(' · ');
  return (
    <div style={{
      display: 'flex', flexDirection: isMobile ? 'column' : 'row', alignItems: isMobile ? 'stretch' : 'flex-start', gap: isMobile ? 8 : 24,
      padding: isMobile ? 16 : '16px 24px', borderTop: first ? 'none' : `1px solid ${C.line}`,
    }}>
      <div style={{ flex: 1, minWidth: 0, overflowWrap: 'anywhere' }}>
        <div style={{ fontSize: 14, fontWeight: 600, color: C.text }}>{reward.label}</div>
        <div style={{ marginTop: 2, fontSize: 12, lineHeight: 1.4, color: C.muted }}>{about}</div>
      </div>
      <div style={{ width: isMobile ? '100%' : 144, flexShrink: 0 }}>
        <RmBox mobile={isMobile} value={value} disabled={locked} onChange={e => onChange(e.target.value)}
          aria-label={`RM value for ${reward.label}`} aria-invalid={wrong} aria-describedby={problem ? id : undefined} />
        {problem && <div id={id} role={wrong ? 'alert' : undefined} style={{ ...(wrong ? problemLine(C.red) : quietLine), marginTop: 4 }}>{problem}</div>}
      </div>
    </div>
  );
}

const line: React.CSSProperties = { ...listCard, padding: 16, display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', fontSize: 13, color: C.text };
