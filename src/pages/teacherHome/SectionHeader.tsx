import { STAFF_H2 } from '../../components/common/staffTheme.js';

// Teacher Home's section headings (user's mock-up, 2026-12-24): the title, 20 px / 800 plum, in sentence case — the staff
// app's section heading (STAFF_H2), 12 above its card so it sits closer to its card than to the one above.

/** A section's heading. `tabIndex -1`: focus can land on it from script (the news banner's × hands it to the next section). */
export function SectionHeader({ title, id }: { title: string; id?: string }) {
  return <h2 id={id} tabIndex={-1} style={STAFF_H2}>{title}</h2>;
}
