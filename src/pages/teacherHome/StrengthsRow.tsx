import { Link } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faChevronRight } from '@fortawesome/free-solid-svg-icons';
import { iconFor } from '../../constants/coreValueIcons.js';
import { timesLabel, type Strength } from '../../api/strengths.js';
import { chineseName } from '../../components/common/CoreValuesLine.js';
import { STAFF } from '../../components/common/staffTheme.js';

// Home → the identity card's strengths row: "Recognised 16 times for Integrity ›" → My strengths (FB-116; UI-CONVENTIONS
// §5 "My strengths"; user's mock-up, 2026-12-24). Home shows it only once they have a top value — with none yet, while
// loading or on a failure the card has no strengths row at all (user, 2026-12-23: "if not strength, then shouldn't show the
// text"). The warm Home (2026-12-30): the value's icon in a soft pink circle, the line in one bold ink.

/** The value's icon: a soft pink circle (the approved mock-up's). */
const C = { dot: '#fce7f3', icon: '#be185d' };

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
          display: 'flex', alignItems: 'center', gap: 10, minHeight: 52, padding: '0 20px', boxSizing: 'border-box',
          textDecoration: 'none', color: 'inherit', fontSize: 14, fontWeight: 700,
        }}>
        <span aria-hidden style={{
          width: 32, height: 32, borderRadius: '50%', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center',
          background: C.dot, color: C.icon, fontSize: 14,
        }}>
          <FontAwesomeIcon icon={iconFor(top.icon)} />
        </span>
        <span style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'baseline', color: STAFF.ink }}>
          <span style={{ flexShrink: 0, whiteSpace: 'pre' }}>Recognised </span>
          <span style={{ flexShrink: 0, whiteSpace: 'pre' }}>{timesLabel(top.count)}</span>
          <span style={{ flexShrink: 0, whiteSpace: 'pre' }}> for </span>
          {/* Only the value shortens; its Chinese name, when it has one, follows it on the line (BR-PTS-282). */}
          <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {top.name}
            {chineseName(top) && <> <span lang="zh" style={{ fontWeight: 400, color: STAFF.dusk }}>{chineseName(top)}</span></>}
          </span>
        </span>
        <FontAwesomeIcon icon={faChevronRight} aria-hidden style={{ fontSize: 12, color: STAFF.chevron, flexShrink: 0 }} />
      </Link>
    </>
  );
}
