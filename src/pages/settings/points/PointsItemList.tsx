import { Fragment, useRef, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import type { IconDefinition } from '@fortawesome/fontawesome-svg-core';
import { faCircleInfo, faPen, faPlus, faTrash } from '@fortawesome/free-solid-svg-icons';
import LoadingSpinner from '../../../components/common/LoadingSpinner.js';
import RowMenu, { type RowMenuEntry } from '../../../components/common/RowMenu.js';
import RowSwitch from '../../../components/common/RowSwitch.js';
import { useDelayedFlag } from '../../../hooks/useDelayedFlag.js';
import { useIsMobile } from '../../../hooks/useIsMobile.js';
import { onFirst } from '../../../utils/pointsOrder.js';
import { SR_ONLY } from '../../../utils/srOnly.js';
import SettingsNote from '../SettingsNote.js';
import { listCard, listLinkBtn } from '../orderedList/orderedListStyles.js';
import { C, LIST_TITLE, NOUN, editItemPath, filledBtn, newItemPath, type PointsItem, type PointsItemKind } from './pointsSettings.js';
import { useChangePointsItem, type RowChange } from './useChangePointsItem.js';
import { useDeletePointsItem } from './useDeletePointsItem.js';

// The page Settings → Earning rules and Settings → Rewards share: title and Add, then one card — a table on a wide screen,
// rows on a narrower one. Each page says what its columns and facts are. A row opens the item's form; its switch and its ⋯
// change one thing without opening it (points-rewards.md §6.16).

/** Below this the columns would squeeze the names, so it's rows. */
const TABLE_FROM = 1200;

export interface PointsColumn<T> { label: string; width: number; right?: boolean; cell: (item: T) => ReactNode }
export type ChangeItem = (item: PointsItem, patch: RowChange, words: { done?: string; failed: string }) => void;

/** What this page needs of the list's query. */
interface ListQuery<T> { data: T[] | undefined; isPending: boolean; isFetching: boolean; refetch: () => unknown }

interface Props<T extends PointsItem> {
  kind: PointsItemKind;
  query: ListQuery<T>;
  /** The order staff see; here what is on comes first (BR-PTS-216). */
  staffOrder: (a: T, b: T) => number;
  icon: (item: T) => IconDefinition;
  description: (item: T) => string | null;
  /** Rows and table: a line right under the name (a rule's Chinese name). */
  subName?: (item: T) => ReactNode;
  /** Table: after the item itself, before On. */
  columns: PointsColumn<T>[];
  /** Rows: what the columns say, as one line under the description. */
  facts: (item: T) => ReactNode[];
  /** Rows: a line of its own under the facts. */
  extraLine?: (item: T) => ReactNode;
  /** Rows and table: a quiet line, the last under the name ("Staff can request it"). */
  lastLine?: (item: T) => ReactNode;
  /** While it's off: what is still owed or stuck. */
  waiting?: (item: T) => string | null;
  /** Between Edit and Delete in the ⋯ menu. `busy`: a change to this row is still being saved, so it can't take another. */
  menuItems?: (item: T, change: ChangeItem, busy: boolean) => RowMenuEntry[];
  /** A caveat above the card — never one a switch here can bring up, as it would move the rows under the pointer. */
  note?: ReactNode;
  /** Said under the card while every one is off: what that means for staff. */
  allOffNote: string;
}

export default function PointsItemList<T extends PointsItem>(props: Props<T>) {
  const { kind, query, note, allOffNote } = props;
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
      {query.data?.length ? <Items {...props} items={query.data} /> : <NoItems kind={kind} query={query} add={add} isMobile={isMobile} />}
      {/* Always there, so a screen reader hears it when the last switch goes off. */}
      <div role="status">{!!query.data?.length && query.data.every(i => !i.active) && <div style={{ marginTop: 24 }}><SettingsNote>{allOffNote}</SettingsNote></div>}</div>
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

/**
 * What is on first, then what is off, each in the order staff see — decided by the first up-to-date list after the page
 * opens, or by the first change made here, and then kept: a row never moves under the pointer (BR-PTS-216).
 */
function useSettledOrder<T extends PointsItem>(items: T[], upToDate: boolean, staffOrder: (a: T, b: T) => number) {
  const order = useRef<{ ids: string[]; settled: boolean }>({ ids: [], settled: false });
  if (!order.current.settled) {
    const sorted = [...items].sort(onFirst(staffOrder));
    order.current = { ids: sorted.map(i => i.id), settled: upToDate };
  }
  const place = (item: T) => { const at = order.current.ids.indexOf(item.id); return at < 0 ? Infinity : at; };
  // Ones added elsewhere since go last, in the order they came.
  const inOrder = items.map((item, i) => ({ item, i, at: place(item) })).sort((a, b) => (a.at === b.at ? a.i - b.i : a.at - b.at)).map(x => x.item);
  return { inOrder, settle: () => { order.current.settled = true; } };
}

function Items<T extends PointsItem>({ kind, query, items, staffOrder, icon, description, subName, columns, facts, extraLine, lastLine, waiting, menuItems }: Props<T> & { items: T[] }) {
  const navigate = useNavigate();
  const { isMobile, width } = useIsMobile();
  const { busy, change: save } = useChangePointsItem(kind);
  const { checking, askDelete } = useDeletePointsItem(kind);
  const { inOrder, settle } = useSettledOrder(items, !query.isFetching, staffOrder);
  const change: ChangeItem = (item, patch, words) => { settle(); void save(item, patch, words); };

  const open = (item: T) => navigate(editItemPath(kind, item.id));
  const onOff = (item: T) => (
    <RowSwitch on={item.active} label={item.label} busy={busy.has(item.id)}
      onChange={active => change(item, { active }, { failed: `Couldn’t switch ${active ? 'on' : 'off'} ${item.label}.` })} />
  );
  // Its name may be gone: a refresh during the check can take it off the list.
  const checkedName = items.find(i => i.id === checking)?.label;
  const checkingLabel = checkedName ? `Checking ${checkedName}…` : 'Checking…';
  const menu = (item: T) => {
    const more = menuItems?.(item, change, busy.has(item.id)) ?? [];
    return (
      <RowMenu busy={checking === item.id} label={checking === item.id ? checkingLabel : `Actions for ${item.label}`} title={item.label} items={[
        { icon: faPen, label: 'Edit', onClick: () => open(item) },
        'separator',
        ...more, ...(more.length ? ['separator' as const] : []),
        { icon: faTrash, label: 'Delete…', danger: true, disabledReason: checking ? checkingLabel : null,
          onClick: () => { settle(); void askDelete(item); } },
      ]} />
    );
  };
  const name = (item: T, size: number) => (
    <Link to={editItemPath(kind, item.id)} onClick={e => e.stopPropagation()}
      style={{ fontSize: size, fontWeight: 600, color: item.active ? C.text : C.muted, textDecoration: 'none', overflowWrap: 'anywhere' }}>
      {item.label}
    </Link>
  );
  const owed = (item: T) => {
    const text = item.active ? null : waiting?.(item);
    // Always there, so a screen reader hears it when the switch makes it appear.
    return (
      <div role="status" style={text ? { marginTop: 4, fontSize: 12, lineHeight: 1.4, color: C.body } : undefined}>
        {text && <><FontAwesomeIcon icon={faCircleInfo} style={{ fontSize: 12, marginRight: 4 }} />{text}</>}
      </div>
    );
  };

  if (width < TABLE_FROM) {
    return (
      <ul style={{ ...listCard, listStyle: 'none', margin: 0, padding: 0 }}>
        <style>{HOVER}</style>
        {inOrder.map((item, i) => (
          <li key={item.id} className="pts-item" onClick={() => open(item)}
            style={{ padding: '12px 4px 12px 16px', borderTop: i ? `1px solid ${C.line}` : 'none', cursor: 'pointer' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', columnGap: 12 }}>
              <IconTile icon={icon(item)} />
              <div style={{ flex: '1 1 8em', minWidth: 0, lineHeight: 1.4 }}>{name(item, 15)}{subName?.(item)}</div>
              {/* Wider than a phone the ⋯ is small, with a 44 px touch area around it: kept off the switch. */}
              <div style={{ display: 'flex', alignItems: 'center', gap: isMobile ? 0 : 8, flexShrink: 0, marginLeft: 'auto', marginRight: isMobile ? 0 : 8 }}>{onOff(item)}{menu(item)}</div>
            </div>
            <div style={{ paddingLeft: 48, paddingRight: 12 }}>
              {description(item) && <div style={{ ...twoLines, fontSize: 13, color: C.muted }}>{description(item)}</div>}
              <div style={{ marginTop: description(item) ? 4 : 0, fontSize: 13, lineHeight: 1.4, color: C.body, fontVariantNumeric: 'tabular-nums' }}><Facts facts={facts(item)} /></div>
              {extraLine?.(item)}
              {owed(item)}
              {lastLine?.(item)}
            </div>
          </li>
        ))}
      </ul>
    );
  }
  return (
    <div style={listCard}>
      <style>{HOVER}</style>
      <table style={{ width: '100%', borderCollapse: 'collapse', tableLayout: 'fixed' }}>
        <thead>
          <tr>
            <Head label={kind === 'rule' ? 'Rule' : 'Reward'} />
            {columns.map(c => <Head key={c.label} label={c.label} width={c.width} right={c.right} />)}
            <Head label="On" width={64} />
            <th style={{ width: 52, borderBottom: `1px solid ${C.border}` }}><span style={SR_ONLY}>Actions</span></th>
          </tr>
        </thead>
        <tbody>
          {inOrder.map((item, i) => (
            <tr key={item.id} className="pts-item" onClick={() => open(item)} style={{ borderTop: i ? `1px solid ${C.line}` : 'none', cursor: 'pointer' }}>
              <td style={{ padding: '12px 16px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <IconTile icon={icon(item)} />
                  <div style={{ minWidth: 0 }}>
                    {name(item, 14)}
                    {subName?.(item)}
                    {description(item) && <div style={{ ...twoLines, marginTop: 2, fontSize: 12, color: C.muted }}>{description(item)}</div>}
                    {owed(item)}
                    {lastLine?.(item)}
                  </div>
                </div>
              </td>
              {columns.map(c => (
                <td key={c.label} style={{ padding: '12px 16px', textAlign: c.right ? 'right' : 'left', fontSize: 13, color: C.body, fontVariantNumeric: 'tabular-nums', overflowWrap: 'anywhere' }}>{c.cell(item)}</td>
              ))}
              <td style={{ padding: '0 8px 0 12px' }}>{onOff(item)}</td>
              <td style={{ padding: '0 12px 0 0', textAlign: 'right' }}>{menu(item)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** "100 pts · RM 15.50 · Limited": a line breaks between facts, never inside one, and the dot stays with the one before. */
function Facts({ facts }: { facts: ReactNode[] }) {
  return <>{facts.map((fact, i) => <Fragment key={i}><span style={{ whiteSpace: 'nowrap' }}>{fact}{i < facts.length - 1 && ' ·'}</span>{' '}</Fragment>)}</>;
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

const HOVER = '@media (hover: hover) { .pts-item:hover { background: #f8fafc; } .pts-item a:hover { text-decoration: underline !important; } }';
const twoLines: React.CSSProperties = { lineHeight: 1.4, overflow: 'hidden', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical' };
