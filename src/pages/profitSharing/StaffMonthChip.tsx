import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCheck, faXmark } from '@fortawesome/free-solid-svg-icons';
import { STAFF_MONTH_CHIP_WORD, type StaffMonthState } from './publishState.js';

// One month on staff's pool pages (Profit Sharing Pool, Annual Bonus): a result once Finance has published it,
// otherwise a neutral word — "Waiting" (ended, not published yet) or "Upcoming". Same chip on both pages.

const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const LOOK: Record<StaffMonthState, { bg: string; border: string }> = {
  hit: { bg: '#ecfdf5', border: '#a7f3d0' },
  missed: { bg: '#fef2f2', border: '#fecaca' },
  'not-published': { bg: '#f8fafc', border: '#e2e8f0' },
  upcoming: { bg: '#f8fafc', border: '#e2e8f0' },
};

export function StaffMonthChip({ monthIdx, state }: { monthIdx: number; state: StaffMonthState }) {
  const look = LOOK[state];
  return (
    <div style={{
      minWidth: 0, borderRadius: 12, padding: '8px 2px', textAlign: 'center',
      background: look.bg, border: `1px solid ${look.border}`,
    }}>
      <div style={{ fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>
        {MONTH_SHORT[monthIdx]}
      </div>
      <div style={{ marginTop: 4, fontSize: 14 }}>
        {state === 'hit' || state === 'missed' ? (
          <FontAwesomeIcon icon={state === 'hit' ? faCheck : faXmark} title={state === 'hit' ? 'Hit target' : 'Missed target'}
            style={{ color: state === 'hit' ? '#16a34a' : '#dc2626' }} />
        ) : (
          <span style={{ color: '#64748b', fontSize: 11, fontWeight: 700 }}>{STAFF_MONTH_CHIP_WORD[state]}</span>
        )}
      </div>
    </div>
  );
}
