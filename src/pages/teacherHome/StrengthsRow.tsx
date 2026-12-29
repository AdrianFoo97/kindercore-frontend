import { Link } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faChevronRight } from '@fortawesome/free-solid-svg-icons';
import { iconFor } from '../../constants/coreValueIcons.js';
import { timesLabel, type Strength } from '../../api/strengths.js';
import { chineseName } from '../../components/common/CoreValuesLine.js';

// Home → the identity card's strengths row: "Recognised 16 times for Integrity ›" → My strengths (FB-116; UI-CONVENTIONS
// §5 "My strengths"; user's mock-up, 2026-12-24). Home shows it only once they have a top value — with none yet, while
// loading or on a failure the card has no strengths row at all (user, 2026-12-23: "if not strength, then shouldn't show the
// text").

const ROW_CSS = `
  .strengths-row-link { transition: filter 100ms; -webkit-tap-highlight-color: transparent; }
  .strengths-row-link:active { filter: brightness(0.97); }
  .strengths-row-link:focus-visible { outline: 2px solid #7c3aed !important; outline-offset: -2px !important; }
`;

export default function StrengthsRow({ teacherId, top }: { teacherId: string; top: Strength }) {
  return (
    <>
      <style>{ROW_CSS}</style>
      <Link to={`/teachers/${teacherId}/my-strengths`} className="strengths-row-link"
        aria-label={`My values in action: recognised ${timesLabel(top.count)} for ${top.name}`} style={{
          display: 'flex', alignItems: 'center', gap: 10, minHeight: 48, padding: '0 16px', boxSizing: 'border-box',
          textDecoration: 'none', color: 'inherit', fontSize: 14, fontWeight: 500,
        }}>
        <FontAwesomeIcon icon={iconFor(top.icon)} aria-hidden style={{ fontSize: 16, color: '#7c3aed', flexShrink: 0 }} />
        <span style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'baseline', color: '#475569' }}>
          <span style={{ flexShrink: 0, whiteSpace: 'pre' }}>Recognised </span>
          <span style={{ flexShrink: 0, whiteSpace: 'pre', fontWeight: 800, color: '#1e293b' }}>{timesLabel(top.count)}</span>
          <span style={{ flexShrink: 0, whiteSpace: 'pre' }}> for </span>
          {/* Only the value shortens; its Chinese name, when it has one, follows it on the line (BR-PTS-282). */}
          <span style={{ minWidth: 0, fontWeight: 800, color: '#1e293b', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {top.name}
            {chineseName(top) && <> <span lang="zh" style={{ fontWeight: 400, color: '#64748b' }}>{chineseName(top)}</span></>}
          </span>
        </span>
        <FontAwesomeIcon icon={faChevronRight} aria-hidden style={{ fontSize: 13, color: '#64748b', flexShrink: 0 }} />
      </Link>
    </>
  );
}
