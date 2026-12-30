import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faChevronRight } from '@fortawesome/free-solid-svg-icons';
import { STAFF } from '../../components/common/staffTheme.js';
import type { NoticeTheme } from './NoticeParts.js';

// One frame for every row of the board and Past notices (notices, school news, team pools, events, school visits), in
// either look. The staff look (v4): 12 apart, 64 tall, a round 40 tile, the line between rows inset to the tile's end.
// The admin look (HRMS → Staff notices) as built: a 36 tile and a full-width top border.

export const isStaffLook = (t: NoticeTheme) => t.look === 'staff';
/** The colour of small accent text (links, "See all", "Today", Retry): the theme's darker accentText when it has one. */
export const accentText = (t: NoticeTheme) => t.accentText ?? t.accent;

/** Where the staff look's line between rows starts: the row's 8 padding, the 8 dot gutter, 12, the 40 tile. */
const LINE_INSET = 68;

/** A row's frame (a button or a div): padding, height and gap — and, in the admin look, the line above it. */
export const rowFrame = (t: NoticeTheme, divider: boolean): React.CSSProperties => (isStaffLook(t)
  ? { position: 'relative', display: 'flex', alignItems: 'center', gap: 12, padding: '12px 16px 12px 8px', minHeight: 64, boxSizing: 'border-box' }
  : { display: 'flex', alignItems: 'center', gap: 8, padding: '12px 14px 12px 6px', minHeight: 44, borderTop: divider ? `1px solid ${t.border}` : 'none' });

/** The row's tile size: a 40 circle in the staff look, a 36 square in the admin look. */
export const rowTileSize = (t: NoticeTheme) => (isStaffLook(t) ? 40 : 36);

/** The tile's slot: top-aligned with the title. */
export const tileSlot = (t: NoticeTheme): React.CSSProperties => ({ alignSelf: 'flex-start', marginRight: isStaffLook(t) ? 0 : 4 });

/** The staff look's line above a row (not the first): inset to where the tile ends, never across the dot gutter. */
export function RowLine({ t, show }: { t: NoticeTheme; show: boolean }) {
  if (!show || !isStaffLook(t)) return null;
  return <span aria-hidden style={{ position: 'absolute', top: 0, left: LINE_INSET, right: 0, height: 1, background: t.border }} />;
}

/** The unread-dot gutter, top-aligned with the title; left empty for a row that is never unread. */
export function DotGutter({ t, unread }: { t: NoticeTheme; unread: boolean }) {
  const staff = isStaffLook(t);
  return (
    <span aria-hidden style={{ width: staff ? 8 : 16, flexShrink: 0, display: 'flex', justifyContent: 'center', alignSelf: 'flex-start', paddingTop: staff ? 16 : 14 }}>
      {unread && <span style={{ width: 8, height: 8, borderRadius: '50%', background: t.accent }} />}
    </span>
  );
}

/** The chevron ending a row that opens something. */
export function RowChevron({ t }: { t: NoticeTheme }) {
  const staff = isStaffLook(t);
  return <FontAwesomeIcon icon={faChevronRight} aria-hidden style={{ fontSize: staff ? 12 : 13, color: staff ? STAFF.chevron : '#94a3b8', flexShrink: 0 }} />;
}
