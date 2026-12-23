import { Link } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faChevronRight } from '@fortawesome/free-solid-svg-icons';
import { iconFor } from '../../constants/coreValueIcons.js';
import { timesLabel, type Strength } from '../../api/strengths.js';

// Home → the identity card's second link: "Known for Love · 12 times" → My strengths (FB-116; UI-CONVENTIONS §5
// "My strengths"). Home shows it only once they have a top value — with none yet, while loading or on a failure the card
// has no second row at all (user, 2026-12-23: "if not strength, then shouldn't show the text").

const ROW_CSS = `
  .strengths-row-link { transition: filter 100ms; -webkit-tap-highlight-color: transparent; }
  .strengths-row-link:active { filter: brightness(0.97); }
  .strengths-row-link:focus-visible { outline: 2px solid #7c3aed !important; outline-offset: 2px !important; }
`;

export default function StrengthsRow({ teacherId, top }: { teacherId: string; top: Strength }) {
  return (
    <>
      <style>{ROW_CSS}</style>
      <Link to={`/teachers/${teacherId}/my-strengths`} className="strengths-row-link"
        aria-label={`My strengths: known for ${top.name}, ${timesLabel(top.count)}`} style={{
          display: 'flex', alignItems: 'center', gap: 8, minHeight: 44, padding: '0 16px', boxSizing: 'border-box',
          textDecoration: 'none', color: 'inherit', borderRadius: '0 0 17px 17px', fontSize: 13, fontWeight: 600,
        }}>
        <FontAwesomeIcon icon={iconFor(top.icon)} aria-hidden style={{ fontSize: 13, color: '#7c3aed', flexShrink: 0 }} />
        <span style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'baseline', color: '#475569' }}>
          <span style={{ flexShrink: 0, whiteSpace: 'pre' }}>Known for </span>
          {/* Only the value shortens. */}
          <span style={{ minWidth: 0, fontWeight: 800, color: '#1e293b', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{top.name}</span>
          <span style={{ flexShrink: 0, whiteSpace: 'pre' }}> · {timesLabel(top.count)}</span>
        </span>
        <FontAwesomeIcon icon={faChevronRight} aria-hidden style={{ fontSize: 13, color: '#94a3b8', flexShrink: 0 }} />
      </Link>
    </>
  );
}
