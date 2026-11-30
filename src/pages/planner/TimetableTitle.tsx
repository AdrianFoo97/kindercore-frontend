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
      <input aria-label="Timetable name" title={name ? 'Rename' : 'Name it — saves it as a draft'} placeholder="New timetable" value={text} maxLength={MAX_NAME}
        onChange={e => setText(e.target.value)}
        onFocus={e => { setFocused(true); e.currentTarget.select(); }}
        onBlur={leave}
        onKeyDown={e => {
          if (e.key === 'Enter') e.currentTarget.blur();
          if (e.key === 'Escape') { cancelled.current = true; e.currentTarget.blur(); }
        }}
        style={{
          margin: 0, minWidth: 0, maxWidth: 420, width: `${Math.max(12, (text || 'New timetable').length + 2)}ch`,
          padding: '0 6px', borderRadius: 6, fontSize: 18, fontWeight: 700, lineHeight: '28px', fontFamily: 'inherit', color: C.text,
          border: `1px solid ${focused ? C.primary : 'transparent'}`, background: focused ? '#fff' : 'transparent', outline: 'none', cursor: 'text',
          textOverflow: 'ellipsis',
        }} />
    </h1>
  );
}
