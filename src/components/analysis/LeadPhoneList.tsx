import React from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faChevronRight } from '@fortawesome/free-solid-svg-icons';

// The phone form of the analysis pages' leads table (UI-CONVENTIONS §5, the Staff points phone row):
// one row per lead, grouped under enrolment-year bands, each row opening the lead like the table's row.

export interface LeadPhoneRow {
  id: number | string;
  enrolmentYear: number;
  name: string;
  /** The outcome / status pill shown right of the name. */
  badge: React.ReactNode;
  /** Joined with " · "; missing parts are skipped. */
  meta: (string | number | null | undefined)[];
  /** Optional third line, e.g. the lead's remarks. */
  note?: string | null;
  onOpen: () => void;
}

const TEXT = '#0f172a';
const MUTED = '#64748b';
const FAINT = '#94a3b8';
const HAIRLINE = '1px solid #e2e8f0';

/** `bleed`: the surrounding card's side padding, so rows and bands run edge to edge. */
export default function LeadPhoneList({ rows, bleed = 0 }: { rows: LeadPhoneRow[]; bleed?: number }) {
  const sideMargin = bleed ? { margin: `0 -${bleed}px` } : {};
  if (rows.length === 0) {
    return (
      <div style={{ ...sideMargin, padding: '24px 16px', textAlign: 'center', fontSize: 13, color: MUTED, borderTop: HAIRLINE, borderBottom: HAIRLINE }}>
        No leads match this filter.
      </div>
    );
  }
  return (
    <div role="list" style={{ ...sideMargin, borderBottom: HAIRLINE }}>
      {withYearBands(rows).map(item => item.kind === 'band'
        ? <YearBand key={`grp-${item.year}`} year={item.year} />
        : <LeadRow key={item.row.id} row={item.row} />)}
    </div>
  );
}

type ListItem = { kind: 'band'; year: number } | { kind: 'row'; row: LeadPhoneRow };

function withYearBands(rows: LeadPhoneRow[]): ListItem[] {
  const items: ListItem[] = [];
  let lastYear: number | null = null;
  for (const row of rows) {
    if (row.enrolmentYear !== lastYear) {
      lastYear = row.enrolmentYear;
      items.push({ kind: 'band', year: row.enrolmentYear });
    }
    items.push({ kind: 'row', row });
  }
  return items;
}

function YearBand({ year }: { year: number }) {
  return (
    <div role="listitem" style={{ padding: '8px 16px', background: '#e0e7ff', fontSize: 12, fontWeight: 700, color: '#3730a3', borderTop: HAIRLINE }}>
      Enrolment Year {year}
    </div>
  );
}

function LeadRow({ row }: { row: LeadPhoneRow }) {
  const meta = row.meta.filter(part => part !== null && part !== undefined && part !== '').join(' · ');
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); row.onOpen(); }
  };
  return (
    <div role="listitem" style={{ borderTop: HAIRLINE }}>
      <div
        role="button"
        tabIndex={0}
        aria-label={`Open ${row.name}`}
        className="card-link"
        onClick={row.onOpen}
        onKeyDown={onKeyDown}
        style={{ display: 'flex', alignItems: 'center', gap: 8, minHeight: 64, padding: '12px 16px', boxSizing: 'border-box', cursor: 'pointer', background: '#fff' }}
      >
        <span style={{ flex: 1, minWidth: 0 }}>
          <span style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
            <span style={{ flex: 1, minWidth: 0, fontSize: 15, fontWeight: 600, color: TEXT, overflowWrap: 'anywhere' }}>{row.name}</span>
            <span style={{ flexShrink: 0 }}>{row.badge}</span>
          </span>
          {meta && <span style={{ display: 'block', marginTop: 2, fontSize: 13, color: MUTED }}>{meta}</span>}
          {row.note && <span style={{ display: 'block', marginTop: 2, fontSize: 12, color: MUTED }}>{row.note}</span>}
        </span>
        <FontAwesomeIcon icon={faChevronRight} aria-hidden style={{ fontSize: 12, color: FAINT }} />
      </div>
    </div>
  );
}
