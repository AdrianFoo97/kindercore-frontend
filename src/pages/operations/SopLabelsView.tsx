import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faChevronLeft, faChevronRight, faEyeSlash, faMagnifyingGlass, faTag } from '@fortawesome/free-solid-svg-icons';
import StaffStateCard from '../../components/common/StaffStateCard.js';
import { STAFF } from '../../components/common/staffTheme.js';
import { NO_LABEL, type LabelSummary } from './sopLabels.js';

// How-To Guides → Labels: every label as a row ("Morning routine · 4 guides ›"),
// plus the guides with no label. It reuses the guide list's own row, icon,
// count and empty styles (passed in by the page), so both views look the same —
// the page owns the toolbar (search + sort) for both.

export interface ListLook {
  row: React.CSSProperties;
  icon: React.CSSProperties;
  title: React.CSSProperties;
  meta: React.CSSProperties;
  /** The "N items" line above the list; omit to hide it (teacher app). */
  count?: React.CSSProperties;
  empty: React.CSSProperties;
  chevronColor: string;
  /** The tile's fill and glyph colour in a category's colour; left out, the colour at 13 %. */
  tileTint?: (color: string) => React.CSSProperties;
  /** Space between the rows (10 when left out). */
  gap?: number;
  /** The staff app: an empty list is the shared state card. */
  staff?: boolean;
}

export function SopLabelsList({ labels, unlabelled, query, look, onOpen }: {
  /** Already searched + sorted. */
  labels: LabelSummary[];
  unlabelled: number;
  query: string;
  look: ListLook;
  onOpen: (labelId: string) => void;
}) {
  const searching = query.trim() !== '';
  // "No label" isn't a name you'd search for — only in the full list.
  const showUnlabelled = !searching && unlabelled > 0;
  const total = labels.length + (showUnlabelled ? 1 : 0);

  if (total === 0) {
    const text = searching ? `No categories match "${query.trim()}".` : 'No categories yet — give guides a category to group them here.';
    if (look.staff) return <StaffStateCard icon={searching ? faMagnifyingGlass : faTag} title={text} />;
    return (
      <div style={look.empty}>
        <p style={{ margin: 0, fontSize: 13, color: '#64748b' }}>
          {text}
        </p>
      </div>
    );
  }
  return (
    <>
      {/* Counts real categories; the "No category" row is named, so the count matches what is listed. */}
      {look.count && <div style={look.count}>{labels.length} {labels.length === 1 ? 'category' : 'categories'}{showUnlabelled && ', plus guides with no category'}</div>}
      <div role="list" style={{ display: 'flex', flexDirection: 'column', gap: look.gap ?? 10, marginTop: look.count ? 12 : 0 }}>
        {labels.map(l => <LabelRow key={l.id} label={l} look={look} onOpen={() => onOpen(l.id)} />)}
        {showUnlabelled && (
          <LabelRow label={{ id: NO_LABEL, name: 'No category', color: '#94a3b8', count: unlabelled }} look={look} muted onOpen={() => onOpen(NO_LABEL)} />
        )}
      </div>
    </>
  );
}

function LabelRow({ label: l, look, muted, onOpen }: { label: LabelSummary; look: ListLook; muted?: boolean; onOpen: () => void }) {
  return (
    <div role="listitem" className="sop-tpl-row" tabIndex={0} onClick={onOpen}
      onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onOpen(); } }}
      style={look.row}>
      {/* Same tile as a guide's icon, tinted with the label's own colour. */}
      <div style={{ ...look.icon, ...(look.tileTint ? look.tileTint(l.color) : { background: `${l.color}22`, color: l.color }), ...(muted ? { color: look.staff ? STAFF.dusk : '#64748b' } : null) }}>
        <FontAwesomeIcon icon={faTag} />
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <span style={{ ...look.title, color: muted ? (look.staff ? STAFF.dusk : '#64748b') : look.title.color }}>{l.name}</span>
        <div style={{ marginTop: 4 }}>
          <span style={look.meta}>
            {l.count} guide{l.count === 1 ? '' : 's'}
            {/* Guide managers see every category; only the exception says who sees it (ADR 0076). */}
            {l.hidden && <> · <FontAwesomeIcon icon={faEyeSlash} aria-hidden style={{ fontSize: 11 }} /> Hidden from staff</>}
          </span>
        </div>
      </div>
      <FontAwesomeIcon icon={faChevronRight} style={{ fontSize: 12, color: look.chevronColor, marginLeft: 4, flexShrink: 0 }} />
    </div>
  );
}

/** Above a label's guides: "‹ All labels", then the label's name (the list's own count line follows). */
export function SopLabelHeader({ name, color, onAllLabels }: { name: string; color: string; onAllLabels: () => void }) {
  return (
    <div style={{ marginBottom: 12 }}>
      <button type="button" onClick={onAllLabels} style={{
        display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: 32, padding: 0, border: 'none', background: 'none',
        color: 'var(--sop-accent)', fontSize: 13, fontWeight: 600, fontFamily: 'inherit', cursor: 'pointer',
      }}>
        <FontAwesomeIcon icon={faChevronLeft} style={{ fontSize: 11 }} /> All categories
      </button>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 4 }}>
        <span style={{ width: 10, height: 10, borderRadius: '50%', background: color, flexShrink: 0 }} />
        <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700, color: '#0f172a' }}>{name}</h2>
      </div>
    </div>
  );
}
