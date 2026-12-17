import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCheck, faLock } from '@fortawesome/free-solid-svg-icons';
import type { Position } from '../../../types/index.js';
import { useIsMobile } from '../../../hooks/useIsMobile.js';
import { C } from './formTheme.js';

/** A rule about a position, said after its name — e.g. "Live on “X”". `locked`: it can't be ticked here (a ticked one
 *  can always be unticked); otherwise it can, and ticked it shows amber — it blocks a later step. */
export interface ChipNote { text: string; locked: boolean }

interface Props {
  positions: Position[];
  selected: string[];
  /** Omit for a read-only list of the selected positions. */
  onChange?: (ids: string[]) => void;
  ariaLabel: string;
  emptyText?: string;
  /** Only one can be chosen: picking another replaces it (e.g. who scores — one person, so marks never clash). */
  single?: boolean;
  /** By positionId: a rule that affects the chip (shown, never hidden). */
  notes?: Record<string, ChipNote>;
}

/** Positions as toggle chips — chosen ones carry a tick, not just a colour. */
export default function PositionChips({ positions, selected, onChange, ariaLabel, emptyText = 'No positions yet', single = false, notes }: Props) {
  const { isMobile } = useIsMobile();
  if (!onChange) {
    const names = positions.filter(p => selected.includes(p.positionId)).map(p => p.name);
    return <div style={{ fontSize: 14, color: names.length ? C.text : C.muted }}>{names.length ? names.join(', ') : emptyText}</div>;
  }
  const toggle = (id: string) => onChange(selected.includes(id) ? selected.filter(x => x !== id) : single ? [id] : [...selected, id]);
  return (
    <div role={single ? 'radiogroup' : 'group'} aria-label={ariaLabel} style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
      {positions.map(p => {
        const on = selected.includes(p.positionId);
        const note = notes?.[p.positionId];
        // Can't be ticked here — but a ticked one can always be unticked.
        const locked = !!note?.locked && !on;
        // Ticked although a rule stops a later step: amber, not the accent (and the step's problem says how to fix it).
        const warn = !!note && on;
        // Phone: no hover tooltip — the note gets its own line inside the chip, never cut off.
        const noteLine = isMobile && !!note;
        const look = locked
          ? { border: C.border, background: C.bg, color: C.muted }
          : warn ? { border: C.amber, background: C.amberSoft, color: C.amber }
            : on ? { border: C.primary, background: C.primarySoft, color: C.primary }
              : { border: C.borderStrong, background: '#fff', color: C.sub };
        return (
          <button
            key={p.positionId}
            type="button"
            {...(single ? { role: 'radio', 'aria-checked': on } : { 'aria-pressed': on })}
            aria-disabled={locked || undefined}
            title={note ? `${p.name} · ${note.text}` : undefined}
            onClick={() => { if (!locked) toggle(p.positionId); }}
            style={{
              display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: isMobile ? 44 : 32, padding: noteLine ? '8px 16px' : isMobile ? '0 16px' : '4px 12px',
              flexWrap: noteLine ? 'wrap' : undefined, textAlign: noteLine ? 'left' : undefined, rowGap: noteLine ? 2 : undefined,
              borderRadius: noteLine ? 16 : 999, maxWidth: '100%', fontSize: 13, fontWeight: on ? 600 : 500, fontFamily: 'inherit',
              cursor: locked ? 'default' : 'pointer', border: `1px solid ${look.border}`, background: look.background, color: look.color,
            }}
          >
            {on && <FontAwesomeIcon icon={faCheck} style={{ fontSize: 11 }} />}
            {locked && <FontAwesomeIcon icon={faLock} style={{ fontSize: 10, color: '#94a3b8' }} />}
            <span style={{ whiteSpace: 'nowrap' }}>{p.name}</span>
            {note && (
              <span style={noteLine
                ? { flexBasis: '100%', paddingLeft: on || locked ? 17 : 0, whiteSpace: 'normal', fontSize: 12, fontWeight: 400, color: warn ? C.amber : C.muted }
                : { minWidth: 0, maxWidth: 220, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontSize: 12, fontWeight: 400, color: warn ? C.amber : C.muted }}>
                {noteLine ? note.text : `· ${note.text}`}
              </span>
            )}
          </button>
        );
      })}
      {positions.length === 0 && <span style={{ fontSize: 13, color: C.muted }}>{emptyText}</span>}
    </div>
  );
}
