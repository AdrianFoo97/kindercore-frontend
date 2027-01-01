import type { CSSProperties } from 'react';
import { useDelayedFlag } from '../../hooks/useDelayedFlag.js';
import { STAFF, STAFF_RADIUS } from '../../components/common/staffTheme.js';
import { HERO_BODY, HERO_TEXT, HERO_WHO, RING, RING_R, RING_STROKE, heroFrame } from './heroLayout.js';
import StaffCoverColour from '../../components/common/StaffCoverColour.js';
import { COLOUR_HEIGHT, COVER_HEIGHT } from './CardCover.js';

// Staff Home → in the identity card's place while their career (or, with no name yet, who they are) is on its way (§5 "Inline states"): for a moment the
// empty card, then the ring's track and, beside it, two bars (the name, the rank) — no shimmer, no initial, never "Welcome back" or a
// "?" that then swaps. The height of the card it stands in for, so nothing below jumps when it arrives. Colour-neutral (the user,
// 2027-01-01): no violet or gold cover and no toys — the card's colour is decided by slower reads, so it never shows a guess.

/** How long a load may take before the placeholder shows (a fast load never flashes one). */
const LOADING_DELAY_MS = 250;
/** The card body's height with progress (the track 12 and the line 19, 16 and 10 apart). */
const BODY_HEIGHT = 57;

const bar = (width: string, height: number): CSSProperties => ({ display: 'block', width, height, borderRadius: STAFF_RADIUS.pill, background: STAFF.hairline });

export default function HeroLoading() {
  const shown = useDelayedFlag(true, LOADING_DELAY_MS);
  return (
    <section aria-label="Your profile" aria-busy="true" style={heroFrame(false)}>
      <div aria-hidden style={{ position: 'relative', height: COVER_HEIGHT }}>
        {shown && <StaffCoverColour height={COLOUR_HEIGHT} colour={STAFF.hairline} />}
      </div>
      <div style={HERO_WHO}>
        <span aria-hidden style={{ width: RING, height: RING, flexShrink: 0 }}>
          {shown && (
            <svg width={RING} height={RING}>
              <circle cx={RING / 2} cy={RING / 2} r={RING_R} fill={STAFF.card} stroke={STAFF.hairline} strokeWidth={RING_STROKE} />
            </svg>
          )}
        </span>
        <span aria-hidden style={{ ...HERO_TEXT(true), display: 'flex', flexDirection: 'column', gap: 12 }}>
          {shown && <><span style={bar('70%', 22)} /><span style={bar('50%', 14)} /></>}
        </span>
      </div>
      <div style={HERO_BODY}>
        <span aria-hidden style={{ display: 'block', minHeight: BODY_HEIGHT }} />
      </div>
    </section>
  );
}
