import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faMagnifyingGlass } from '@fortawesome/free-solid-svg-icons';
import type { RequestColleague } from '../../api/points.js';
import FormModal from '../../components/common/FormModal.js';
import { matchesQuery, type SearchOption } from '../../components/common/SearchSelect.js';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import { colleagueOptions } from './requestForm.js';
import { NomineeAvatar } from './nominateUi.js';
import { RC } from './rewardsUi.js';

// Nominate → Who? → "Find a colleague" (UI-CONVENTIONS §5 "The form in two steps"): a full-height sheet on a phone, a
// 440 pop-up on desktop. A search box, then the colleagues in `colleagueOptions` order — Recent, then Everyone, those no
// one can approve for last and off. A tap or Return picks and closes. The list keeps the order it opened with.

/** Consecutive options with the same group. */
function runs(shown: SearchOption[]): { group: string; options: SearchOption[] }[] {
  const out: { group: string; options: SearchOption[] }[] = [];
  for (const o of shown) {
    const last = out[out.length - 1];
    if (last && last.group === (o.group ?? '')) last.options.push(o); else out.push({ group: o.group ?? '', options: [o] });
  }
  return out;
}

export default function FindColleagueSheet({ colleagues, recentIds, onPick, onClose }: {
  colleagues: RequestColleague[]; recentIds: string[]; onPick: (teacherId: string) => void; onClose: () => void;
}) {
  const { isMobile } = useIsMobile();
  const listId = useId();
  const box = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  // Held from the open: nothing moves under the finger while the recent list reloads.
  const [all] = useState<SearchOption[]>(() => colleagueOptions(colleagues, recentIds));
  const byId = new Map(colleagues.map(c => [c.teacherId, c]));
  const typed = query.trim();
  const shown = typed ? all.filter(o => matchesQuery(o, typed)) : all;
  const pickable = shown.filter(o => !o.disabled);
  const [active, setActive] = useState(0);
  const activeValue = pickable[Math.min(active, pickable.length - 1)]?.value ?? null;
  useEffect(() => { box.current?.focus(); }, []);
  useEffect(() => { setActive(0); }, [typed]);

  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive(i => Math.min(i + 1, pickable.length - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(i => Math.max(i - 1, 0)); }
    else if (e.key === 'Enter') { e.preventDefault(); if (activeValue) onPick(activeValue); }
  };
  useEffect(() => {
    if (activeValue) document.getElementById(`${listId}-${activeValue}`)?.scrollIntoView({ block: 'nearest' });
  }, [activeValue, listId]);

  // Recent / Everyone, each a named group, while nothing is typed (and only when there are groups).
  const grouped = !typed && shown.some(o => o.group);
  const row = (o: SearchOption) => {
    const c = byId.get(o.value);
    const on = o.value === activeValue;
    const sub = [o.hint, o.why].filter(Boolean).join(' · ');
    return (
      <li key={o.value} id={`${listId}-${o.value}`} role="option" aria-selected={on} aria-disabled={o.disabled || undefined}
        onClick={() => { if (!o.disabled) onPick(o.value); }}
        onMouseMove={() => { if (!o.disabled) setActive(pickable.findIndex(p => p.value === o.value)); }}
        style={{
          display: 'flex', alignItems: 'center', gap: 12, minHeight: 52, padding: '8px 8px', margin: '0 -8px', borderRadius: 10,
          background: on ? RC.accentSoft : 'transparent', cursor: o.disabled ? 'default' : 'pointer',
        }}>
        {c && <NomineeAvatar nominee={{ kind: 'colleague', colleague: c }} size={36} off={o.disabled} lazy />}
        <span style={{ flex: 1, minWidth: 0 }}>
          <span style={{ display: 'block', fontSize: 15, fontWeight: 600, color: o.disabled ? RC.muted : RC.heading }}>{o.label}</span>
          {sub && <span style={{ display: 'block', fontSize: 13, color: RC.muted }}>{sub}</span>}
        </span>
      </li>
    );
  };

  return (
    <FormModal title="Find a colleague" onClose={onClose} width={440} cancelLabel="Cancel" accent={RC.accent}>
      <div style={{ minHeight: isMobile ? 'calc(100dvh - 160px)' : 360, display: 'flex', flexDirection: 'column' }}>
        <div style={{ position: 'sticky', top: 0, zIndex: 1, background: '#fff', paddingBottom: 8 }}>
          <FontAwesomeIcon icon={faMagnifyingGlass} aria-hidden style={{ position: 'absolute', left: 14, top: 22, transform: 'translateY(-50%)', fontSize: 15, color: RC.muted, pointerEvents: 'none' }} />
          <input ref={box} type="search" value={query} onChange={e => setQuery(e.target.value)} onKeyDown={onKey}
            placeholder="Search by name" aria-label="Search by name" role="combobox" aria-expanded aria-controls={listId}
            aria-activedescendant={activeValue ? `${listId}-${activeValue}` : undefined} autoComplete="off"
            style={{
              width: '100%', height: 44, padding: '0 14px 0 40px', fontSize: isMobile ? 16 : 15, fontFamily: 'inherit', boxSizing: 'border-box',
              border: '1px solid #cbd5e1', borderRadius: 12, outline: 'none', color: RC.heading, background: '#fff',
            }} />
        </div>
        {shown.length === 0 ? (
          <p style={{ margin: '16px 0 0', fontSize: 15, color: RC.muted }}>No colleagues match.</p>
        ) : (
          <ul id={listId} role="listbox" aria-label="Colleagues" style={{ listStyle: 'none', margin: 0, padding: 0 }}>
            {grouped ? runs(shown).map((run, k) => (
              <li key={run.group} role="presentation">
                <ul role="group" aria-label={run.group} style={{ listStyle: 'none', margin: 0, padding: 0 }}>
                  <li role="presentation" aria-hidden style={{ padding: k ? '16px 0 4px' : '4px 0', fontSize: 12, fontWeight: 600, color: RC.muted }}>{run.group}</li>
                  {run.options.map(row)}
                </ul>
              </li>
            )) : shown.map(row)}
          </ul>
        )}
      </div>
    </FormModal>
  );
}
