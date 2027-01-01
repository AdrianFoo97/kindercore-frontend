// The staff app's soft cover (2026-12-31): a clear violet colour — gold on a High Performer's card — that melts into the
// white card below it with no line and no shadow. Home's identity card and My career's badge sit on it. Decoration only:
// the caller gives it a positioned parent and paints its content over it.

const COVER = { violet: '#D4C5FC', gold: '#FDE08A' } as const;

/** The S-curve was drawn for Home's 156 px cover; at any other height the same curve is scaled to fit. */
const DRAWN_HEIGHT = 156;
/** [opacity, px at the drawn height] — a gentle S-curve rather than a straight ramp, so no edge shows. */
const FADE_STOPS: ReadonlyArray<readonly [number, number]> = [
  [1, 0], [1, 16], [0.94, 32], [0.77, 52], [0.56, 72], [0.33, 92], [0.14, 116], [0.02, 140], [0, 156],
];

const stopColour = (opacity: number) => (opacity === 1 ? '#000' : opacity === 0 ? 'transparent' : `rgba(0,0,0,${String(opacity).replace(/^0/, '')})`);
const stopAt = (px: number, height: number) => {
  const scaled = Number(((px * height) / DRAWN_HEIGHT).toFixed(2));
  return scaled === 0 ? '0' : `${scaled}px`;
};

/** The colour's fade, as a mask: solid at the top, gone by `height`. */
export function coverFade(height: number): string {
  const stops = FADE_STOPS.map(([opacity, px]) => `${stopColour(opacity)} ${stopAt(px, height)}`);
  return `linear-gradient(180deg, ${stops.join(', ')})`;
}

/** `colour` overrides the violet / gold (the identity card's colour-neutral placeholder). Colour changes cross-fade. */
export default function StaffCoverColour({ height, gold = false, colour }: { height: number; gold?: boolean; colour?: string }) {
  const fade = coverFade(height);
  return (
    <div aria-hidden style={{
      position: 'absolute', top: 0, left: 0, right: 0, height,
      backgroundColor: colour ?? (gold ? COVER.gold : COVER.violet), maskImage: fade, WebkitMaskImage: fade,
      transition: 'background-color 300ms',
    }} />
  );
}
