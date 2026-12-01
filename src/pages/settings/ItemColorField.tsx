import { sharedColorText } from '../../utils/freeColor.js';

// An item's colour (item-colours.md; UI-CONVENTIONS §4 "An item's colour"): set by the system, never a free picker or
// a colour code — a swatch, then "Change colour" (another unused colour, chosen by the caller). When another item in
// its colour group has the same colour, one quiet line says who; never red, never blocking (BR-COLOUR-10).
// Built here first (task categories); moves to components/common at its second use.

export default function ItemColorField({ color, onChange, sharedWith, isMobile }: {
  color: string;
  /** Pick another unused colour (the caller's colour helper decides which). */
  onChange: () => void;
  /** Names of the other items in the group with this colour. */
  sharedWith: string[];
  isMobile: boolean;
}) {
  const note = sharedColorText(sharedWith);
  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, minHeight: isMobile ? 44 : 36 }}>
        <span aria-hidden style={{ width: 24, height: 24, borderRadius: '50%', background: color, flexShrink: 0, boxShadow: 'inset 0 0 0 1px rgba(15,23,42,0.08)' }} />
        <button type="button" onClick={onChange}
          style={{ minHeight: isMobile ? 44 : 28, padding: '0 4px', border: 'none', borderRadius: 6, background: 'none', color: '#5a67d8', fontSize: 13, fontWeight: 600, fontFamily: 'inherit', cursor: 'pointer' }}>
          Change colour
        </button>
      </div>
      {note && <div style={{ marginTop: 4, fontSize: 12, color: '#64748b' }}>{note}</div>}
    </div>
  );
}
