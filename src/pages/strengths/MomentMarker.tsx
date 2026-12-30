import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faChevronRight, faPaperclip } from '@fortawesome/free-solid-svg-icons';
import type { StrengthMoment } from '../../api/strengths.js';

// The cue that a moment opens (UI-CONVENTIONS §5 "A moment opens"): the chevron on every row that opens, and before it a
// paperclip with how many files — one icon for photos, videos and PDFs alike. Decorative: the button's name says it in words.

const MUTED = '#64748b';

export default function MomentMarker({ moment }: { moment: Pick<StrengthMoment, 'fileCount'> }) {
  return (
    <span aria-hidden style={{ display: 'inline-flex', alignItems: 'center', gap: 12, flexShrink: 0, color: MUTED }}>
      {moment.fileCount > 0 && (
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 13, fontVariantNumeric: 'tabular-nums' }}>
          <FontAwesomeIcon icon={faPaperclip} style={{ fontSize: 12 }} />{moment.fileCount}
        </span>
      )}
      <FontAwesomeIcon icon={faChevronRight} style={{ fontSize: 12 }} />
    </span>
  );
}
