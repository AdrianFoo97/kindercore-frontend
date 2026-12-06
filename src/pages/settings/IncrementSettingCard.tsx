import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { fetchSettings, patchSetting } from '../../api/settings.js';
import { SENIORITY_BASIS_SETTING, SENIORITY_OFFSET_SETTING } from '../../api/seniority.js';
import { useToast } from '../../components/common/Toast.js';

// Settings → Payroll → Seniority wages (staff-records.md §14.6): one school-wide rule for when a person's yearly
// increment is due — N months (0–24) after their confirmation date or join date, then every 12 months. It only works
// out the due date; HR still records each increment on the staff record.

const OFFSET_MAX = 24;

export default function IncrementSettingCard() {
  const qc = useQueryClient();
  const { showToast } = useToast();
  const { data: settings, isLoading } = useQuery({ queryKey: ['settings'], queryFn: fetchSettings });
  const saved = settings as unknown as Record<string, unknown> | undefined;
  const [basis, setBasis] = useState<'confirmation' | 'join'>('confirmation');
  const [offset, setOffset] = useState('');
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (!saved) return;
    const b = saved[SENIORITY_BASIS_SETTING];
    const o = saved[SENIORITY_OFFSET_SETTING];
    setBasis(b === 'join' ? 'join' : 'confirmation');
    setOffset(o === undefined || o === null || o === '' ? '' : String(o));
  }, [settings]); // eslint-disable-line react-hooks/exhaustive-deps

  const n = Number(offset);
  const problem = offset.trim() === '' ? 'Enter how many months.' : !Number.isInteger(n) || n < 0 || n > OFFSET_MAX ? `Enter whole months from 0 to ${OFFSET_MAX}.` : null;
  const isSet = !!saved && saved[SENIORITY_OFFSET_SETTING] !== undefined && saved[SENIORITY_OFFSET_SETTING] !== null && saved[SENIORITY_BASIS_SETTING] !== undefined;
  const from = basis === 'confirmation' ? 'confirmation date' : 'join date';

  const save = async () => {
    if (problem) return;
    setSaving(true);
    try {
      await patchSetting(SENIORITY_BASIS_SETTING, basis);
      await patchSetting(SENIORITY_OFFSET_SETTING, n);
      await Promise.all([qc.invalidateQueries({ queryKey: ['settings'] }), qc.invalidateQueries({ queryKey: ['seniority'] })]);
      showToast('Saved');
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Couldn’t save the setting.', 'error');
    } finally { setSaving(false); }
  };

  const field: React.CSSProperties = { height: 36, padding: '0 10px', border: '1px solid #e2e8f0', borderRadius: 8, fontSize: 14, fontFamily: 'inherit', background: '#fff', boxSizing: 'border-box' };
  return (
    <div style={{ background: '#fff', border: '1px solid #eef0f4', borderRadius: 12, padding: '20px 24px' }}>
      <h2 style={{ margin: 0, fontSize: 15, fontWeight: 700, color: '#0f172a' }}>When the yearly increment is due</h2>
      <p style={{ margin: '4px 0 16px', fontSize: 13, color: '#64748b' }}>Basic pay never changes. Each increment raises a person’s seniority wages.</p>
      {isLoading ? <p style={{ fontSize: 13, color: '#64748b' }}>Loading…</p> : (
        <>
          <div style={{ display: 'flex', alignItems: 'flex-end', gap: 12, flexWrap: 'wrap' }}>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, fontWeight: 600, color: '#334155' }}>
              Months after
              <input style={{ ...field, width: 90 }} inputMode="numeric" value={offset} onChange={e => setOffset(e.target.value)} placeholder="e.g. 3" aria-label="Months after" />
            </label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, fontWeight: 600, color: '#334155' }}>
              Counted from
              <select style={{ ...field, width: 190 }} value={basis} onChange={e => setBasis(e.target.value as 'confirmation' | 'join')}>
                <option value="confirmation">Confirmation date</option>
                <option value="join">Join date</option>
              </select>
            </label>
            <button type="button" onClick={save} disabled={!!problem || saving} title={problem ?? undefined}
              style={{ height: 36, padding: '0 16px', border: 'none', borderRadius: 8, background: '#5a67d8', color: '#fff', fontWeight: 700, fontSize: 13, fontFamily: 'inherit', cursor: problem || saving ? 'default' : 'pointer', opacity: problem || saving ? 0.6 : 1 }}>
              {saving ? 'Saving…' : 'Save'}
            </button>
          </div>
          {problem && offset.trim() !== '' && <div style={{ marginTop: 8, fontSize: 12, color: '#b91c1c' }}>{problem}</div>}
          {!problem && (
            <div style={{ marginTop: 12, fontSize: 13, color: '#334155' }}>
              First increment {n === 0 ? `on the ${from}` : `${n} month${n === 1 ? '' : 's'} after the ${from}`}, then every 12 months.
              {basis === 'confirmation' && <span style={{ color: '#64748b' }}> Staff without a confirmation date aren’t due yet.</span>}
            </div>
          )}
          {!isSet && <div style={{ marginTop: 8, fontSize: 12, color: '#92400e' }}>Not set yet — no one shows as due until you save this.</div>}
        </>
      )}
    </div>
  );
}
