import { Link } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faChevronRight } from '@fortawesome/free-solid-svg-icons';
import { iconFor } from '../../constants/coreValueIcons.js';
import { timesLabel, type Strength } from '../../api/strengths.js';
import { chineseName } from '../../components/common/CoreValuesLine.js';

// Home → the identity card's strengths chip: "Known for Integrity ›" → My strengths (FB-116; UI-CONVENTIONS §5 "My
// strengths"; the chip, the user's pick C, 2026-12-31). Home shows it only once they have a top value — with none yet,
// while loading or on a failure the card has none at all (user, 2026-12-23: "if not strength, then shouldn't show the
// text"). The value's icon in a white circle on a soft pink chip, pink on every card (a High Performer's gold one too); the
// count is in the link's name for a screen reader and on My strengths.

const C = { chip: '#fce7f3', text: '#9d174d', icon: '#be185d', dot: '#ffffff' };

export default function StrengthsRow({ teacherId, top }: { teacherId: string; top: Strength }) {
  const zh = chineseName(top);
  return (
    // 44 high to tap and only as wide as the chip (its focus ring fits the pill); the negative margin keeps the chip's own
    // 34 in the layout. The name starts with the words shown.
    <Link to={`/teachers/${teacherId}/my-strengths`} className="kc-press-text"
      aria-label={`Known for ${top.name}: recognised ${timesLabel(top.count)}, my values in action`} style={{
        display: 'inline-flex', alignItems: 'center', minHeight: 44, margin: '6px 0 -6px', maxWidth: '100%', borderRadius: 999, textDecoration: 'none',
      }}>
      <span style={{
        display: 'inline-flex', alignItems: 'center', gap: 8, height: 34, padding: '0 12px 0 4px', boxSizing: 'border-box',
        borderRadius: 999, background: C.chip, color: C.text, fontSize: 14, fontWeight: 700, minWidth: 0, maxWidth: '100%',
      }}>
        <span aria-hidden style={{
          width: 26, height: 26, borderRadius: '50%', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center',
          background: C.dot, color: C.icon, fontSize: 13,
        }}>
          <FontAwesomeIcon icon={iconFor(top.icon)} />
        </span>
        {/* One line: a long value shortens; its Chinese name, when it has one, follows it (BR-PTS-282). */}
        <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          Known for {top.name}
          {zh && <> <span lang="zh" style={{ fontWeight: 400 }}>{zh}</span></>}
        </span>
        <FontAwesomeIcon icon={faChevronRight} aria-hidden style={{ fontSize: 11, color: C.text, flexShrink: 0 }} />
      </span>
    </Link>
  );
}
