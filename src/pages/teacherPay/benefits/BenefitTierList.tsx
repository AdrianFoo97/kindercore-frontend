import { useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faChevronDown, faCircleCheck, faCircle, faClock, faLock, faStar } from '@fortawesome/free-solid-svg-icons';
import { STAFF, STAFF_H2, STAFF_RADIUS } from '../../../components/common/staffTheme.js';
import { SR_ONLY } from '../../../utils/srOnly.js';
import type { BenefitItem, BenefitTier } from './benefitsCatalog.js';
import { C, GOLD } from './benefitsTheme.js';

/**
 * One tier as a simple list. The tier says once whether it's unlocked; each
 * row is just the benefit, what it's worth, and its own extra condition (if
 * any). Tap a row for the full description and conditions. The high-performer
 * tier is dressed in gold — the top of the ladder should feel premium.
 * The staff look (v5): a borderless card at radius 24 with inset hairlines, 40 circle tiles; a locked row says why in
 * words and is never faded; an open row gets a quiet tint and its chevron turns.
 */
export default function BenefitTierList({ tier }: { tier: BenefitTier }) {
  const [open, setOpen] = useState<string | null>(null);
  const premium = tier.key === 'high';
  const tone = premium ? { fg: GOLD.deep, bg: GOLD.tile } : { fg: C.accent, bg: C.accentSoft };
  return (
    <section aria-labelledby={`tier-${tier.key}`} style={{ marginBottom: 32 }}>
      <style>{ROW_CSS}</style>
      <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '8px 12px', marginBottom: 12 }}>
        <h2 id={`tier-${tier.key}`} style={{ ...STAFF_H2, margin: '0 2px', display: 'flex', alignItems: 'center', gap: 8 }}>
          {premium && <FontAwesomeIcon icon={faStar} aria-hidden style={{ fontSize: 16, color: GOLD.ring }} />}
          {tier.title}
        </h2>
        <StatusPill unlocked={tier.unlocked} premium={premium} threshold={tier.threshold} />
      </div>
      <ul style={{
        listStyle: 'none', margin: 0, padding: 0, borderRadius: STAFF_RADIUS.group, overflow: 'hidden',
        background: premium ? GOLD.wash : C.card, border: premium ? `1px solid ${GOLD.border}` : 'none', boxShadow: premium ? GOLD.glow : undefined,
      }}>
        {tier.items.map((item, i) => (
          <BenefitRow key={item.key} item={item} tone={tone} premium={premium} first={i === 0} divider={premium ? GOLD.divider : C.divider}
            open={open === item.key} onToggle={() => setOpen(o => (o === item.key ? null : item.key))} />
        ))}
      </ul>
    </section>
  );
}

// An open row's tint, and the same tint on hover (pointer devices only); the chevron turns unless Reduce Motion is on.
// The row's resting background lives here too, not inline, so the open and hover rules can win.
const ROW_CSS = `
  .bn-row { background: transparent; }
  .bn-row[aria-expanded="true"] { background: ${STAFF.lilacSoft}; }
  .bn-row.is-gold[aria-expanded="true"] { background: #FFFBEB; }
  @media (hover: hover) {
    .bn-row:hover { background: ${STAFF.lilacSoft}; }
    .bn-row.is-gold:hover { background: #FFFBEB; }
  }
  @media (prefers-reduced-motion: no-preference) { .bn-chevron { transition: transform 150ms ease-out; } }
`;

/** "Unlocked" (gold on the premium tier) or "From score 80" with a lock — never colour alone. */
function StatusPill({ unlocked, premium, threshold }: { unlocked: boolean; premium: boolean; threshold: number }) {
  const look = !unlocked ? { color: C.muted, background: STAFF.tileFill, border: '1px solid transparent' }
    : premium ? { color: GOLD.text, background: GOLD.pill, border: `1px solid ${GOLD.border}` }
    : { color: C.good, background: C.goodSoft, border: '1px solid transparent' };
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center', gap: 6, flexShrink: 0, height: 28, boxSizing: 'border-box', padding: '0 10px',
      borderRadius: STAFF_RADIUS.pill, fontSize: 13, fontWeight: 700, whiteSpace: 'nowrap', ...look,
    }}>
      <FontAwesomeIcon icon={unlocked ? (premium ? faStar : faCircleCheck) : faLock} aria-hidden style={{ fontSize: 12, color: unlocked && premium ? GOLD.ring : undefined }} />
      {unlocked ? 'Unlocked' : `From score ${threshold}`}
    </span>
  );
}

function BenefitRow({ item, tone, premium, first, divider, open, onToggle }: {
  item: BenefitItem; tone: { fg: string; bg: string }; premium: boolean; first: boolean; divider: string; open: boolean; onToggle: () => void;
}) {
  const locked = item.status === 'locked';
  const detailsId = `benefit-${item.key}`;
  return (
    <li>
      {/* Inset hairline: from the text's edge (16 + the 40 tile + 12), not full width. */}
      {!first && <div aria-hidden style={{ height: 1, marginLeft: 68, background: divider }} />}
      <button type="button" onClick={onToggle} aria-expanded={open} aria-controls={detailsId}
        className={`bn-row kc-press-row kc-focus-in${premium ? ' is-gold' : ''}`} style={{
          display: 'flex', alignItems: 'center', gap: 12, width: '100%', minHeight: 64, padding: '12px 16px',
          border: 'none', textAlign: 'left', fontFamily: 'inherit', cursor: 'pointer', color: 'inherit',
        }}>
        <span aria-hidden style={{
          width: 40, height: 40, borderRadius: '50%', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center',
          background: locked ? STAFF.tileFill : tone.bg, color: locked ? C.muted : tone.fg, fontSize: 16,
        }}>
          <FontAwesomeIcon icon={item.icon} />
        </span>
        <span style={{ flex: 1, minWidth: 0 }}>
          <span style={{ display: 'block', fontSize: 15, fontWeight: 700, color: C.text }}>{item.title}</span>
          <span style={{ display: 'block', fontSize: 14, color: item.valueMuted ? C.muted : C.body, marginTop: 2, lineHeight: 1.35 }}>{item.value}</span>
          {item.extraGate && (
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, marginTop: 4, fontSize: 13, fontWeight: 600,
              color: item.status === 'in-progress' ? C.wait : C.muted }}>
              <FontAwesomeIcon icon={item.status === 'available' ? faCircleCheck : faClock} aria-hidden style={{ fontSize: 11, color: item.status === 'available' ? C.good : undefined }} />
              {item.extraGate}
            </span>
          )}
        </span>
        <FontAwesomeIcon icon={faChevronDown} aria-hidden className="bn-chevron" style={{ fontSize: 12, color: STAFF.chevron, flexShrink: 0, transform: open ? 'rotate(180deg)' : 'none' }} />
      </button>
      {/* Outside the row's button: a button can't sit inside another. Busy stays focusable (aria-disabled), no second ask. */}
      {item.onRetry && (
        <div style={{ padding: '0 16px 8px 68px', marginTop: -8 }}>
          <button type="button" onClick={item.retrying ? undefined : item.onRetry} aria-disabled={item.retrying || undefined} className="kc-press-text" style={{
            minHeight: 44, padding: 0, border: 'none', background: 'none', fontFamily: 'inherit', fontSize: 14, fontWeight: 800,
            color: item.retrying ? C.muted : C.accentText, cursor: item.retrying ? 'default' : 'pointer',
          }}>{item.retrying ? 'Trying again…' : 'Try again'}</button>
        </div>
      )}
      {open && (
        <div id={detailsId} style={{ padding: '0 16px 16px 68px', background: premium ? '#FFFBEB' : STAFF.lilacSoft }}>
          <p style={{ margin: 0, fontSize: 14, color: C.body, lineHeight: 1.5 }}>{item.description}</p>
          {item.requirements.length > 0 && (
            <ul style={{ listStyle: 'none', margin: '10px 0 0', padding: 0, display: 'grid', gap: 8 }}>
              {item.requirements.map(r => (
                <li key={r.label} style={{ fontSize: 14, color: C.body, lineHeight: 1.4 }}>
                  <span style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
                    <FontAwesomeIcon icon={r.met ? faCircleCheck : faCircle} aria-hidden
                      style={{ fontSize: r.met ? 13 : 6, marginTop: r.met ? 2 : 7, color: r.met ? C.good : C.muted, width: 13, flexShrink: 0 }} />
                    <span>
                      {r.label}{r.optional ? ' (when you claim)' : ''}
                      {r.met !== undefined && !r.optional && <span style={SR_ONLY}>{r.met ? ' — done' : ' — not yet'}</span>}
                    </span>
                  </span>
                  {r.progress !== undefined && (
                    <span style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 6, marginLeft: 21 }}>
                      <span style={{ flex: 1, height: 8, borderRadius: 999, background: C.track, overflow: 'hidden' }}>
                        <span style={{ display: 'block', height: '100%', width: `${r.progress}%`, background: r.met ? C.good : C.accent, borderRadius: 999 }} />
                      </span>
                      <span style={{ fontSize: 13, fontWeight: 600, color: C.muted, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>{r.current}</span>
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}
          {item.note && <p style={{ margin: '10px 0 0', fontSize: 13, color: C.muted, lineHeight: 1.45 }}>{item.note}</p>}
        </div>
      )}
    </li>
  );
}
