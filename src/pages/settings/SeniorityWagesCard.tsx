import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCalendarCheck, faCircleExclamation, faPen, faPlus, faTrash } from '@fortawesome/free-solid-svg-icons';
import { addSeniority, deleteSeniority, seniorityKey, updateSeniority, type SeniorityIncrementRow, type SeniorityView } from '../../api/seniority.js';
import { useToast } from '../../components/common/Toast.js';
import { useDeleteDialog } from '../../components/common/DeleteDialog.js';
import { todayInMalaysia } from '../../utils/malaysiaDate.js';

// Staff record → Salary → Seniority wages (staff-records.md §14.6, §15). Basic pay never changes: each yearly increment is
// a dated RM amount (per hour for hourly staff) that raises their seniority wages from its date. Shows this month's
// amount, when the next increment is due (from Settings → Payroll), and each increment; HR records one here — the app
// never gives one itself. Back-dating is allowed, saying which months' staff cost it changes.

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const dayLabel = (day: string) => { const [y, m, d] = day.split('-').map(Number); return `${d} ${MONTHS[m - 1]} ${y}`; };
const rm = (n: number) => `RM ${n.toLocaleString('en-MY', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })}`;

export default function SeniorityWagesCard({ teacherId, data, canAdd, canCorrect, mobile }: { teacherId: string; data: SeniorityView | undefined; canAdd: boolean; canCorrect: boolean; mobile: boolean }) {
  const qc = useQueryClient();
  const { showToast } = useToast();
  const { confirm } = useDeleteDialog();
  const today = todayInMalaysia();
  const [editing, setEditing] = useState<SeniorityIncrementRow | 'new' | null>(null);
  const [amount, setAmount] = useState('');
  const [from, setFrom] = useState(today);
  const [note, setNote] = useState('');
  const open = (r: SeniorityIncrementRow | 'new') => {
    setEditing(r);
    setAmount(r === 'new' ? '' : String(r.amount));
    setFrom(r === 'new' ? today : r.effectiveDate);
    setNote(r === 'new' ? '' : r.note ?? '');
  };
  const refresh = () => Promise.all([qc.invalidateQueries({ queryKey: seniorityKey(teacherId) }), qc.invalidateQueries({ queryKey: ['salary-teachers'] })]);
  const value = Number(amount);
  const problem = !amount.trim() || !Number.isFinite(value) || value <= 0 ? 'Enter an amount above RM 0.' : !/^\d{4}-\d{2}-\d{2}$/.test(from) ? 'Choose the date it starts.' : null;
  // Back-dated: say which months of staff cost it changes before saving (BR-STAFF-45).
  const backMonths = from && from.slice(0, 7) < today.slice(0, 7) ? `${dayLabel(`${from.slice(0, 7)}-01`).slice(2)} – ${dayLabel(`${today.slice(0, 7)}-01`).slice(2)}` : null;
  const save = useMutation({
    mutationFn: () => {
      const body = { amount: value, effectiveDate: from, note: note.trim() || null };
      return editing === 'new' || !editing ? addSeniority(teacherId, body).then(() => undefined) : updateSeniority(editing.id, body);
    },
    onSuccess: async () => { await refresh(); showToast(editing === 'new' ? 'Increment recorded' : 'Saved'); setEditing(null); },
    onError: (e: unknown) => showToast(e instanceof Error ? e.message : 'Couldn’t save the increment.', 'error'),
  });
  const askDelete = (r: SeniorityIncrementRow) => void confirm({
    entityType: 'Increment', entityName: `${rm(r.amount)} from ${dayLabel(r.effectiveDate)}`, title: `Delete the ${rm(r.amount)} increment?`,
    consequence: 'Their seniority wages and staff cost from that month change back.',
    onConfirm: async () => { await deleteSeniority(r.id); await refresh(); showToast('Increment deleted'); },
  });

  const unit = data?.perHour ? ' / hour' : ' / month';
  const next = data?.nextDue;
  const card: React.CSSProperties = { background: '#fff', border: '1px solid #eef0f4', borderRadius: 12, padding: mobile ? 16 : '20px 24px', marginBottom: 16 };
  const input: React.CSSProperties = { height: mobile ? 44 : 36, padding: '0 10px', border: '1px solid #e2e8f0', borderRadius: 8, fontSize: mobile ? 16 : 14, fontFamily: 'inherit', boxSizing: 'border-box' };

  return (
    <div style={card}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <h2 style={{ flex: 1, margin: 0, fontSize: 13, fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.06em' }}>Seniority Wages</h2>
        {canAdd && editing === null && (
          <button type="button" onClick={() => open('new')} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: mobile ? 44 : 32, padding: '0 12px', border: '1px solid #c7d2fe', borderRadius: 8, background: '#eef2ff', color: '#5a67d8', fontSize: 13, fontWeight: 600, fontFamily: 'inherit', cursor: 'pointer' }}>
            <FontAwesomeIcon icon={faPlus} style={{ fontSize: 11 }} /> Record increment
          </button>
        )}
      </div>

      <div style={{ display: 'flex', gap: 24, flexWrap: 'wrap', marginTop: 12 }}>
        <div>
          <div style={{ fontSize: 12, color: '#64748b' }}>Now</div>
          <div style={{ fontSize: 18, fontWeight: 800, color: '#0f172a', fontVariantNumeric: 'tabular-nums' }}>{data ? `${rm(data.rateNow)}${unit}` : '…'}</div>
          {data?.perHour && data.monthlyNow > 0 && <div style={{ fontSize: 12, color: '#64748b' }}>≈ {rm(Math.round(data.monthlyNow * 100) / 100)} this month</div>}
        </div>
        <div>
          <div style={{ fontSize: 12, color: '#64748b' }}>Next increment due</div>
          {!next ? <div style={{ fontSize: 14 }}>…</div>
            : next.kind === 'DUE' ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 14, fontWeight: 700, color: '#0f172a' }}>
                <FontAwesomeIcon icon={faCalendarCheck} style={{ color: '#5a67d8', fontSize: 13 }} />{dayLabel(next.day)}
                <span style={{ fontSize: 12, fontWeight: 400, color: '#64748b' }}>
                  ({data!.setting!.offsetMonths} months after the {data!.setting!.basis === 'confirmation' ? 'confirmation' : 'join'} date, then yearly)
                </span>
              </div>
            ) : next.kind === 'NO_CONFIRMATION' ? (
              <div style={{ fontSize: 13, color: '#b45309', fontWeight: 600 }}><FontAwesomeIcon icon={faCircleExclamation} /> Not due — no confirmation date</div>
            ) : next.kind === 'LEFT' ? (
              <div style={{ fontSize: 13, color: '#64748b' }}>None — after their last working day</div>
            ) : (
              <div style={{ fontSize: 13, color: '#64748b' }}>Not set up — <Link to="/settings/hr?tab=seniority" style={{ color: '#5a67d8', fontWeight: 600 }}>set when increments are due</Link></div>
            )}
        </div>
      </div>

      {editing !== null && (
        <div style={{ marginTop: 16, padding: 12, border: '1px solid #e2e8f0', borderRadius: 8, background: '#f8fafc', display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, fontWeight: 600, color: '#334155' }}>
              Amount (RM{unit})
              <input style={{ ...input, width: 140 }} inputMode="decimal" value={amount} onChange={e => setAmount(e.target.value)} placeholder={data?.perHour ? 'e.g. 0.50' : 'e.g. 50'} autoFocus />
            </label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, fontWeight: 600, color: '#334155' }}>
              Starts
              <input style={{ ...input, width: 160 }} type="date" value={from} onChange={e => setFrom(e.target.value)} />
            </label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, fontWeight: 600, color: '#334155', flex: 1, minWidth: 180 }}>
              Note (optional)
              <input style={{ ...input, width: '100%' }} value={note} maxLength={500} onChange={e => setNote(e.target.value)} placeholder="e.g. 2026 yearly increment" />
            </label>
          </div>
          {backMonths && !problem && (
            <div style={{ fontSize: 12, color: '#92400e', background: '#fffbeb', border: '1px solid #fde68a', borderRadius: 8, padding: '6px 10px' }}>
              <FontAwesomeIcon icon={faCircleExclamation} /> Back-dated — this changes their pay and staff cost for {backMonths}.
            </div>
          )}
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            {problem && amount && <span style={{ fontSize: 12, color: '#b91c1c', flex: 1 }}>{problem}</span>}
            <span style={{ flex: problem && amount ? 0 : 1 }} />
            <button type="button" onClick={() => setEditing(null)} style={{ minHeight: mobile ? 44 : 32, padding: '0 14px', border: '1px solid #e2e8f0', borderRadius: 8, background: '#fff', color: '#334155', fontWeight: 600, fontSize: 13, fontFamily: 'inherit', cursor: 'pointer' }}>Cancel</button>
            <button type="button" disabled={!!problem || save.isPending} title={problem ?? undefined} onClick={() => save.mutate()}
              style={{ minHeight: mobile ? 44 : 32, padding: '0 14px', border: 'none', borderRadius: 8, background: '#5a67d8', color: '#fff', fontWeight: 700, fontSize: 13, fontFamily: 'inherit', cursor: problem || save.isPending ? 'default' : 'pointer', opacity: problem || save.isPending ? 0.6 : 1 }}>
              {save.isPending ? 'Saving…' : editing === 'new' ? 'Record' : 'Save'}
            </button>
          </div>
        </div>
      )}

      {data && data.increments.length > 0 && (
        <ul style={{ listStyle: 'none', margin: '16px 0 0', padding: 0 }}>
          {data.increments.map((r, i) => (
            <li key={r.id} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 0', borderTop: i ? '1px solid #f1f5f9' : '1px solid #eef0f4', fontSize: 13 }}>
              <span style={{ width: 110, color: '#64748b', fontVariantNumeric: 'tabular-nums' }}>{dayLabel(r.effectiveDate)}</span>
              <span style={{ fontWeight: 700, color: '#0f172a', fontVariantNumeric: 'tabular-nums' }}>+ {rm(r.amount)}{unit}</span>
              <span style={{ flex: 1, minWidth: 0, color: '#64748b', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.effectiveDate > today ? `Starts ${dayLabel(r.effectiveDate)}` : r.note ?? ''}</span>
              {canCorrect && (
                <>
                  <button type="button" onClick={() => open(r)} aria-label="Edit increment" title="Edit" style={{ width: 28, height: 28, border: 'none', background: 'none', color: '#64748b', cursor: 'pointer' }}><FontAwesomeIcon icon={faPen} style={{ fontSize: 12 }} /></button>
                  <button type="button" onClick={() => askDelete(r)} aria-label="Delete increment" title="Delete" style={{ width: 28, height: 28, border: 'none', background: 'none', color: '#64748b', cursor: 'pointer' }}><FontAwesomeIcon icon={faTrash} style={{ fontSize: 12 }} /></button>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
      {data && data.increments.length === 0 && editing === null && (
        <p style={{ margin: '12px 0 0', fontSize: 13, color: '#64748b' }}>No increments yet. Basic pay never changes — each yearly increment raises their seniority wages from its date.</p>
      )}
    </div>
  );
}
