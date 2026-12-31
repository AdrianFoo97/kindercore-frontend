import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import FormModal from '../../components/common/FormModal.js';
import Segmented from '../../components/common/Segmented.js';
import { ApiError } from '../../api/client.js';
import { SUGGESTION_CHANGED, type PublishFigures, type PublishMonth, type PublishOverview } from '../../api/profitSharePublish.js';
import { MoneyBox } from '../medicalClaims/claimUi.js';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import {
  MAX_PUBLISH_REASON, MONTH_NAMES, amountProblem, hitAmount, liveSuggestion, outcomesDiffer, reasonProblem, typedAmount,
} from './publishState.js';
import { PUBLISH_KINDS, type PublishKindId } from './publishKinds.js';

// Analysis → Profit Sharing / Annual Bonus → Publish (ADR 0069, 0090; UI-CONVENTIONS "Publishing a month's pools"): one
// kind at a time — the team pool or the annual bonus. Finance picks Hit or Missed and may change the suggested amount —
// with a reason whenever anything differs from the suggestion. Missed puts RM 0 in, locked; what was typed comes back on Hit.

const C = { label: '#334155', muted: '#64748b', accent: '#5a67d8', red: '#b91c1c' };

const rm = (n: number) => `RM ${n.toLocaleString('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const boxText = (n: number) => n.toFixed(2);

type Target = 'hit' | 'missed';

export default function PublishMonthDialog({ kind, year, month, onRefetch, onPublished, onClose }: {
  kind: PublishKindId;
  year: number;
  month: PublishMonth;
  /** Loads the months again and gives this one back — after the server says its suggestion moved. */
  onRefetch: () => Promise<PublishMonth | undefined>;
  onPublished: (next: PublishOverview) => void;
  onClose: () => void;
}) {
  const { isMobile } = useIsMobile();
  const k = PUBLISH_KINDS[kind];
  const amountId = `${k.idPrefix}-amount`;
  // The month the prefill came from: its suggestion is what the server is told was seen.
  const [basis, setBasis] = useState(month);
  const suggestion = liveSuggestion(basis);
  const ifHit = hitAmount(basis);
  const [target, setTarget] = useState<Target>(basis.liveHit ? 'hit' : 'missed');
  const [amountText, setAmountText] = useState(boxText(ifHit));
  const [reason, setReason] = useState('');
  const [serverProblem, setServerProblem] = useState<string | null>(null);
  const hit = target === 'hit';

  const amountWrong = hit ? amountProblem(amountText, kind) : null;
  const chosen: PublishFigures | null = amountWrong ? null : hit ? { hit: true, amount: typedAmount(amountText) } : { hit: false, amount: 0 };
  // A blank or wrong amount differs from the suggestion too — the reason box stays put while it's being fixed. Missed
  // differs only when the suggestion is Hit (both are RM 0 then).
  const differs = !chosen || (chosen.hit || suggestion.hit ? outcomesDiffer(chosen, suggestion) : false);
  const problem = amountWrong ?? (differs ? reasonProblem(reason) : null);

  const edited = <T,>(set: (v: T) => void) => (v: T) => { set(v); setServerProblem(null); };

  const publish = useMutation({
    mutationFn: (c: PublishFigures) => k.publish(year, basis.monthIdx, { hit: c.hit, amount: c.amount, reason: differs ? reason.trim() : null, seen: suggestion }),
    onSuccess: onPublished,
    onError: async (e: Error) => {
      if (e instanceof ApiError && e.code === SUGGESTION_CHANGED) {
        // The figures moved while this was open: start again from the new suggestion, keeping the reason.
        const fresh = await onRefetch();
        if (fresh) {
          setBasis(fresh);
          setTarget(fresh.liveHit ? 'hit' : 'missed');
          setAmountText(boxText(hitAmount(fresh)));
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
  const amountSide = () => {
    const same = amountWrong === null && Math.round(typedAmount(amountText) * 100) === Math.round(ifHit * 100);
    return same ? suggested(`Suggested ${rm(ifHit)}`) : putBack(`Use ${rm(ifHit)}`, () => setAmountText(boxText(ifHit)));
  };

  return (
    // The phone title bar cuts off at 55vw, so phones get the short form, e.g. "Sep 2026 team pool".
    <FormModal title={isMobile
      ? `${MONTH_NAMES[basis.monthIdx].slice(0, 3)} ${year} ${kind === 'bonus' ? 'bonus' : 'team pool'}`
      : `Publish ${k.name} for ${MONTH_NAMES[basis.monthIdx]} ${year}`} onClose={onClose} width={480}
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
        <Field label={k.label} htmlFor={amountId} side={hit ? amountSide() : null}>
          <MoneyBox id={amountId} value={hit ? amountText : '0.00'} onChange={edited(setAmountText)} isMobile={isMobile}
            width={isMobile ? undefined : 160} invalid={!!amountWrong} readOnly={!hit} />
        </Field>
        {differs && (
          <Field label="Reason for the change" htmlFor={`${k.idPrefix}-publish-reason`}>
            <textarea id={`${k.idPrefix}-publish-reason`} value={reason} onChange={e => edited(setReason)(e.target.value)} rows={3}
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
