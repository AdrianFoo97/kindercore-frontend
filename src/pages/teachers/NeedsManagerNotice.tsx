import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faArrowRight, faUserTie } from '@fortawesome/free-solid-svg-icons';
import { TP_C, TP_RADIUS } from './tokens.js';

// Staff page: "4 staff need a manager — Show them" (staff-records.md BR-STAFF-15, 16; UI-CONVENTIONS §5 "Records that need
// fixing") — current staff outside Management with no manager, or whose manager has left. Something to act on, so a
// banner (never a status option). "Show them" filters the list (?needs=manager); then "Show all".
export function NeedsManagerNotice({ count, filtered, onShow }: { count: number; filtered: boolean; onShow: (on: boolean) => void }) {
  if (count === 0 && !filtered) return null;
  return (
    <div style={s.notice} role="status">
      <span style={s.icon}><FontAwesomeIcon icon={faUserTie} /></span>
      <span style={{ flex: 1, minWidth: 0 }}>
        {filtered
          ? (count ? <>Showing the <strong>{count} staff</strong> who need a manager</> : 'Everyone has a manager.')
          : <><strong>{count} staff</strong> {count === 1 ? 'needs' : 'need'} a manager</>}
      </span>
      <button type="button" onClick={() => onShow(!filtered)} style={s.action}>
        {filtered ? 'Show all' : <>Show them <FontAwesomeIcon icon={faArrowRight} style={{ fontSize: 11 }} /></>}
      </button>
    </div>
  );
}

const s = {
  notice: {
    display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap',
    padding: '10px 14px', marginBottom: 14, borderRadius: TP_RADIUS.card,
    background: TP_C.amberBg, border: '1px solid #fde68a', color: '#92400e', fontSize: 13,
  } as React.CSSProperties,
  icon: {
    width: 28, height: 28, borderRadius: TP_RADIUS.control, flexShrink: 0,
    display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#fef3c7', color: TP_C.amber,
  } as React.CSSProperties,
  action: {
    display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: 32, padding: '0 6px', border: 'none', background: 'none',
    fontWeight: 700, color: TP_C.amber, fontSize: 13, fontFamily: 'inherit', cursor: 'pointer',
  } as React.CSSProperties,
};
