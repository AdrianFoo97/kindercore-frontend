import type { CSSProperties, ReactNode } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import type { IconDefinition } from '@fortawesome/fontawesome-svg-core';
import { STAFF } from '../common/staffTheme.js';

// My career (2026-12-31): a quest's or a skill badge's progress as a soft ring round its category tile — the track a
// hairline, the arc from 12 o'clock in the quest's or badge's colour, the tile inset inside it. The arc grows in on first
// paint (none under Reduce Motion). Decoration only: the row or card around it names the count.

const STROKE = 4;
/** The gap between the ring's outer edge and the tile inside it. */
const TILE_INSET = 7;

/** Put once on any page that shows a RingTile: the arc's grow-in on first paint, and its ease when the count changes. */
export const RING_TILE_CSS = `
  @media (prefers-reduced-motion: no-preference) {
    .kc-ring-arc { transition: stroke-dashoffset 300ms ease-out; animation: kc-ring-grow 300ms ease-out; }
  }
  @keyframes kc-ring-grow { from { stroke-dashoffset: var(--kc-ring-empty); } }
`;

export interface RingTileProps {
  size: number;
  icon: IconDefinition;
  /** 0–100. */
  pct: number;
  arcColour: string;
  /** The tile's fill and glyph colour (a category's tint, or a locked badge's grey). */
  tile: { background: string; color: string };
  /** Pips pinned to the tile's corners (a badge's tick or lock). */
  children?: ReactNode;
}

export default function RingTile({ size, icon, pct, arcColour, tile, children }: RingTileProps) {
  return (
    <span aria-hidden style={{ position: 'relative', width: size, height: size, flexShrink: 0, display: 'block' }}>
      <Ring size={size} pct={pct} colour={arcColour} />
      <span style={{
        ...tile, position: 'absolute', inset: TILE_INSET, borderRadius: '50%',
        display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: Math.round(size * 0.3),
      }}>
        <FontAwesomeIcon icon={icon} />
      </span>
      {children}
    </span>
  );
}

function Ring({ size, pct, colour }: { size: number; pct: number; colour: string }) {
  const centre = size / 2;
  const radius = (size - STROKE) / 2;
  const circumference = 2 * Math.PI * radius;
  const shown = Math.max(0, Math.min(100, pct)) / 100;
  return (
    <svg width={size} height={size} style={{ position: 'absolute', inset: 0 }}>
      <circle cx={centre} cy={centre} r={radius} fill="none" stroke={STAFF.hairline} strokeWidth={STROKE} />
      {shown > 0 && (
        <circle
          className="kc-ring-arc"
          cx={centre} cy={centre} r={radius} fill="none" stroke={colour} strokeWidth={STROKE} strokeLinecap="round"
          strokeDasharray={circumference}
          transform={`rotate(-90 ${centre} ${centre})`}
          style={{ strokeDashoffset: circumference * (1 - shown), '--kc-ring-empty': circumference } as CSSProperties}
        />
      )}
    </svg>
  );
}
