import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faChevronRight, faHeart } from '@fortawesome/free-solid-svg-icons';
import { fetchStrengths, strengthsKey, timesLabel } from '../../api/strengths.js';

// Home → the identity card's second link: "Known for Love · 12 times" → My strengths (FB-116; UI-CONVENTIONS §5
// "My strengths"). Loading keeps its height with no words; a failure still shows the link — never an error on Home.

const ROW_CSS = `
  .strengths-row-link { transition: filter 100ms; -webkit-tap-highlight-color: transparent; }
  .strengths-row-link:active { filter: brightness(0.97); }
  .strengths-row-link:focus-visible { outline: 2px solid #7c3aed !important; outline-offset: 2px !important; }
`;

export default function StrengthsRow({ teacherId }: { teacherId: string }) {
  const q = useQuery({ queryKey: strengthsKey(teacherId), queryFn: () => fetchStrengths(teacherId) });
  const top = q.data?.top ?? null;
  const label = top ? `My strengths: known for ${top.name}, ${timesLabel(top.count)}` : 'My strengths';
  return (
    <>
      <style>{ROW_CSS}</style>
      <Link to={`/teachers/${teacherId}/my-strengths`} className="strengths-row-link" aria-label={label} style={{
        display: 'flex', alignItems: 'center', gap: 8, minHeight: 44, padding: '0 16px', boxSizing: 'border-box',
        textDecoration: 'none', color: 'inherit', borderRadius: '0 0 17px 17px', fontSize: 13, fontWeight: 600,
      }}>
        <FontAwesomeIcon icon={faHeart} aria-hidden style={{ fontSize: 13, color: '#7c3aed', flexShrink: 0 }} />
        <span style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'baseline', color: '#475569' }}>
          {q.isLoading ? null
            : q.isError ? <span>My strengths</span>
            : top ? (
              <>
                <span style={{ flexShrink: 0, whiteSpace: 'pre' }}>Known for </span>
                {/* Only the value shortens. */}
                <span style={{ minWidth: 0, fontWeight: 800, color: '#1e293b', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{top.name}</span>
                <span style={{ flexShrink: 0, whiteSpace: 'pre' }}> · {timesLabel(top.count)}</span>
              </>
            )
            : <span style={{ color: '#64748b' }}>Your strengths will show here</span>}
        </span>
        <FontAwesomeIcon icon={faChevronRight} aria-hidden style={{ fontSize: 13, color: '#94a3b8', flexShrink: 0 }} />
      </Link>
    </>
  );
}
