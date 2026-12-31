import { createContext, useContext, type CSSProperties, type ReactNode } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import type { IconDefinition } from '@fortawesome/fontawesome-svg-core';
import { faCheck, faChevronDown, faChevronUp, faLock } from '@fortawesome/free-solid-svg-icons';
import { STAFF, STAFF_CARD, STAFF_STATUS, type StaffStatusTone } from '../../components/common/staffTheme.js';
import { rm, type RewardStatus } from './payLines.js';
import type { Tier } from '../../api/payIncentives.js';
import { moneyText } from '../payIncentives/incentiveWords.js';
import { SR_ONLY } from '../../utils/srOnly.js';
import { useIsMobile } from '../../hooks/useIsMobile.js';

// Grow my pay in the staff app (AUDIT page 4): the same cards as HR's view of a person's pay, in the staff look — white
// cards, plum / ink / dusk, sentence case, the inner blocks lilac. MoneyQuests sets the look; HR's page keeps its own.

/** On inside the staff app's Grow my pay: the cards and their blocks draw in the staff look. */
export const GrowStaffLook = createContext(false);
export const useGrowStaffLook = () => useContext(GrowStaffLook);

/** An inner block of a card (what it takes, tiers, the salary path). */
export const GROW_BLOCK: CSSProperties = { background: STAFF.lilacSoft, borderRadius: 16, padding: 16, marginTop: 16 };
export const GROW_BLOCK_LABEL: CSSProperties = { margin: '0 0 12px', fontSize: 13, fontWeight: 700, color: STAFF.dusk, lineHeight: 1.35 };
/** One tile of a tier strip, white on the block. */
export const GROW_TILE: CSSProperties = { padding: '10px 8px', background: STAFF.card, borderRadius: 12, textAlign: 'center' };
export const GROW_TILE_LABEL: CSSProperties = { fontSize: 13, fontWeight: 600, color: STAFF.dusk, lineHeight: 1.3, overflowWrap: 'anywhere' };
export const GROW_TILE_VALUE: CSSProperties = { marginTop: 2, fontSize: 15, fontWeight: 800, color: STAFF.plum, fontVariantNumeric: 'tabular-nums' };
/** A quiet violet text button in a card (View salary path, Try again), 44 tall. */
export const GROW_TEXT_BUTTON: CSSProperties = {
  display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: 44, padding: 0, border: 'none', background: 'none',
  color: STAFF.violetText, fontSize: 15, fontWeight: 700, fontFamily: 'inherit', cursor: 'pointer',
};

/** Each status's words and tone, in sentence case. */
const STATUS: Record<RewardStatus, { label: string; tone: StaffStatusTone }> = {
  guaranteed: { label: 'Guaranteed', tone: 'done' },
  'confirmed-when-met': { label: 'Conditional earnings', tone: 'moving' },
  variable: { label: 'Depends on your score', tone: 'moving' },
  earned: { label: 'Earned', tone: 'done' },
  achieved: { label: 'Achieved', tone: 'done' },
  'in-progress': { label: 'In progress', tone: 'moving' },
  pending: { label: 'Pending', tone: 'waiting' },
  unlocked: { label: 'Unlocked', tone: 'done' },
  locked: { label: 'Locked', tone: 'off' },
  eligible: { label: 'Eligible', tone: 'done' },
  'not-eligible': { label: 'Not eligible', tone: 'off' },
};

export interface StaffBenefitCardProps {
  icon: IconDefinition;
  title: string;
  amount: string;
  bonus?: string;
  status: RewardStatus;
  description: string;
  requirements: { label: ReactNode; met: boolean; optional?: boolean }[];
  policyNote?: string;
  extra?: ReactNode;
  hideBadge?: boolean;
  amountMuted?: boolean;
}

/**
 * One way to earn more: a tone circle, the title, the amount and the status; what it's for; what it takes (or its
 * conditions), then its own block (tiers, the salary path); a note last.
 */
export function StaffBenefitCard({ icon, title, amount, bonus, status, description, requirements, policyNote, extra, hideBadge, amountMuted }: StaffBenefitCardProps) {
  const locked = status === 'locked' || status === 'not-eligible';
  const s = STATUS[status];
  const tone = STAFF_STATUS[s.tone];
  const met = requirements.filter(r => r.met).length;
  const needed = requirements.filter(r => !r.optional).length;
  const conditions = requirements.some(r => r.optional);
  const { isMobile } = useIsMobile();
  // The status: at the right from 768; on a phone under the amount, so the title keeps the card's width.
  const pill = !hideBadge && (
    <span style={{
      flexShrink: 0, alignSelf: 'flex-start', padding: '4px 10px', borderRadius: 999, fontSize: 13, fontWeight: 700, whiteSpace: 'nowrap',
      color: tone.fg, background: tone.bg, ...(isMobile ? { display: 'inline-block', marginTop: 8 } : null),
    }}>{s.label}</span>
  );
  return (
    <article aria-label={title} style={{ ...STAFF_CARD, padding: 20 }}>
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
        <span aria-hidden style={{
          width: 40, height: 40, borderRadius: 999, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center',
          background: tone.bg, color: tone.fg, fontSize: 16,
        }}><FontAwesomeIcon icon={locked ? faLock : icon} /></span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <h2 style={{ margin: 0, fontSize: 17, fontWeight: 800, color: STAFF.plum, lineHeight: 1.3, overflowWrap: 'anywhere' }}>{title}</h2>
          <p style={{
            margin: '2px 0 0', fontSize: 15, fontWeight: amountMuted ? 600 : 700, color: amountMuted ? STAFF.dusk : STAFF.violetText,
            fontVariantNumeric: 'tabular-nums',
          }}>{amount}</p>
          {bonus && <p style={{ margin: '2px 0 0', fontSize: 13, fontWeight: 600, color: STAFF.ink, fontVariantNumeric: 'tabular-nums' }}>+ {bonus}</p>}
          {isMobile && pill}
        </div>
        {!isMobile && pill}
      </div>

      <p style={{ margin: '12px 0 0', fontSize: 15, color: STAFF.ink, lineHeight: 1.5 }}>{description}</p>

      {requirements.length > 0 && (
        <div style={GROW_BLOCK}>
          <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 12 }}>
            <p style={GROW_BLOCK_LABEL}>{conditions ? 'Conditions' : 'What it takes'}</p>
            {!conditions && needed > 0 && (
              <span style={{ fontSize: 13, fontWeight: 600, color: STAFF.dusk, fontVariantNumeric: 'tabular-nums' }}>{met} of {needed}</span>
            )}
          </div>
          <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'grid', gap: 10 }}>
            {requirements.map((r, i) => (
              <li key={i} style={{ display: 'flex', alignItems: 'flex-start', gap: 10, fontSize: 15, color: STAFF.ink, lineHeight: 1.4 }}>
                <span aria-hidden style={{
                  width: 20, height: 20, marginTop: 1, borderRadius: 999, flexShrink: 0, boxSizing: 'border-box',
                  display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: 10,
                  ...(r.met ? { background: STAFF_STATUS.done.bg, color: STAFF_STATUS.done.fg } : { background: STAFF.card, border: `1.5px solid ${STAFF.track}` }),
                }}>{r.met && <FontAwesomeIcon icon={faCheck} />}</span>
                {/* Met or not in words too, never the tick alone. */}
                <span style={SR_ONLY}>{r.met ? 'Done: ' : r.optional ? '' : 'Not yet: '}</span>
                {r.label}
              </li>
            ))}
          </ul>
        </div>
      )}

      {extra}

      {policyNote && <p style={{ margin: '12px 0 0', fontSize: 13, color: STAFF.dusk, lineHeight: 1.5 }}>{policyNote}</p>}
    </article>
  );
}

/** The staff look's tier strip: a lilac block, its label, white tiles in a grid (words above, the figure under them). */
export function TierBlock({ label, columns, tiers }: { label: string; columns: number; tiers: { key: string; label: string; value: string }[] }) {
  return (
    <div style={GROW_BLOCK}>
      <p style={GROW_BLOCK_LABEL}>{label}</p>
      <div style={{ display: 'grid', gap: 8, gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
        {tiers.map(t => (
          <div key={t.key} style={GROW_TILE}>
            <div style={GROW_TILE_LABEL}>{t.label}</div>
            <div style={GROW_TILE_VALUE}>{t.value}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

/** The staff look's qualification tiers: white rows on the block, the person's own in lilac with "Your tier". */
export function StaffQualificationTiers({ tiers, yourTierId }: { tiers: Tier[]; yourTierId: string | null }) {
  return (
    <div style={GROW_BLOCK}>
      <p style={GROW_BLOCK_LABEL}>Qualification tiers</p>
      <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'grid', gap: 8 }}>
        {tiers.map(tier => {
          const yours = tier.id === yourTierId;
          return (
            <li key={tier.id} style={{
              display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: '10px 12px', borderRadius: 12,
              background: yours ? STAFF.lilac : STAFF.card,
            }}>
              <div style={{ minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <span style={{ fontSize: 15, fontWeight: 700, color: STAFF.plum, overflowWrap: 'anywhere' }}>{tier.name}</span>
                  {yours && <span style={{ fontSize: 13, fontWeight: 700, color: STAFF.violetText }}>Your tier</span>}
                </div>
                {tier.condition && <div style={{ marginTop: 2, fontSize: 13, color: STAFF.dusk, overflowWrap: 'anywhere' }}>{tier.condition}</div>}
              </div>
              <div style={{ fontSize: 15, fontWeight: 700, color: STAFF.plum, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
                {moneyText(tier.amountSen)}<span style={{ fontSize: 13, fontWeight: 500, color: STAFF.dusk }}> a month</span>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** The staff look's salary path: a quiet violet "View salary path", opening the stages in a lilac block (yours and the next named). */
export function StaffSalaryPath({ ladder, open, onToggle }: {
  ladder: { positionId: string; name: string; basicSalary: number; isCurrent: boolean; isNext: boolean }[]; open: boolean; onToggle: () => void;
}) {
  return (
    <div style={{ marginTop: 8 }}>
      <button type="button" onClick={onToggle} aria-expanded={open} className="kc-press-text" style={GROW_TEXT_BUTTON}>
        {open ? 'Hide salary path' : 'View salary path'}
        <FontAwesomeIcon icon={open ? faChevronUp : faChevronDown} aria-hidden style={{ fontSize: 11 }} />
      </button>
      {open && (
        <ol style={{ ...GROW_BLOCK, marginTop: 4, listStyle: 'none', display: 'grid', gap: 8 }}>
          {ladder.map((p, i) => (
            <li key={p.positionId} style={{
              display: 'flex', alignItems: 'center', gap: 12, padding: '10px 12px', borderRadius: 12,
              background: p.isCurrent ? STAFF.lilac : STAFF.card,
            }}>
              <span aria-hidden style={{
                width: 24, height: 24, borderRadius: 999, flexShrink: 0, display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                background: p.isCurrent ? STAFF.violet : STAFF.lilacSoft, color: p.isCurrent ? '#fff' : STAFF.violetText, fontSize: 13, fontWeight: 800,
              }}>{i + 1}</span>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 15, fontWeight: 700, color: STAFF.plum, overflowWrap: 'anywhere' }}>{p.name}</div>
                {(p.isCurrent || p.isNext) && (
                  <div style={{ marginTop: 2, fontSize: 13, fontWeight: 600, color: p.isCurrent ? STAFF.violetText : '#047857' }}>
                    {p.isCurrent ? 'You are here' : 'Next stage'}
                  </div>
                )}
              </div>
              <div style={{ fontSize: 15, fontWeight: 700, color: STAFF.plum, fontVariantNumeric: 'tabular-nums', flexShrink: 0 }}>
                {rm(p.basicSalary)}<span style={{ fontSize: 13, fontWeight: 500, color: STAFF.dusk }}> a month</span>
              </div>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
