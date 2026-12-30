import { useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faChevronDown, faChevronUp } from '@fortawesome/free-solid-svg-icons';
import { STAFF, STAFF_CARD } from '../../components/common/staffTheme.js';
import { SectionLabel } from '../rewards/rewardsUi.js';
import { rm, type BreakdownLine } from './payLines.js';

// My pay's breakdown in the staff look (v5): "Guaranteed" and "Conditional earnings", each a heading and its own card.
// A RM 0 line still shows (knowing what you could earn is the point), never faded: its words go quiet instead.

type Group = 'guaranteed' | 'conditional';

const TILE: Record<Group, { background: string; color: string }> = {
  guaranteed: { background: '#DCFCE7', color: '#047857' },
  conditional: { background: STAFF.lilac, color: STAFF.violet },
};
const ZERO_TILE = { background: STAFF.tileFill, color: STAFF.dusk };
/** A parent allowance shows this many of its parts, then "Show n more". */
const PARTS_SHOWN = 2;
/** The tile (40) and the gap after it: where a row's words, its parts and the hairline start. */
const TEXT_INSET = 52;

export function StaffPayBreakdown({ guaranteed, conditional }: { guaranteed: BreakdownLine[]; conditional: BreakdownLine[] }) {
  return (
    <section aria-label="Pay breakdown" style={{ marginBottom: 24 }}>
      {guaranteed.length > 0 && <BreakdownGroup title="Guaranteed" group="guaranteed" lines={guaranteed} />}
      {conditional.length > 0 && (
        <BreakdownGroup title="Conditional earnings" group="conditional" lines={conditional} spaced={guaranteed.length > 0} />
      )}
    </section>
  );
}

function BreakdownGroup({ title, group, lines, spaced = false }: { title: string; group: Group; lines: BreakdownLine[]; spaced?: boolean }) {
  return (
    <div style={spaced ? { marginTop: 24 } : undefined}>
      <SectionLabel>{title}</SectionLabel>
      <ul style={{ ...STAFF_CARD, listStyle: 'none', margin: 0, padding: '0 16px' }}>
        {lines.map((line, i) => <BreakdownRow key={line.label} line={line} group={group} first={i === 0} />)}
      </ul>
    </div>
  );
}

function BreakdownRow({ line, group, first }: { line: BreakdownLine; group: Group; first: boolean }) {
  const zero = line.amount <= 0;
  const parts = [...(line.breakdownItems ?? [])].sort((a, b) => b.amount - a.amount || a.name.localeCompare(b.name));
  return (
    <li style={{ position: 'relative', padding: '12px 0' }}>
      {!first && <span aria-hidden style={{ position: 'absolute', top: 0, left: TEXT_INSET, right: 0, height: 1, background: STAFF.hairline }} />}
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, minHeight: 40 }}>
        <span aria-hidden style={{
          ...(zero ? ZERO_TILE : TILE[group]), width: 40, height: 40, borderRadius: '50%', flexShrink: 0,
          display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 16,
        }}>
          <FontAwesomeIcon icon={line.icon} />
        </span>
        <span style={{ flex: 1, minWidth: 0 }}>
          <span style={{ display: 'block', fontSize: 15, fontWeight: 700, color: zero ? STAFF.ink : STAFF.plum }}>{line.label}</span>
          {line.sub && parts.length === 0 && (
            <span style={{ display: 'block', marginTop: 2, fontSize: 13, color: STAFF.dusk }}>{line.sub}</span>
          )}
        </span>
        <span style={{
          flexShrink: 0, fontSize: 15, fontWeight: zero ? 700 : 800, color: zero ? STAFF.dusk : STAFF.plum,
          fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap',
        }}>
          {rm(line.amount)}
        </span>
      </div>
      {parts.length > 0 && <BreakdownParts parts={parts} />}
    </li>
  );
}

function BreakdownParts({ parts }: { parts: { name: string; amount: number }[] }) {
  const [expanded, setExpanded] = useState(false);
  const hidden = Math.max(0, parts.length - PARTS_SHOWN);
  const shown = expanded ? parts : parts.slice(0, PARTS_SHOWN);
  return (
    <div style={{ paddingLeft: TEXT_INSET, marginTop: 6, display: 'flex', flexDirection: 'column', gap: 4 }}>
      {shown.map(part => (
        <div key={part.name} style={{ display: 'flex', justifyContent: 'space-between', gap: 8, fontSize: 13 }}>
          <span style={{ minWidth: 0, color: STAFF.dusk, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{part.name}</span>
          <span style={{ flexShrink: 0, fontWeight: 700, color: STAFF.ink, fontVariantNumeric: 'tabular-nums' }}>{rm(part.amount)}</span>
        </div>
      ))}
      {hidden > 0 && (
        <button
          type="button"
          onClick={() => setExpanded(e => !e)}
          aria-expanded={expanded}
          className="kc-press-text"
          style={{
            alignSelf: 'flex-start', minHeight: 44, margin: '-6px 0 -12px', padding: 0, display: 'inline-flex',
            alignItems: 'center', gap: 6, background: 'none', border: 'none', cursor: 'pointer', fontFamily: 'inherit',
            fontSize: 13, fontWeight: 800, color: STAFF.violetText,
          }}
        >
          {expanded ? 'Show less' : `Show ${hidden} more`}
          <FontAwesomeIcon icon={expanded ? faChevronUp : faChevronDown} aria-hidden style={{ fontSize: 10 }} />
        </button>
      )}
    </div>
  );
}
