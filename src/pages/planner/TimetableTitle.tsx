import { useEffect, useRef, useState } from 'react';
import { C } from './plannerStyle.js';

// Operations Planner → the open timetable's name as the page title, renamed in
// place (click it, type, Enter) like a document's name. A blank name is never
// saved — Escape or leaving it blank puts the old name back.

/** Longest name the server stores. */
const MAX_NAME = 191;

export default function TimetableTitle({ name, onRename }: { name: string | null; onRename: (name: string) => void }) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(name ?? '');
  const [hover, setHover] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => { if (!editing) setText(name ?? ''); }, [name, editing]);
  useEffect(() => { if (editing) input.current?.select(); }, [editing]);

  const base: React.CSSProperties = { margin: 0, fontSize: 18, fontWeight: 700, color: C.text, fontFamily: 'inherit', lineHeight: '28px', borderRadius: 6, padding: '0 6px', minWidth: 0, maxWidth: 420 };
  // Not saved yet: it gets a name with the first change.
  if (!name) return <h1 title="It gets a name when the first change is saved" style={{ ...base, fontStyle: 'italic', color: C.muted, border: '1px solid transparent' }}>New timetable</h1>;

  const finish = (save: boolean) => {
    setEditing(false);
    const next = text.trim();
    if (save && next && next !== name) onRename(next);
    else setText(name);
  };
  if (editing) {
    return (
      <input ref={input} aria-label="Timetable name" value={text} maxLength={MAX_NAME} onChange={e => setText(e.target.value)}
        onBlur={() => finish(true)} onKeyDown={e => { if (e.key === 'Enter') finish(true); if (e.key === 'Escape') finish(false); }}
        style={{ ...base, border: `1px solid ${C.primary}`, outline: 'none', background: '#fff', width: `${Math.max(12, text.length + 2)}ch` }} />
    );
  }
  return (
    <h1 style={{ margin: 0, minWidth: 0, display: 'flex' }}>
      <button type="button" onClick={() => setEditing(true)} title="Rename" onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}
        style={{ ...base, border: `1px solid ${hover ? C.border : 'transparent'}`, background: 'transparent', cursor: 'text', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', textAlign: 'left' }}>
        {name}
      </button>
    </h1>
  );
}
