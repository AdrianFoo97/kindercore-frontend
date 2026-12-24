import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import type { IconDefinition } from '@fortawesome/fontawesome-svg-core';
import { faChevronRight } from '@fortawesome/free-solid-svg-icons';

// Teacher Home's section headings (user's mock-up, 2026-12-24): the title on the left, about 20 px / 800, dark, in
// sentence case; an optional link (or plain note) on the right, 14 px / 700 violet, a 44 px target.

export const HOME_VIOLET = '#6d28d9';

/** The heading's own look — also handed to the cards that draw their own heading (Appraisals, My onboarding). */
export const HOME_HEADING: React.CSSProperties = {
  margin: '0 2px 10px', fontSize: 20, fontWeight: 800, color: '#1e293b', letterSpacing: '-0.02em', lineHeight: 1.2,
};

export function SectionHeader({ title, id, right }: { title: string; id?: string; right?: ReactNode }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 44, marginBottom: 4 }}>
      <h2 id={id} style={{ ...HOME_HEADING, margin: '0 2px', minWidth: 0 }}>{title}</h2>
      {right}
    </div>
  );
}

const rightText: React.CSSProperties = { fontSize: 14, fontWeight: 700, color: HOME_VIOLET };

/** A heading's right-hand link: "See all", "My career ›", "[bulb] My guide ideas". */
export function SectionLink({ to, children, icon, chevron = false, ariaLabel }: {
  to: string; children: string; icon?: IconDefinition; chevron?: boolean; ariaLabel?: string;
}) {
  return (
    <Link to={to} aria-label={ariaLabel} style={{
      ...rightText, display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: 44, padding: '0 4px', flexShrink: 0,
      textDecoration: 'none', WebkitTapHighlightColor: 'transparent', whiteSpace: 'nowrap',
    }}>
      {icon && <FontAwesomeIcon icon={icon} aria-hidden style={{ fontSize: 15 }} />}
      {children}
      {chevron && <FontAwesomeIcon icon={faChevronRight} aria-hidden style={{ fontSize: 12 }} />}
    </Link>
  );
}

/** A heading's right-hand note that isn't a link (Current focus: the next role). */
export function SectionNote({ children }: { children: string }) {
  return (
    <span style={{ ...rightText, padding: '0 4px', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{children}</span>
  );
}

/** One white card holding a section's rows or tiles. */
export const HOME_CARD: React.CSSProperties = {
  background: '#ffffff', border: '1px solid #eceef2', borderRadius: 18, boxShadow: '0 1px 3px rgba(15,23,42,0.05)',
};
