import type { ReactNode } from 'react';
import { STAFF, STAFF_RADIUS, STAFF_STATUS, type StaffStatusTone } from './staffTheme.js';

// Where a staff row stands, with step dots where there are real steps: "●●○ Parent informed" — three 8 px dots, then the
// status word in the tone's colour (the word always says it; colour is never the only signal). Step 0 is a stop
// (Withdrawn, Not buying): no dots, the word in dusk.

export type StaffStep = 0 | 1 | 2 | 3;
const STEPS = [1, 2, 3] as const;
const DOT = 8;

export function StaffStatusLine({ step, tone, label, children }: {
  step: StaffStep; tone: StaffStatusTone; label: string;
  /** After the word, 8 apart — e.g. Facilities' Urgent pill. */
  children?: ReactNode;
}) {
  const colour = step === 0 ? STAFF.dusk : STAFF_STATUS[tone].fg;
  return (
    <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
      {step > 0 && (
        <span aria-hidden style={{ display: 'inline-flex', gap: 4 }}>
          {STEPS.map(n => (
            <span key={n} style={{ width: DOT, height: DOT, borderRadius: STAFF_RADIUS.pill, background: n <= step ? colour : STAFF.track }} />
          ))}
        </span>
      )}
      <span style={{ fontSize: 13, fontWeight: 700, color: colour, lineHeight: 1.35 }}>{label}</span>
      {children}
    </div>
  );
}

export default StaffStatusLine;
