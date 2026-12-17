import FormModal from '../../../components/common/FormModal.js';
import { FormRow } from '../../../components/common/FormRow.js';
import { useIsMobile } from '../../../hooks/useIsMobile.js';
import type { HrRedemption } from '../../../api/points.js';
import { formatMoney } from '../../../utils/money.js';
import { fmtDay, deliveredDay } from '../../rewards/rewardsUi.js';
import { HR } from '../points/pointsHrUi.js';

// What was delivered (FB-102 F2 §6.2): read-only — the code and instructions the person got, who delivered it and when.

/** "10:42 AM" in Malaysia, with a no-break space so AM/PM never wraps alone. */
const timeOf = (iso: string) => new Date(iso)
  .toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Asia/Kuala_Lumpur' })
  .replace(/\s(?=[AP]M$)/, '\u00a0');

export default function DeliveryDetailsModal({ row, onClose }: { row: HrRedemption; onClose: () => void }) {
  const { isMobile } = useIsMobile();
  const fact = (label: string, value: React.ReactNode, muted = false) => (
    <FormRow label={label} isMobile={isMobile}>
      <p style={{ margin: 0, minHeight: isMobile ? undefined : 36, display: 'flex', alignItems: 'center', fontSize: 13, color: muted ? HR.muted : HR.strong, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{value}</p>
    </FormRow>
  );
  const day = fmtDay(deliveredDay(row));
  // The label says "Delivered": the value is who and when ("By Nur on 3 Dec, 10:42 AM").
  const when = `${day}${row.deliveredAt ? `, ${timeOf(row.deliveredAt)}` : ''}`;
  const delivered = row.deliveredByName ? `By ${row.deliveredByName} on ${when}` : `On ${when}`;
  return (
    <FormModal title="Delivery details" subtitle={`${row.label} · ${row.teacherName ?? 'Unknown'}`} onClose={onClose} width={440}>
      <div style={{ display: 'grid', gap: 12 }}>
        {fact('Voucher code', <span style={{ fontVariantNumeric: 'tabular-nums' }}>{row.voucherCode ?? 'None'}</span>, !row.voucherCode)}
        {fact('Instructions', row.instructions ?? 'None', !row.instructions)}
        {fact('Delivered', delivered)}
        {fact('Redeemed', fmtDay(row.redeemedDate))}
        {fact('Code', <span style={{ fontVariantNumeric: 'tabular-nums' }}>{row.redemptionCode}</span>)}
        {fact('Value', row.rmValue ? formatMoney(Number(row.rmValue)) : '—', !row.rmValue)}
      </div>
    </FormModal>
  );
}
