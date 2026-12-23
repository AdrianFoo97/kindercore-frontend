import { useEffect, useRef } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faChevronDown, faChevronLeft, faChevronRight } from '@fortawesome/free-solid-svg-icons';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import { stepOption } from './keepOpen.js';
import { C } from './plannerStyle.js';

// The Planner's edit pop-ups (Details → Classes / Subjects / Teachers / Tasks): the item being edited IS the title —
// its name with a ▾ that hugs the name (the real select lies invisibly over both, so a click anywhere on it opens the
// system list and the keyboard works as usual), then ‹ › to step to the previous / next item in the picker's order.
// While the form has changes it's locked and reads as plain text, with "Unsaved changes · Discard" beside it (desktop —
// the header never changes height) or under it (phone). A "New …" pop-up has a plain title instead (UI-CONVENTIONS §4).

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const STEP_HOVER = '@media (hover: hover) { .kc-title-step:not(:disabled):hover { background: #f1f5f9; } }';

export default function TitlePicker({ noun, value, options, onPick, locked, onDiscard, saving = false }: {
  /** e.g. "task", "teacher". */
  noun: string;
  value: string;
  options: { id: string; name: string }[];
  onPick: (id: string) => void;
  /** Switching waits (unsaved changes, or a delete being checked). */
  locked: boolean;
  /** The form has unsaved changes: "Unsaved changes · Discard" shows, and Discard puts the saved values back. */
  onDiscard?: () => void;
  /** A save is running: Discard waits (the save's answer must land on the draft it sent). */
  saving?: boolean;
}) {
  const { isMobile } = useIsMobile();
  const name = options.find(o => o.id === value)?.name ?? '';
  const prev = stepOption(options, value, -1);
  const next = stepOption(options, value, 1);
  const select = useRef<HTMLSelectElement>(null);
  const arrows = useRef<{ prev: HTMLButtonElement | null; next: HTMLButtonElement | null }>({ prev: null, next: null });

  // Discard removes itself: focus goes on to the picker once it's unlocked, never to the page.
  const refocusPicker = useRef(false);
  useEffect(() => {
    if (locked || !refocusPicker.current) return;
    refocusPicker.current = false;
    select.current?.focus();
  }, [locked]);
  // An arrow that reaches an end turns off: focus moves to the other one, so the keyboard isn't dropped.
  const stepped = useRef<'prev' | 'next' | null>(null);
  useEffect(() => {
    const dir = stepped.current;
    if (!dir) return;
    stepped.current = null;
    const same = arrows.current[dir];
    const other = arrows.current[dir === 'prev' ? 'next' : 'prev'];
    (same && !same.disabled ? same : other)?.focus();
  }, [value]);

  const box = isMobile ? 44 : 28;
  const arrow = (dir: 'prev' | 'next') => {
    const to = dir === 'prev' ? prev : next;
    const off = locked || !to;
    const text = `${dir === 'prev' ? 'Previous' : 'Next'} ${noun}`;
    return (
      <button type="button" className="kc-title-step" ref={el => { arrows.current[dir] = el; }} aria-label={text} title={text} disabled={off}
        onClick={() => { if (!to) return; stepped.current = dir; onPick(to.id); }}
        style={{ width: box, height: box, flexShrink: 0, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', padding: 0, border: 'none', borderRadius: 6, background: 'none', color: off ? '#94a3b8' : '#64748b', cursor: off ? 'default' : 'pointer' }}>
        <FontAwesomeIcon icon={dir === 'prev' ? faChevronLeft : faChevronRight} style={{ fontSize: 12 }} />
      </button>
    );
  };
  const unsavedNote = locked && onDiscard && (
    <span style={{ display: isMobile ? 'flex' : 'inline-flex', alignItems: 'center', fontSize: 12, color: '#64748b', whiteSpace: 'nowrap', ...(isMobile ? {} : { marginLeft: 12 }) }}>
      Unsaved changes ·
      <button type="button" disabled={saving} onClick={() => { refocusPicker.current = true; onDiscard(); }}
        style={{ minHeight: isMobile ? 44 : 28, padding: '0 4px', border: 'none', background: 'none', color: saving ? '#64748b' : C.primary, fontSize: 12, fontWeight: 600, fontFamily: 'inherit', cursor: saving ? 'default' : 'pointer' }}>Discard</button>
    </span>
  );
  return (
    <div style={{ display: isMobile ? 'block' : 'flex', alignItems: 'center', minWidth: 0 }}>
      <style>{STEP_HOVER}</style>
      <div style={{ display: 'flex', alignItems: 'center', gap: 4, minWidth: 0 }}>
        <span className={locked ? undefined : 'frame frame-quiet'}
          style={{ position: 'relative', display: 'inline-flex', alignItems: 'center', gap: 6, maxWidth: '100%', minWidth: 0, height: isMobile ? 44 : 32, margin: '0 0 0 -8px', padding: '0 8px', border: '1px solid transparent', borderRadius: 6, boxSizing: 'border-box' }}>
          <span style={{ fontSize: 16, fontWeight: 700, color: '#0f172a', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{name}</span>
          {!locked && <FontAwesomeIcon icon={faChevronDown} aria-hidden style={{ fontSize: 11, color: '#64748b', flexShrink: 0 }} />}
          {/* fontSize 16: iOS zooms into a focused field under 16 px. */}
          <select ref={select} className="in-frame" aria-label={cap(noun)} value={value} disabled={locked} onChange={e => onPick(e.target.value)}
            style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', margin: 0, opacity: 0, appearance: 'none', WebkitAppearance: 'none', fontSize: 16, cursor: locked ? 'default' : 'pointer' }}>
            {options.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}
          </select>
        </span>
        {arrow('prev')}
        {arrow('next')}
      </div>
      {unsavedNote}
    </div>
  );
}
