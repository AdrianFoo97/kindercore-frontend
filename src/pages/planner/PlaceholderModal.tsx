import { useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faTrash, faUserClock, faXmark } from '@fortawesome/free-solid-svg-icons';
import type { Placeholder, PlaceholderInput } from '../../api/planner.js';
import type { Classroom, PlannerSubject, Teacher } from '../../types/index.js';
import { DEFAULT_LUNCH_MINUTES, lunchProblem } from '../../utils/lunchBreak.js';
import Segmented from './Segmented.js';
import { lunchChoice, splitLabel } from './planningDetails.js';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import { C, inputStyle, selectStyle } from './plannerStyle.js';
import { freeColor } from './placeholderColor.js';
import { clock } from './timeline.js';
import { TIME_CHOICES } from '../../utils/timeChoices.js';

// Operations Planner → a placeholder teacher ("Teacher A" — not hired yet):
// what the planner needs to plan them like a teacher (subjects / classes they
// may teach, working hours, days, lunch) — made right here while planning.
// An existing one can be handed to a real teacher ("Replace with…").

const DAY_SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
/** Working-hour choices: 6 AM – 9 PM, every half hour. */
const TIMES = TIME_CHOICES;
const label: React.CSSProperties = { fontSize: 11, fontWeight: 600, color: C.muted, marginBottom: 6, display: 'block', textTransform: 'uppercase', letterSpacing: 0.5 };

export default function PlaceholderModal({ placeholder, branchId, subjects, classrooms, realTeachers, takenColors, onClose, onSave, onDelete, onReplace, lunchDefault = DEFAULT_LUNCH_MINUTES }: {
  /** Null = a new one. */
  placeholder: Placeholder | null;
  branchId: string;
  subjects: PlannerSubject[]; classrooms: Classroom[];
  /** Real teachers at this branch — who can take over. */
  realTeachers: Teacher[];
  /** Colours every teacher (and placeholder) already has — a new one gets a different one. */
  takenColors: string[];
  onClose: () => void;
  onSave: (d: PlaceholderInput) => void;
  onDelete?: () => void;
  onReplace?: (teacherId: string) => void;
  /** The school's default lunch length (Settings → Lunch break) — the split's options when it has none of its own. */
  lunchDefault?: number;
}) {
  const { isMobile } = useIsMobile();
  const [name, setName] = useState(placeholder?.name ?? '');
  // The colour is the system's: one no other teacher has (kept when editing).
  const [color] = useState(() => placeholder?.color ?? freeColor(takenColors));
  // Everything ticked to start — untick what they may not teach. (Saved empty = any, so an old "any" shows all ticked.)
  const [subjectIds, setSubjectIds] = useState<string[]>(placeholder?.allowedSubjectIds?.length ? placeholder.allowedSubjectIds : subjects.map(s => s.id));
  const [classIds, setClassIds] = useState<string[]>(placeholder?.allowedClassroomIds?.length ? placeholder.allowedClassroomIds : classrooms.map(c => c.id));
  const [start, setStart] = useState(placeholder?.workStartMinute ?? 8 * 60 + 30);
  const [end, setEnd] = useState(placeholder?.workEndMinute ?? 17 * 60 + 30);
  const [days, setDays] = useState<number[]>(placeholder?.workDays ?? [0, 1, 2, 3, 4]);
  const [ownLunch, setOwnLunch] = useState(placeholder?.lunchBreakMinutes != null);
  const [lunchText, setLunchText] = useState(placeholder?.lunchBreakMinutes != null ? String(placeholder.lunchBreakMinutes) : String(lunchDefault));
  const [replaceWith, setReplaceWith] = useState('');
  // How its lunch is split (FB-126; BR-PLAN-99): a placeholder isn't HR's, so the planner sets both the length and the split.
  const [lunchParts, setLunchParts] = useState<number | null>(null);
  const lunchTextProblem = ownLunch ? lunchProblem(lunchText) : null;
  const lunchMinutes = ownLunch ? Number(lunchText) : lunchDefault;
  const choice = lunchTextProblem ? null : lunchChoice(lunchMinutes, placeholder?.lunchParts, lunchParts);

  const problem = !name.trim() ? 'Give the placeholder a name (e.g. Teacher A).'
    : end <= start ? 'Working hours must end after they start.'
    : !days.length ? 'Pick at least one working day.'
    : subjects.length && !subjectIds.length ? 'Tick at least one subject they may teach.'
    : classrooms.length && !classIds.length ? 'Tick at least one class they may teach.'
    : lunchTextProblem;
  const save = () => {
    if (problem) return;
    const lengthChanged = !!placeholder && (ownLunch ? Number(lunchText) : null) !== (placeholder.lunchBreakMinutes ?? null);
    onSave({
      name: name.trim(), color, branchIds: placeholder?.branchIds?.length ? placeholder.branchIds : [branchId],
      allowedSubjectIds: subjectIds, allowedClassroomIds: classIds, workStartMinute: start, workEndMinute: end, workDays: days,
      lunchBreakMinutes: ownLunch ? Number(lunchText) : null,
      // The split as shown is sent when picked, for a new placeholder, or when the length changes (the planner sets both here).
      // A save that keeps the length leaves a saved split that has fallen back as it is, never rewritten (BR-PLAN-103).
      ...(lunchParts !== null || !placeholder || lengthChanged ? { lunchParts: choice && choice.offered.length ? choice.chosen : 1 } : {}),
    });
  };
  const toggle = (list: string[], id: string) => (list.includes(id) ? list.filter(x => x !== id) : [...list, id]);

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(0,0,0,0.35)' }}
      onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div role="dialog" aria-label={placeholder ? 'Edit placeholder' : 'New placeholder'} style={{ width: 480, maxWidth: 'calc(100vw - 32px)', maxHeight: 'calc(100vh - 32px)', overflowY: 'auto', background: C.card, borderRadius: 14, boxShadow: '0 12px 40px rgba(0,0,0,0.18)' }}>
        <div style={{ padding: '16px 20px', borderBottom: `1px solid ${C.border}`, display: 'flex', alignItems: 'center', gap: 8 }}>
          <FontAwesomeIcon icon={faUserClock} style={{ color: C.muted }} />
          <span style={{ flex: 1, fontSize: 15, fontWeight: 700, color: C.text }}>{placeholder ? 'Edit placeholder' : 'New placeholder teacher'}</span>
          <button aria-label="Close" title="Close" onClick={onClose} style={{ background: '#f1f5f9', border: 'none', cursor: 'pointer', color: C.muted, width: 28, height: 28, borderRadius: 6 }}>
            <FontAwesomeIcon icon={faXmark} style={{ fontSize: 12 }} />
          </button>
        </div>

        <div style={{ padding: '20px 24px', display: 'flex', flexDirection: 'column', gap: 16 }}>
          {!placeholder && <p style={{ margin: 0, fontSize: 13, color: C.muted }}>A stand-in for a teacher not hired yet. It’s planned like a teacher — and never shows in HR or payroll. Replace it with a real teacher later.</p>}
          <div style={{ display: 'flex', gap: 12, alignItems: 'flex-end' }}>
            <div style={{ flex: 1 }}>
              <label htmlFor="ph-name" style={label}>Name</label>
              <input id="ph-name" autoFocus placeholder="e.g. Teacher A" value={name} onChange={e => setName(e.target.value)} style={{ ...inputStyle, padding: '10px 12px', fontSize: 14 }} />
            </div>
            <span aria-label="Colour (set automatically)" title="Set automatically — different from every other teacher" style={{ width: 22, height: 22, borderRadius: '50%', background: color, marginBottom: 9, flexShrink: 0 }} />
          </div>

          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
            <div style={{ width: 120 }}>
              <label htmlFor="ph-start" style={label}>Starts</label>
              <select id="ph-start" value={start} onChange={e => setStart(Number(e.target.value))} style={{ ...selectStyle, height: 40 }}>
                {TIMES.map(m => <option key={m} value={m}>{clock(m)}</option>)}
              </select>
            </div>
            <div style={{ width: 120 }}>
              <label htmlFor="ph-end" style={label}>Ends</label>
              <select id="ph-end" value={end} onChange={e => setEnd(Number(e.target.value))} style={{ ...selectStyle, height: 40 }}>
                {TIMES.map(m => <option key={m} value={m}>{clock(m)}</option>)}
              </select>
            </div>
            <div style={{ flex: 1, minWidth: 200 }}>
              <span style={label}>Days</span>
              <div style={{ display: 'flex', gap: 4 }}>
                {DAY_SHORT.map((d, i) => {
                  const on = days.includes(i);
                  return (
                    <button key={d} type="button" aria-pressed={on} onClick={() => setDays(on ? days.filter(x => x !== i) : [...days, i].sort())}
                      style={{ flex: 1, minHeight: 36, fontSize: 12, fontWeight: 700, borderRadius: 8, border: on ? 'none' : `1.5px solid ${C.border}`, background: on ? C.primary : C.card, color: on ? '#fff' : C.muted, cursor: 'pointer' }}>{d}</button>
                  );
                })}
              </div>
            </div>
          </div>

          <div>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 13, color: C.text, cursor: 'pointer' }}>
              <input type="checkbox" checked={ownLunch} onChange={e => setOwnLunch(e.target.checked)} style={{ width: 16, height: 16, accentColor: C.primary }} />
              Different lunch break from the default
            </label>
            {ownLunch && (
              <div style={{ marginTop: 6, display: 'flex', alignItems: 'center', gap: 8 }}>
                <input aria-label="Lunch break in minutes" inputMode="numeric" value={lunchText} onChange={e => setLunchText(e.target.value)} style={{ ...inputStyle, width: 80, padding: '8px 10px', fontSize: isMobile ? 16 : undefined }} />
                <span style={{ fontSize: 13, color: C.muted }}>minutes</span>
              </div>
            )}
            {lunchTextProblem && <p role="alert" style={{ margin: '6px 0 0', fontSize: 12, color: '#b91c1c' }}>{lunchTextProblem}</p>}
            {/* "Plan lunch as" follows what's typed; a length with a problem turns it off (its reason is above). */}
            {(lunchTextProblem || lunchMinutes > 0) && (
              <div style={{ marginTop: 12 }}>
                <span style={label}>Plan lunch as</span>
                {choice?.onlyOne
                  ? <p style={{ margin: 0, fontSize: 13, color: '#475569' }}>{choice.onlyOne}</p>
                  : (
                    <>
                      <Segmented label="Plan lunch as" fit={!isMobile} height={isMobile ? 44 : undefined}
                        options={(choice?.offered.length ? choice.offered : [1]).map(n => ({ key: n, text: choice ? splitLabel(lunchMinutes, n) : 'One break', disabled: !choice }))}
                        isOn={n => !!choice && n === choice.chosen} onPick={n => setLunchParts(n)} />
                      {choice && <p style={{ margin: '6px 0 0', fontSize: 12, color: C.muted }}>Parts are equal and at least 15 min.</p>}
                    </>
                  )}
              </div>
            )}
          </div>

          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
            <PickList title="May teach — subjects" hint="Untick what they may not teach" items={subjects} picked={subjectIds} onToggle={id => setSubjectIds(toggle(subjectIds, id))} />
            <PickList title="May teach — classes" hint="Untick what they may not teach" items={classrooms} picked={classIds} onToggle={id => setClassIds(toggle(classIds, id))} />
          </div>

          {placeholder && onReplace && (
            <div style={{ padding: 12, borderRadius: 10, background: '#f8fafc', border: `1px solid ${C.border}` }}>
              <label htmlFor="ph-replace" style={label}>Replace with a real teacher</label>
              <div style={{ display: 'flex', gap: 8 }}>
                <select id="ph-replace" value={replaceWith} onChange={e => setReplaceWith(e.target.value)} style={{ ...selectStyle, height: 36, flex: 1 }}>
                  <option value="">Choose a teacher…</option>
                  {[...realTeachers].sort((a, b) => a.name.localeCompare(b.name)).map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
                </select>
                <button type="button" disabled={!replaceWith} onClick={() => onReplace(replaceWith)}
                  style={{ padding: '0 14px', fontSize: 12, fontWeight: 600, borderRadius: 8, border: 'none', background: replaceWith ? C.primary : '#cbd5e1', color: '#fff', cursor: replaceWith ? 'pointer' : 'default' }}>Replace</button>
              </div>
              <span style={{ display: 'block', marginTop: 4, fontSize: 12, color: C.muted }}>All of {placeholder.name}’s lessons this week go to them — refused, with the reason, if any would break a rule.</span>
            </div>
          )}

          {/* The lunch length's own problem shows under its field. */}
          {problem && problem !== lunchTextProblem && <p role="alert" style={{ margin: 0, fontSize: 12, color: '#b91c1c' }}>{problem}</p>}
        </div>

        <div style={{ padding: '14px 24px', borderTop: `1px solid ${C.border}`, display: 'flex', alignItems: 'center', gap: 8 }}>
          {onDelete && (
            <button type="button" onClick={onDelete} style={{ background: 'none', border: 'none', cursor: 'pointer', color: C.danger, fontSize: 12, fontWeight: 600, padding: '8px 12px', borderRadius: 6, display: 'flex', alignItems: 'center', gap: 5 }}>
              <FontAwesomeIcon icon={faTrash} /> Delete
            </button>
          )}
          <div style={{ flex: 1 }} />
          <button type="button" onClick={onClose} style={{ padding: '9px 18px', fontSize: 12, fontWeight: 600, borderRadius: 8, border: `1px solid ${C.border}`, background: C.card, color: C.text, cursor: 'pointer' }}>Cancel</button>
          <button type="button" onClick={save} disabled={!!problem} title={problem ?? undefined}
            style={{ padding: '9px 20px', fontSize: 12, fontWeight: 600, borderRadius: 8, border: 'none', background: problem ? '#cbd5e1' : C.primary, color: '#fff', cursor: problem ? 'default' : 'pointer' }}>
            {placeholder ? 'Save' : 'Add'}
          </button>
        </div>
      </div>
    </div>
  );
}

/** A short tick list (the list can grow, so not chips). */
function PickList({ title, hint, items, picked, onToggle }: { title: string; hint: string; items: { id: string; name: string }[]; picked: string[]; onToggle: (id: string) => void }) {
  return (
    <div style={{ flex: '1 1 180px', minWidth: 0 }}>
      <span style={label}>{title}</span>
      <div style={{ maxHeight: 140, overflowY: 'auto', border: `1px solid ${C.border}`, borderRadius: 8, padding: 4 }}>
        {items.length === 0 && <div style={{ padding: 6, fontSize: 12, color: C.muted }}>None at this branch yet.</div>}
        {[...items].sort((a, b) => a.name.localeCompare(b.name)).map(i => (
          <label key={i.id} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '4px 6px', fontSize: 13, color: C.text, cursor: 'pointer', borderRadius: 6 }}>
            <input type="checkbox" checked={picked.includes(i.id)} onChange={() => onToggle(i.id)} style={{ width: 15, height: 15, accentColor: C.primary }} />
            {i.name}
          </label>
        ))}
      </div>
      <span style={{ display: 'block', marginTop: 4, fontSize: 11, color: C.muted }}>{hint}</span>
    </div>
  );
}
