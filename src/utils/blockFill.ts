// How a timetable block is filled — the one copy for the Planner week, the staff day grid and Next up (ADR 0017,
// BR-TCAT-18; UI-CONVENTIONS §2 "A task block never looks like a lesson"). A lesson is a light solid wash of its
// colour; a task is diagonal stripes of the same colour, so a green lunch break never looks like a green lesson even
// when they share a colour. Solid fills (no transparency), so hour lines don't show through. Pure, unit-tested.

const HEX = /^#[0-9a-f]{6}$/i;
/** A colour that isn't a 6-digit hex (shouldn't happen) gets the quiet default wash. */
const FALLBACK = '#f5f3ff';

/** `color` mixed with white: p = how much of the colour (0–100). */
const mix = (color: string, p: number) => `color-mix(in srgb, ${color} ${p}%, white)`;

/** A block's background: a lesson's light wash, or a task's stripes. */
export function blockFill(color: string, isTask: boolean): string {
  if (!HEX.test(color)) return FALLBACK;
  return isTask
    ? `repeating-linear-gradient(135deg, ${mix(color, 10)} 0 6px, ${mix(color, 24)} 6px 12px)`
    : mix(color, 16);
}

/** A narrow edge bar (e.g. Next up): solid for a lesson, diagonal dashes for a task. */
export function blockEdge(color: string, isTask: boolean): string {
  if (!HEX.test(color)) return FALLBACK;
  return isTask ? `repeating-linear-gradient(135deg, ${color} 0 4px, ${mix(color, 35)} 4px 8px)` : color;
}
