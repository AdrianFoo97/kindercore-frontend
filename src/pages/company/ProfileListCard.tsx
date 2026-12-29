import { useId, useRef, useState } from 'react';
import type { IconDefinition } from '@fortawesome/fontawesome-svg-core';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faGripVertical, faPen, faPlus, faTrashCan } from '@fortawesome/free-solid-svg-icons';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import { IconTile, secondaryButton, st } from './companyParts.js';

// The Mission and Core values cards (UI-CONVENTIONS §5 "Settings → Company" → The two cards): a header with the title, the
// count and the Add button, then a row per item — grip (desktop drag), the icon tile, the text, pencil and bin. Someone who
// can't change them sees the rows alone.

export interface ProfileRow {
  key: string;
  /** Who the buttons are for: "Kindness", "Teachers", "mission 2". */
  name: string;
  tile: { icon: IconDefinition; background: string; color: string };
  content: React.ReactNode;
}

const CSS = `
  @media (hover: hover) { .company-row-btn:not([aria-disabled]):hover { background: #f1f5f9 !important; } .company-add:not([aria-disabled]):hover { background: #f8fafc !important; } }
  .company-row-btn:focus-visible, .company-add:focus-visible { outline: 2px solid #5a67d8; outline-offset: 2px; }
`;

export default function ProfileListCard({ title, count, countLabel, rows, empty, canEdit, add, busy = false, onEdit, onDelete, onMove }: {
  title: string;
  count: number;
  /** "3 missions" — the badge as read out. */
  countLabel: string;
  rows: ProfileRow[];
  /** "No missions yet." */
  empty: string;
  canEdit: boolean;
  /** The Add button; `off` says why it can't add more (shown beside the badge and as its title). */
  add: { label: string; onClick: () => void; off?: string | null };
  /**
   * A new order is being saved: until it's stored, nothing else changes the list (a second change would be sent against a
   * list the server hasn't got yet). Shown busy, not hidden.
   */
  busy?: boolean;
  onEdit: (index: number) => void;
  onDelete: (index: number) => void;
  /** A drag on a desktop moved an item. */
  onMove: (from: number, to: number) => void;
}) {
  const { isMobile } = useIsMobile();
  const dragFrom = useRef<number | null>(null);
  const [over, setOver] = useState<number | null>(null);
  const offId = useId();
  const showGrip = canEdit && !isMobile && rows.length > 1;
  const canDrag = showGrip && !busy;
  /** A refusal that lasts (Add at the limit) or a moment's wait (busy): stays in the Tab order, a click does nothing. */
  const addOff = !!add.off || busy;
  const target = isMobile ? 44 : 28;

  const drop = (to: number) => {
    const from = dragFrom.current;
    dragFrom.current = null; setOver(null);
    if (from !== null && from !== to) onMove(from, to);
  };

  return (
    <section style={{ ...st.card, minWidth: 0 }} aria-label={title}>
      <style>{CSS}</style>
      <div style={{ ...st.cardHeader, display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', padding: isMobile ? '12px 16px' : '16px 24px' }}>
        <h2 style={st.cardTitle}>{title}</h2>
        <span aria-label={countLabel} style={{
          fontSize: 12, fontWeight: 600, color: '#475569', background: '#f1f5f9', borderRadius: 999, padding: '0 8px', lineHeight: '20px',
          fontVariantNumeric: 'tabular-nums',
        }}>{count}</span>
        {canEdit && add.off && <span id={offId} style={{ fontSize: 12, color: '#64748b' }}>{add.off}</span>}
        {canEdit && (
          <button type="button" className="company-add" onClick={() => { if (!addOff) add.onClick(); }} aria-disabled={addOff || undefined}
            aria-describedby={add.off ? offId : undefined} title={add.off ?? undefined}
            style={{ ...secondaryButton(isMobile, addOff), marginLeft: 'auto' }}>
            <FontAwesomeIcon icon={faPlus} aria-hidden style={{ fontSize: 11 }} />{add.label}
          </button>
        )}
      </div>
      {rows.length === 0 ? (
        <p style={{ margin: 0, padding: 24, fontSize: 13, color: '#64748b' }}>{empty}</p>
      ) : (
        <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
          {rows.map((row, i) => (
            <li key={row.key} draggable={canDrag}
              onDragStart={canDrag ? () => { dragFrom.current = i; } : undefined}
              onDragOver={canDrag ? e => { e.preventDefault(); setOver(i); } : undefined}
              onDragLeave={canDrag ? () => setOver(null) : undefined}
              onDrop={canDrag ? () => drop(i) : undefined}
              onDragEnd={canDrag ? () => { dragFrom.current = null; setOver(null); } : undefined}
              style={{
                display: 'flex', alignItems: 'flex-start', gap: 12, padding: isMobile ? '12px 16px' : '12px 24px',
                borderTop: i ? '1px solid #f1f5f9' : 'none', background: over === i ? '#eef2ff' : '#fff',
                boxShadow: over === i ? 'inset 0 0 0 1px #5a67d8' : 'none',
              }}>
              {showGrip && (
                <FontAwesomeIcon icon={faGripVertical} aria-hidden style={{ fontSize: 12, color: busy ? '#cbd5e1' : '#94a3b8', cursor: busy ? 'default' : 'grab', width: 12, flexShrink: 0, marginTop: 10 }} />
              )}
              <IconTile {...row.tile} />
              <div style={{ flex: 1, minWidth: 0, alignSelf: 'center', overflowWrap: 'anywhere' }}>{row.content}</div>
              {canEdit && (
                <div style={{ display: 'flex', gap: 4, flexShrink: 0, marginTop: isMobile ? -6 : 2 }}>
                  <button type="button" className="company-row-btn" onClick={() => { if (!busy) onEdit(i); }} aria-disabled={busy || undefined}
                    title={`Edit ${row.name}`} aria-label={`Edit ${row.name}`}
                    style={rowButton(target, busy)}><FontAwesomeIcon icon={faPen} aria-hidden /></button>
                  <button type="button" className="company-row-btn" onClick={() => { if (!busy) onDelete(i); }} aria-disabled={busy || undefined}
                    title={`Delete ${row.name}`} aria-label={`Delete ${row.name}`}
                    style={rowButton(target, busy)}><FontAwesomeIcon icon={faTrashCan} aria-hidden /></button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

const rowButton = (size: number, off: boolean): React.CSSProperties => ({
  width: size, height: size, padding: 0, border: 'none', borderRadius: 6, background: 'none', color: off ? '#cbd5e1' : '#64748b', fontSize: 12,
  cursor: off ? 'default' : 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
});

/** The Chinese line under its English: 12 `#64748b`, read as Chinese. */
export function ZhLine({ children }: { children: React.ReactNode }) {
  return <div lang="zh" style={{ fontSize: 12, color: '#64748b', marginTop: 2, lineHeight: 1.45 }}>{children}</div>;
}
