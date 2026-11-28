import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { fetchSettings, patchSetting } from '../../api/settings.js';
import LoadingSpinner from '../../components/common/LoadingSpinner.js';
import { useToast } from '../../components/common/Toast.js';
import { LUNCH_SETTING, defaultLunch, lunchProblem } from '../../utils/lunchBreak.js';
import SettingsNote from './SettingsNote.js';
import BranchHoursSettings from './BranchHoursSettings.js';
import type { CompanyBranch } from '../../types/index.js';

// Settings → Operations → Working day: each branch's opening days / hours, and the lunch break every teacher gets
// unless their own is set (Edit Teacher → Schedule). The planner takes it off
// the time each teacher can be booked in a day.

const C = { text: '#0f172a', muted: '#64748b', border: '#e2e8f0', accent: '#5a67d8', red: '#b91c1c' };

export default function WorkingDaySettingsPage() {
  const qc = useQueryClient();
  const { showToast } = useToast();
  const { data, isPending } = useQuery({ queryKey: ['settings'], queryFn: fetchSettings });
  const current = defaultLunch(data as Record<string, unknown> | undefined);
  const [text, setText] = useState('');
  useEffect(() => { setText(String(current)); }, [current]);
  const problem = lunchProblem(text);
  const changed = !problem && Number(text) !== current;
  const save = useMutation({
    mutationFn: () => patchSetting(LUNCH_SETTING, Number(text)),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['settings'] }); showToast('Saved'); },
  });

  if (isPending) return <div className="m-pad"><h1>Working day</h1><LoadingSpinner /></div>;
  return (
    <div className="m-pad">
      <h1>Working day</h1>
      <h2 style={{ fontSize: 16, fontWeight: 700, color: C.text, margin: '0 0 8px' }}>Opening hours</h2>
      <SettingsNote>Nothing is planned while a branch is closed — the planner greys that time out.</SettingsNote>
      <BranchHoursSettings branches={Array.isArray(data?.company_branches) ? data.company_branches as CompanyBranch[] : []} />
      <h2 style={{ fontSize: 16, fontWeight: 700, color: C.text, margin: '32px 0 8px' }}>Lunch break</h2>
      <SettingsNote>The planner never books a teacher for their whole working day — this much is left free for lunch. A teacher’s own lunch break (Edit teacher → Schedule) wins over this.</SettingsNote>
      <form onSubmit={e => { e.preventDefault(); if (changed) save.mutate(); }}
        style={{ display: 'flex', alignItems: 'flex-end', gap: 16, flexWrap: 'wrap', padding: 16, background: '#fff', border: `1px solid ${C.border}`, borderRadius: 12 }}>
        <div>
          <label htmlFor="lunch-default" style={{ display: 'block', fontSize: 13, fontWeight: 600, color: C.text, marginBottom: 6 }}>Default lunch break</label>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <input id="lunch-default" inputMode="numeric" value={text} onChange={e => setText(e.target.value)} aria-invalid={!!problem}
              style={{ width: 96, minHeight: 36, padding: '6px 10px', fontSize: 14, border: `1px solid ${problem ? C.red : '#cbd5e1'}`, borderRadius: 8, fontFamily: 'inherit' }} />
            <span style={{ fontSize: 13, color: C.muted }}>minutes a day</span>
          </div>
          {problem && <p role="alert" style={{ margin: '6px 0 0', fontSize: 12, color: C.red }}>{problem}</p>}
        </div>
        <button type="submit" disabled={!changed || save.isPending}
          style={{ minHeight: 36, padding: '0 16px', border: 'none', borderRadius: 8, background: C.accent, color: '#fff', fontSize: 13, fontWeight: 600, fontFamily: 'inherit', opacity: !changed || save.isPending ? 0.5 : 1, cursor: !changed || save.isPending ? 'default' : 'pointer' }}>
          {save.isPending ? 'Saving…' : 'Save'}
        </button>
      </form>
      {save.error && <p role="alert" style={{ margin: '8px 0 0', fontSize: 13, color: C.red }}>{(save.error as Error).message}</p>}
    </div>
  );
}
