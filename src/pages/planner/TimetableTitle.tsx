import { useEffect, useRef, useState } from 'react';
import { C } from './plannerStyle.js';

// Operations Planner → the open timetable's name, like a document's name in
// Google Docs: plain text until clicked — then a text box you type straight
// into (no box at rest or on hover). Enter or clicking away saves; Escape puts the old
// name back; a blank name is never saved. A new timetable (not saved yet) is
// named the same way — that saves it as a draft with that name.

/** Longest name the server stores. */
const MAX_NAME = 191;

export default function TimetableTitle({ name, onRename }: { name: string | null; onRename: (name: string) => void }) {
  const [text, setText] = useState(name ?? '');
  const [focused, setFocused] = useState(false);
  useEffect(() => { if (!focused) setText(name ?? ''); }, [name, focused]);

  /** Escape pressed: leaving the box puts the old name back instead of saving. */
  const cancelled = useRef(false);
  const leave = () => {
    setFocused(false);
    const next = text.trim();
    if (!cancelled.current && next && next !== name) onRename(next);
    else setText(name ?? '');
    cancelled.current = false;
  };
  return (
    <h1 style={{ margin: 0, minWidth: 0, display: 'flex' }}>
      {/* The box is exactly as wide as the name: a hidden copy of the text sizes the grid cell the input fills
          (sizing by character count left a gap after long names — most letters are narrower than one "ch"). */}
      <span style={{ display: 'inline-grid', minWidth: 0, maxWidth: 420 }}>
      <span aria-hidden style={{ ...textBox, gridArea: '1 / 1', visibility: 'hidden', whiteSpace: 'pre', overflow: 'hidden' }}>{text || 'New timetable'}</span>
      {/* bare-input: the app-wide input border (main.tsx) would otherwise box it even at rest. */}
      {/* size={1}: no built-in width of its own, so only the hidden copy sets the cell's width. */}
      <input className="bare-input" size={1} aria-label="Timetable name" title={name ? 'Rename' : 'Name it — saves it as a draft'} placeholder="New timetable" value={text} maxLength={MAX_NAME}
        onChange={e => setText(e.target.value)}
        onFocus={e => { setFocused(true); e.currentTarget.select(); }}
        onBlur={leave}
        onKeyDown={e => {
          if (e.key === 'Enter') e.currentTarget.blur();
          if (e.key === 'Escape') { cancelled.current = true; e.currentTarget.blur(); }
        }}
        style={{
          ...textBox, gridArea: '1 / 1', width: '100%', minWidth: 0,
          borderRadius: 6, color: C.text, background: focused ? '#fff' : 'transparent', cursor: 'text',
          textOverflow: 'ellipsis',
        }} />
      </span>
    </h1>
  );
}

/** What the input and its hidden sizing copy share, so the copy measures exactly what the input shows. */
const textBox: React.CSSProperties = {
  margin: 0, padding: '0 6px', border: '1px solid transparent', boxSizing: 'border-box',
  fontSize: 18, fontWeight: 700, lineHeight: '28px', fontFamily: 'inherit', letterSpacing: 'normal',
};
