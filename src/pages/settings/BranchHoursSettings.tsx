import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCheck } from '@fortawesome/free-solid-svg-icons';
import { patchSetting } from '../../api/settings.js';
import { useToast } from '../../components/common/Toast.js';
import type { CompanyBranch } from '../../types/index.js';
import { DEFAULT_CLOSE_MINUTE, DEFAULT_OPEN_DAYS, DEFAULT_OPEN_MINUTE, branchHoursProblem, hasBranchHours } from '../branches/branchHours.js';
import { clock } from '../planner/timeline.js';

// Settings → Working day → Opening hours: each branch's opening days and
// hours. The Operations Planner greys the rest and never plans anything there
// (server rule `branchTimeProblems`). A branch without hours has no branch limit.

const C = { text: '#0f172a', muted: '#64748b', border: '#e2e8f0', accent: '#5a67d8', accentLight: '#eef2ff', red: '#b91c1c' };
const DAY_SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
/** Opening / closing times offered: every half hour from 5 AM to 11 PM. */
const TIME_OPTIONS = Array.from({ length: 37 }, (_, i) => 5 * 60 + i * 30);
const BRANCHES_SETTING = 'company_branches';

interface Row { on: boolean; days: number[]; open: number; close: number }

const rowOf = (b: CompanyBranch): Row => ({
  on: hasBranchHours(b),
  days: b.openDays?.length ? b.openDays : DEFAULT_OPEN_DAYS,
  open: b.openMinute ?? DEFAULT_OPEN_MINUTE,
  close: b.closeMinute ?? DEFAULT_CLOSE_MINUTE,
});
const stored = (r: Row) => (r.on ? { openDays: [...r.days].sort(), openMinute: r.open, closeMinute: r.close } : { openDays: null, openMinute: null, closeMinute: null });

export default function BranchHoursSettings({ branches }: { branches: CompanyBranch[] }) {
  const qc = useQueryClient();
  const { showToast } = useToast();
  const initial = useMemo(() => branches.map(rowOf), [branches]);
  const [rows, setRows] = useState<Row[]>(initial);
  useEffect(() => { setRows(initial); }, [initial]);
  const set = (i: number, patch: Partial<Row>) => setRows(rs => rs.map((r, j) => (j === i ? { ...r, ...patch } : r)));

  const problems = rows.map(r => (r.on ? branchHoursProblem({ openDays: r.days, openMinute: r.open, closeMinute: r.close }) : null));
  const changed = JSON.stringify(rows.map(stored)) !== JSON.stringify(initial.map(stored));
  const canSave = changed && problems.every(p => !p);
  const save = useMutation({
    // The whole branch list is one setting — keep every other field as it is.
    mutationFn: () => patchSetting(BRANCHES_SETTING, branches.map((b, i) => ({ ...b, ...stored(rows[i]) })) as unknown as Record<string, unknown>[]),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['settings'] }); showToast('Saved'); },
  });

  if (!branches.length) return <p style={{ fontSize: 13, color: C.muted }}>Add a branch first (Settings → Company → Branches).</p>;
  return (
    <form onSubmit={e => { e.preventDefault(); if (canSave) save.mutate(); }} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {branches.map((b, i) => {
        const r = rows[i];
        if (!r) return null;
        return (
          <div key={b.id ?? b.name} style={{ padding: 16, background: '#fff', border: `1px solid ${C.border}`, borderRadius: 12, display: 'flex', flexDirection: 'column', gap: 12 }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14, fontWeight: 700, color: C.text, cursor: 'pointer', minHeight: 28 }}>
              <input type="checkbox" checked={r.on} onChange={e => set(i, { on: e.target.checked })} style={{ width: 16, height: 16 }} />
              {b.name}
            </label>
            {!r.on ? (
              <span style={{ fontSize: 13, color: C.muted }}>No opening hours set — the planner goes by each class’s and teacher’s own hours.</span>
            ) : (
              <>
                <div role="group" aria-label={`${b.name} opening days`} style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {DAY_SHORT.map((d, day) => {
                    const on = r.days.includes(day);
                    return (
                      <button key={d} type="button" aria-pressed={on} onClick={() => set(i, { days: on ? r.days.filter(x => x !== day) : [...r.days, day] })}
                        style={{ minWidth: 56, minHeight: 32, padding: '0 10px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 4, borderRadius: 8, fontSize: 13, fontWeight: 600, fontFamily: 'inherit', cursor: 'pointer',
                          border: `1px solid ${on ? C.accent : C.border}`, background: on ? C.accentLight : '#fff', color: on ? C.accent : C.muted }}>
                        {on && <FontAwesomeIcon icon={faCheck} style={{ fontSize: 10 }} />}{d}
                      </button>
                    );
                  })}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', fontSize: 13, color: C.text }}>
                  <span>Open</span>
                  <TimeSelect label={`${b.name} opens`} value={r.open} onChange={v => set(i, { open: v })} />
                  <span>to</span>
                  <TimeSelect label={`${b.name} closes`} value={r.close} onChange={v => set(i, { close: v })} />
                </div>
                {problems[i] && <p role="alert" style={{ margin: 0, fontSize: 12, color: C.red }}>{problems[i]}</p>}
              </>
            )}
          </div>
        );
      })}
      <div>
        <button type="submit" disabled={!canSave || save.isPending}
          style={{ minHeight: 36, padding: '0 16px', border: 'none', borderRadius: 8, background: C.accent, color: '#fff', fontSize: 13, fontWeight: 600, fontFamily: 'inherit', opacity: !canSave || save.isPending ? 0.5 : 1, cursor: !canSave || save.isPending ? 'default' : 'pointer' }}>
          {save.isPending ? 'Saving…' : 'Save opening hours'}
        </button>
        {save.error && <p role="alert" style={{ margin: '8px 0 0', fontSize: 13, color: C.red }}>{(save.error as Error).message}</p>}
      </div>
    </form>
  );
}

function TimeSelect({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  return (
    <select aria-label={label} value={value} onChange={e => onChange(Number(e.target.value))}
      style={{ minHeight: 32, padding: '0 8px', fontSize: 13, border: '1px solid #cbd5e1', borderRadius: 8, fontFamily: 'inherit', background: '#fff' }}>
      {TIME_OPTIONS.map(t => <option key={t} value={t}>{clock(t)}</option>)}
    </select>
  );
}
