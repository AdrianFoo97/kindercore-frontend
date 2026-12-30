import type { CSSProperties, ReactNode } from 'react';

/** A step's detail as its lines: trimmed, blank lines dropped. */
export const detailLinesOf = (detail: string | null | undefined): string[] =>
  (detail ?? '').split('\n').map(l => l.trim()).filter(Boolean);

/**
 * A step's detail lines. A line becomes a bullet only if it was typed as one ("- …") — plain multi-line text (a short
 * paragraph split for readability) stays prose. Consecutive "-" lines group into one list; everything else is its own
 * line, in order. `look.item` styles every bullet after a list's first (e.g. the gap between them).
 */
export function renderDetailLines(lines: string[], look: { list: CSSProperties; para: CSSProperties; item?: CSSProperties }): ReactNode[] {
  const blocks: ReactNode[] = [];
  let bullets: string[] = [];
  const flushBullets = () => {
    if (bullets.length === 0) return;
    blocks.push(
      <ul key={`ul-${blocks.length}`} style={look.list}>
        {bullets.map((line, i) => <li key={i} style={i > 0 ? look.item : undefined}>{line}</li>)}
      </ul>,
    );
    bullets = [];
  };
  lines.forEach(line => {
    const m = /^-\s*(.*)$/.exec(line);
    if (m) {
      bullets.push(m[1]);
    } else {
      flushBullets();
      blocks.push(<p key={`p-${blocks.length}`} style={look.para}>{line}</p>);
    }
  });
  flushBullets();
  return blocks;
}
