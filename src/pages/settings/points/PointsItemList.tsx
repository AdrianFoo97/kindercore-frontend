import type { ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import type { IconDefinition } from '@fortawesome/fontawesome-svg-core';
import { faPen, faPlus, faTrash } from '@fortawesome/free-solid-svg-icons';
import LoadingSpinner from '../../../components/common/LoadingSpinner.js';
import RowMenu from '../../../components/common/RowMenu.js';
import { useDelayedFlag } from '../../../hooks/useDelayedFlag.js';
import { useIsMobile } from '../../../hooks/useIsMobile.js';
import { SR_ONLY } from '../../../utils/srOnly.js';
import { listCard, listLinkBtn } from '../orderedList/orderedListStyles.js';
import { C, LIST_TITLE, editItemPath, filledBtn, newItemPath, tagPill, type PointsItemKind } from './pointsSettings.js';

// The page Settings → Earning rules and Settings → Rewards share: title and Add, then one card — a table on a desktop,
// rows on a phone. Each page says what its columns are; a row opens the item's form, its ⋯ edits or deletes it.

interface Item { id: string; label: string; active: boolean }
export interface PointsColumn<T> { label: string; width: number; right?: boolean; cell: (item: T) => ReactNode }

/** What this page needs of the list's query. */
interface ListQuery<T> { data: T[] | undefined; isPending: boolean; refetch: () => unknown }

interface Props<T extends Item> {
  kind: PointsItemKind;
  query: ListQuery<T>;
  icon: (item: T) => IconDefinition;
  description: (item: T) => string | null;
  /** Desktop, after the item itself. */
  columns: PointsColumn<T>[];
  /** Phone: what the columns say, as one line under the description. */
  facts: (item: T) => ReactNode;
  onDelete: (item: T) => void;
  /** A caveat above the card. */
  note?: ReactNode;
}

const NOUN: Record<PointsItemKind, { one: string; many: string }> = {
  rule: { one: 'rule', many: 'earning rules' },
  reward: { one: 'reward', many: 'rewards' },
};

export default function PointsItemList<T extends Item>(props: Props<T>) {
  const { kind, query, note } = props;
  const { isMobile } = useIsMobile();
  const add = `Add ${NOUN[kind].one}`;
  return (
    <div className="m-pad">
      <header style={{ display: 'flex', alignItems: isMobile ? 'center' : 'flex-start', justifyContent: 'space-between', gap: 16, marginBottom: isMobile ? 16 : 24 }}>
        {/* In a div of its own, so the row — not the frame's rule for a bare title — sets the space under it. On a phone the
            app's 16 px under every h1 still applies (main.tsx); the minus takes it back, so the title centres on the button. */}
        <div style={{ minWidth: 0, marginBottom: isMobile ? -16 : 0 }}><h1 style={{ marginBottom: 0 }}>{LIST_TITLE[kind]}</h1></div>
        <Link to={newItemPath(kind)} style={filledBtn(isMobile)}>
          <FontAwesomeIcon icon={faPlus} style={{ fontSize: 11 }} /> {add}
        </Link>
      </header>
      {note}
      {query.data?.length ? <Items {...props} items={query.data} isMobile={isMobile} /> : <NoItems kind={kind} query={query} add={add} isMobile={isMobile} />}
    </div>
  );
}

/** Nothing to list: still loading, failed, or really empty — each says so, never one standing in for another. */
function NoItems({ kind, query, add, isMobile }: { kind: PointsItemKind; query: ListQuery<unknown>; add: string; isMobile: boolean }) {
  const showSpinner = useDelayedFlag(query.isPending);
  const many = NOUN[kind].many;
  if (query.isPending) {
    return (
      <div aria-busy style={{ ...listCard, minHeight: 200, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        {showSpinner && <LoadingSpinner inline label={`Loading ${many}`} />}
      </div>
    );
  }
  const line: React.CSSProperties = { ...listCard, padding: 16, display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', fontSize: 13, color: C.text };
  if (!query.data) {
    return (
      <div style={line}>
        <span role="alert">Couldn’t load the {many}.</span>
        <button type="button" onClick={() => void query.refetch()} style={listLinkBtn(isMobile)}>Retry</button>
      </div>
    );
  }
  return (
    <div style={line}>
      No {many} yet.
      <Link to={newItemPath(kind)} style={{ ...listLinkBtn(isMobile), display: 'inline-flex', alignItems: 'center', textDecoration: 'none' }}>{add}</Link>
    </div>
  );
}

function Items<T extends Item>({ kind, items, icon, description, columns, facts, onDelete, isMobile }: Props<T> & { items: T[]; isMobile: boolean }) {
  const navigate = useNavigate();
  const open = (item: T) => navigate(editItemPath(kind, item.id));
  const menu = (item: T) => (
    <RowMenu label={`Actions for ${item.label}`} title={item.label} items={[
      { icon: faPen, label: 'Edit', onClick: () => open(item) },
      'separator',
      { icon: faTrash, label: 'Delete…', onClick: () => onDelete(item), danger: true },
    ]} />
  );
  const name = (item: T, size: number) => (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
      <Link to={editItemPath(kind, item.id)} onClick={e => e.stopPropagation()}
        style={{ fontSize: size, fontWeight: 600, color: item.active ? C.text : C.muted, textDecoration: 'none', overflowWrap: 'anywhere' }}>
        {item.label}
      </Link>
      {!item.active && <span style={tagPill(C.muted, C.greySoft)}>Inactive</span>}
    </div>
  );

  if (isMobile) {
    return (
      <ul style={{ ...listCard, listStyle: 'none', margin: 0, padding: 0 }}>
        {items.map((item, i) => (
          <li key={item.id} onClick={() => open(item)}
            style={{ display: 'flex', gap: 12, minHeight: 56, padding: '12px 4px 12px 16px', borderTop: i ? `1px solid ${C.line}` : 'none', cursor: 'pointer' }}>
            <IconTile icon={icon(item)} />
            <div style={{ flex: 1, minWidth: 0 }}>
              {name(item, 15)}
              {description(item) && <div style={{ ...twoLines, marginTop: 2, fontSize: 13, color: C.muted }}>{description(item)}</div>}
              <div style={{ marginTop: 4, fontSize: 13, color: C.body, fontVariantNumeric: 'tabular-nums' }}>{facts(item)}</div>
            </div>
            {menu(item)}
          </li>
        ))}
      </ul>
    );
  }
  return (
    <div style={listCard}>
      <style>{'.pts-item:hover { background: #f8fafc; } .pts-item a:hover { text-decoration: underline !important; }'}</style>
      <table style={{ width: '100%', borderCollapse: 'collapse', tableLayout: 'fixed' }}>
        <thead>
          <tr>
            <Head label={kind === 'rule' ? 'Rule' : 'Reward'} />
            {columns.map(c => <Head key={c.label} label={c.label} width={c.width} right={c.right} />)}
            <th style={{ width: 52, borderBottom: `1px solid ${C.border}` }}><span style={SR_ONLY}>Actions</span></th>
          </tr>
        </thead>
        <tbody>
          {items.map((item, i) => (
            <tr key={item.id} className="pts-item" onClick={() => open(item)} style={{ borderTop: i ? `1px solid ${C.line}` : 'none', cursor: 'pointer' }}>
              <td style={{ padding: '12px 16px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <IconTile icon={icon(item)} />
                  <div style={{ minWidth: 0 }}>
                    {name(item, 14)}
                    {description(item) && <div style={{ ...twoLines, marginTop: 2, fontSize: 12, color: C.muted }}>{description(item)}</div>}
                  </div>
                </div>
              </td>
              {columns.map(c => (
                <td key={c.label} style={{ padding: '12px 16px', textAlign: c.right ? 'right' : 'left', fontSize: 13, color: C.body, fontVariantNumeric: 'tabular-nums' }}>{c.cell(item)}</td>
              ))}
              <td style={{ padding: '0 12px 0 0', textAlign: 'right' }}>{menu(item)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Head({ label, width, right }: { label: string; width?: number; right?: boolean }) {
  return (
    <th scope="col" style={{ width, height: 36, padding: '0 16px', textAlign: right ? 'right' : 'left', fontSize: 12, fontWeight: 600, color: C.muted, borderBottom: `1px solid ${C.border}` }}>{label}</th>
  );
}

function IconTile({ icon }: { icon: IconDefinition }) {
  return (
    <span aria-hidden style={{ width: 36, height: 36, borderRadius: 8, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', background: C.accentSoft, color: C.accent, fontSize: 14 }}>
      <FontAwesomeIcon icon={icon} />
    </span>
  );
}

const twoLines: React.CSSProperties = { lineHeight: 1.4, overflow: 'hidden', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical' };
