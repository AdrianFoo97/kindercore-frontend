import { useEffect, useState } from 'react';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import { STAFF } from './staffTheme.js';

// iOS-style segmented control — one choice among closely related views of the
// same list (design guide: equal-width segments, ≤ 5 on iPhone, text only,
// selection only — never actions). For several filters on at once use toggle
// chips; for whole sections use the tab bar.
// The chosen segment sits on one white thumb that slides to the next choice (UI-CONVENTIONS §5 "SegmentedControl, a
// sliding thumb"): a CSS transition starts from where it is, so a second tap mid-slide turns it round; no overshoot;
// still on first paint; Reduce Motion makes it instant (main.tsx's global rule). The content below swaps at once.

const GAP = 2;
/** From five segments the side padding narrows, so five short labels fit at 320 px (the phone's limit is five). */
const NARROW_FROM = 5;
const THUMB_SLIDE = 'transform 240ms cubic-bezier(0.2, 0.8, 0.2, 1)';

/** The control's look. `staff`: the staff app's pill switch (a lilac track, a round white thumb, plum / dusk labels). */
export type SegmentedTone = 'default' | 'staff';
const TONES = {
  default: { track: '#eef0f4', trackRadius: 10, radius: 8, thumbShadow: '0 1px 3px rgba(15,23,42,0.12)', fontSize: 13, onWeight: 700, offWeight: 600, off: '#475569', countOff: '#64748b' },
  staff: { track: 'rgba(124,58,237,0.10)', trackRadius: 999, radius: 999, thumbShadow: '0 1px 3px rgba(46,16,101,0.12)', fontSize: 14, onWeight: 800, offWeight: 700, off: STAFF.dusk, countOff: STAFF.dusk },
} as const;

export interface Segment<K extends string> {
  key: K;
  label: string;
  /** Shown after the label, e.g. how many items are in that view. */
  count?: number;
  /** The name read out when the label is short-hand ("Q2 2025" for "Q2 ’25"). */
  srLabel?: string;
}

interface Props<K extends string> {
  segments: Segment<K>[];
  value: K;
  onChange: (key: K) => void;
  ariaLabel: string;
  /** The selected segment's text colour (the page accent); the `staff` tone's is always plum. */
  accent?: string;
  /** Admin screens keep the default; a staff page asks for `staff`. */
  tone?: SegmentedTone;
}

export default function SegmentedControl<K extends string>({ segments, value, onChange, ariaLabel, accent = '#0f172a', tone = 'default' }: Props<K>) {
  const look = TONES[tone];
  const chosen = tone === 'staff' ? STAFF.plum : accent;
  // 44 on a phone (the touch-target minimum); the desktop's compact 36 elsewhere.
  const { isMobile } = useIsMobile();
  // The thumb's first paint is where it belongs, not a slide in from the first segment.
  const [painted, setPainted] = useState(false);
  useEffect(() => setPainted(true), []);
  const n = segments.length;
  const at = segments.findIndex(s => s.key === value);
  return (
    <div role="tablist" aria-label={ariaLabel} style={{
      position: 'relative', display: 'grid', gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))`, gap: GAP,
      padding: GAP, borderRadius: look.trackRadius, background: look.track,
    }}>
      {at >= 0 && (
        <span aria-hidden data-thumb style={{
          position: 'absolute', top: GAP, bottom: GAP, left: GAP,
          width: `calc((100% - ${2 * GAP}px - ${(n - 1) * GAP}px) / ${n})`,
          transform: `translateX(calc(${at} * (100% + ${GAP}px)))`,
          background: '#fff', borderRadius: look.radius, boxShadow: look.thumbShadow,
          transition: painted ? THUMB_SLIDE : 'none',
        }} />
      )}
      {segments.map(s => {
        const on = s.key === value;
        return (
          <button key={s.key} type="button" role="tab" aria-selected={on} aria-label={s.srLabel} onClick={() => onChange(s.key)} className="tap kc-press-text" style={{
            minHeight: isMobile ? 44 : 36, padding: n >= NARROW_FROM ? '0 4px' : '0 8px', border: 'none', borderRadius: look.radius, fontFamily: 'inherit', fontSize: look.fontSize,
            fontWeight: on ? look.onWeight : look.offWeight, color: on ? chosen : look.off, background: 'transparent', position: 'relative', zIndex: 1,
            cursor: 'pointer',
            display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, minWidth: 0,
            WebkitTapHighlightColor: 'transparent', transition: 'color 150ms, opacity 100ms ease-out',
          }}>
            {/* .kc-bold-width (main.tsx) keeps room for the label's bold width when not chosen too, so choosing
                a segment never changes its width or cuts its label off. */}
            <span className="kc-bold-width" data-label={s.label} style={{ minWidth: 0 }}>
              <span style={{ gridArea: '1 / 1', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{s.label}</span>
            </span>
            {s.count !== undefined && (
              <span style={{ fontSize: 12, fontWeight: 700, color: on ? chosen : look.countOff, fontVariantNumeric: 'tabular-nums' }}>{s.count}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}
