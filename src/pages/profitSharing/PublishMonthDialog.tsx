import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import FormModal from '../../components/common/FormModal.js';
import Segmented from '../../components/common/Segmented.js';
import { ApiError } from '../../api/client.js';
import {
  SUGGESTION_CHANGED, publishMonth, type PublicationMonth, type PublicationOverview, type PublishSuggestion,
} from '../../api/profitSharePublish.js';
import { MoneyBox } from '../medicalClaims/claimUi.js';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import {
  MAX_PUBLISH_REASON, MONTH_NAMES, amountProblem, hitAmounts, liveSuggestion, outcomesDiffer, reasonProblem, typedAmount,
} from './publishState.js';

// Analysis → Profit Sharing → Publish (ADR 0069; UI-CONVENTIONS "Publishing a month's pools"): Finance picks Hit or Missed
// and may change the suggested amounts — with a reason whenever anything differs from the suggestion. Missed puts RM 0 in
// both, locked; what was typed comes back on Hit.

const C = { label: '#334155', muted: '#64748b', accent: '#5a67d8', red: '#b91c1c' };

const rm = (n: number) => `RM ${n.toLocaleString('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const boxText = (n: number) => n.toFixed(2);

type Target = 'hit' | 'missed';

export default function PublishMonthDialog({ year, month, onRefetch, onPublished, onClose }: {
  year: number;
  month: PublicationMonth;
  /** Loads the months again and gives this one back — after the server says its suggestion moved. */
  onRefetch: () => Promise<PublicationMonth | undefined>;
  onPublished: (next: PublicationOverview) => void;
  onClose: () => void;
}) {
  const { isMobile } = useIsMobile();
  // The month the prefill came from: its suggestion is what the server is told was seen.
  const [basis, setBasis] = useState(month);
  const suggestion = liveSuggestion(basis);
  const ifHit = hitAmounts(basis);
  const [target, setTarget] = useState<Target>(basis.liveHit ? 'hit' : 'missed');
  const [poolText, setPoolText] = useState(boxText(ifHit.pool));
  const [bonusText, setBonusText] = useState(boxText(ifHit.bonus));
  const [reason, setReason] = useState('');
  const [serverProblem, setServerProblem] = useState<string | null>(null);
  const hit = target === 'hit';

  const poolProblem = hit ? amountProblem(poolText, 'pool') : null;
  const bonusProblem = hit ? amountProblem(bonusText, 'bonus') : null;
  const chosen: PublishSuggestion | null = poolProblem || bonusProblem ? null
    : hit ? { hit: true, pool: typedAmount(poolText), bonus: typedAmount(bonusText) } : { hit: false, pool: 0, bonus: 0 };
  // A blank or wrong amount differs from the suggestion too — the reason box stays put while it's being fixed. Missed
  // differs only when the suggestion is Hit (both are RM 0 then).
  const differs = !chosen || (chosen.hit || suggestion.hit ? outcomesDiffer(chosen, suggestion) : false);
  const problem = poolProblem ?? bonusProblem ?? (differs ? reasonProblem(reason) : null);

  const edited = <T,>(set: (v: T) => void) => (v: T) => { set(v); setServerProblem(null); };

  const publish = useMutation({
    mutationFn: (c: PublishSuggestion) => publishMonth(year, basis.monthIdx, { ...c, reason: differs ? reason.trim() : null, seen: suggestion }),
    onSuccess: onPublished,
    onError: async (e: Error) => {
      if (e instanceof ApiError && e.code === SUGGESTION_CHANGED) {
        // The figures moved while this was open: start again from the new suggestion, keeping the reason.
        const fresh = await onRefetch();
        if (fresh) {
          const amounts = hitAmounts(fresh);
          setBasis(fresh);
          setTarget(fresh.liveHit ? 'hit' : 'missed');
          setPoolText(boxText(amounts.pool));
          setBonusText(boxText(amounts.bonus));
        }
      }
      setServerProblem(e.message || 'Couldn’t publish it.');
    },
  });

  const putBack = (text: string, onClick: () => void) => (
    <button type="button" onClick={() => { onClick(); setServerProblem(null); }} style={{
      minHeight: isMobile ? 44 : 28, padding: '0 4px', margin: '0 -4px', border: 'none', background: 'none', color: C.accent,
      fontSize: 12, fontWeight: 600, fontFamily: 'inherit', cursor: 'pointer', fontVariantNumeric: 'tabular-nums',
    }}>{text}</button>
  );
  const suggested = (text: string) => <span style={{ fontSize: 12, color: C.muted, fontVariantNumeric: 'tabular-nums' }}>{text}</span>;
  /** Right of an amount's label: the suggestion while the box holds it, else a button that puts it back. */
  const amountSideFor = (text: string, amount: number, set: (v: string) => void) => {
    const same = amountProblem(text, 'pool') === null && Math.round(typedAmount(text) * 100) === Math.round(amount * 100);
    return same ? suggested(`Suggested ${rm(amount)}`) : putBack(`Use ${rm(amount)}`, () => set(boxText(amount)));
  };

  return (
    <FormModal title={`Publish ${MONTH_NAMES[basis.monthIdx]} ${year}`} onClose={onClose} width={480}
      primary={{
        label: publish.isPending ? 'Publishing…' : 'Publish', busy: publish.isPending, disabled: !!problem || !chosen,
        hint: problem ?? undefined, onClick: () => { if (chosen && !problem) publish.mutate(chosen); },
      }}
      problemText={serverProblem ?? problem ?? undefined}
      notice="Staff see it on Pay and get a notification.">
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <Field label="Target" htmlFor={undefined} side={target === (basis.liveHit ? 'hit' : 'missed')
          ? suggested(`Suggested: ${basis.liveHit ? 'Hit' : 'Missed'}`)
          : putBack(`Use ${basis.liveHit ? 'Hit' : 'Missed'}`, () => setTarget(basis.liveHit ? 'hit' : 'missed'))}>
          <Segmented<Target> label="Target" fit={!isMobile} height={isMobile ? 44 : 32}
            options={[{ key: 'hit', text: 'Hit target' }, { key: 'missed', text: 'Missed target' }]}
            isOn={k => k === target} onPick={edited(setTarget)} />
        </Field>
        <Field label="Team pool" htmlFor="ps-pool" side={hit ? amountSideFor(poolText, ifHit.pool, setPoolText) : null}>
          <MoneyBox id="ps-pool" value={hit ? poolText : '0.00'} onChange={edited(setPoolText)} isMobile={isMobile}
            width={isMobile ? undefined : 160} invalid={!!poolProblem} readOnly={!hit} />
        </Field>
        <Field label="Annual-bonus contribution" htmlFor="ps-bonus" side={hit ? amountSideFor(bonusText, ifHit.bonus, setBonusText) : null}>
          <MoneyBox id="ps-bonus" value={hit ? bonusText : '0.00'} onChange={edited(setBonusText)} isMobile={isMobile}
            width={isMobile ? undefined : 160} invalid={!!bonusProblem} readOnly={!hit} />
        </Field>
        {differs && (
          <Field label="Reason for the change" htmlFor="ps-publish-reason">
            <textarea id="ps-publish-reason" value={reason} onChange={e => edited(setReason)(e.target.value)} rows={3}
              aria-invalid={reason.trim().length > MAX_PUBLISH_REASON || undefined}
              style={{
                width: '100%', boxSizing: 'border-box', padding: '8px 12px', fontSize: isMobile ? 16 : 14, fontFamily: 'inherit',
                border: `1px solid ${reason.trim().length > MAX_PUBLISH_REASON ? C.red : '#cbd5e1'}`, borderRadius: 8, resize: 'vertical',
              }} />
          </Field>
        )}
      </div>
    </FormModal>
  );

}

/** A stacked field: the label at the left of its row, the suggestion (or "Use …") at the right, then the control. */
function Field({ label, htmlFor, side, children }: { label: string; htmlFor: string | undefined; side?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 28, marginBottom: 6 }}>
        {htmlFor
          ? <label htmlFor={htmlFor} style={{ fontSize: 13, fontWeight: 600, color: C.label }}>{label}</label>
          : <span style={{ fontSize: 13, fontWeight: 600, color: C.label }}>{label}</span>}
        {side}
      </div>
      {children}
    </div>
  );
}
