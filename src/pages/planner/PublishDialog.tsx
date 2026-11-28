import { useState } from 'react';
import ConfirmDialog from '../../components/common/ConfirmDialog.js';
import { firstOfNextYear, publishDateProblem, startOfDay } from './publishing.js';

// Operations Planner → Publish: now, or on a date (e.g. next year's timetable
// from 1 Jan — the current one stays live until then). Only one timetable is
// published per branch; the one before becomes past.

export default function PublishDialog({ name, branchName, current, onPublish, onCancel }: {
  name: string; branchName: string | null;
  /** The branch's published timetable now (it becomes past). */
  current: string | null;
  onPublish: (at: Date | null) => void;
  onCancel: () => void;
}) {
  const [when, setWhen] = useState<'now' | 'date'>('now');
  const [date, setDate] = useState(firstOfNextYear());
  const problem = when === 'date' ? publishDateProblem(date) : null;
  const branch = branchName ?? 'this branch';
  return (
    <ConfirmDialog title={`Publish “${name}”?`} confirmLabel={when === 'now' ? 'Publish' : 'Schedule'} disabled={!!problem}
      onConfirm={() => onPublish(when === 'now' ? null : startOfDay(date))} onCancel={onCancel}
      message={
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <label style={{ display: 'flex', gap: 8, alignItems: 'flex-start', cursor: 'pointer', fontSize: 14, color: '#0f172a' }}>
            <input type="radio" name="publish-when" checked={when === 'now'} onChange={() => setWhen('now')} style={{ marginTop: 3 }} />
            <span><b>Now</b><br /><span style={{ fontSize: 13, color: '#64748b' }}>It becomes {branch}’s timetable straight away{current ? ` — “${current}” becomes past.` : '.'}</span></span>
          </label>
          <label style={{ display: 'flex', gap: 8, alignItems: 'flex-start', cursor: 'pointer', fontSize: 14, color: '#0f172a' }}>
            <input type="radio" name="publish-when" checked={when === 'date'} onChange={() => setWhen('date')} style={{ marginTop: 3 }} />
            <span style={{ flex: 1 }}>
              <b>On a date</b><br />
              <span style={{ fontSize: 13, color: '#64748b' }}>{current ? `“${current}” stays live until then.` : 'It goes live by itself on that day.'}</span>
              {when === 'date' && (
                <input type="date" aria-label="Publish on" value={date} onChange={e => setDate(e.target.value)}
                  style={{ display: 'block', marginTop: 6, minHeight: 36, padding: '4px 10px', fontSize: 14, border: `1px solid ${problem ? '#b91c1c' : '#cbd5e1'}`, borderRadius: 8, fontFamily: 'inherit' }} />
              )}
              {problem && <span role="alert" style={{ display: 'block', marginTop: 4, fontSize: 12, color: '#b91c1c' }}>{problem}</span>}
            </span>
          </label>
        </div>
      } />
  );
}
