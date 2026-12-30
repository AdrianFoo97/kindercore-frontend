import { useEffect, useId, useRef, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faArrowUpRightFromSquare, faCheck, faCircleExclamation, faCircleInfo, faGripVertical, faLink, faPen, faPlus, faXmark } from '@fortawesome/free-solid-svg-icons';
import { patchSetting } from '../api/settings.js';
import FormModal from '../components/common/FormModal.js';
import { useIsMobile } from '../hooks/useIsMobile.js';
import { type ChecklistItem, MAX_DESCRIPTION_LENGTH, checklistItemProblem, isExternalLink, storedLinksOf } from './checklistItems.js';
import { WHEN_CHOICES, type WhenChoice, isWhenUnit, whenChoiceOf, whenNumberProblem, whenOf, whenProblemsLine } from './staffOnboarding/periods.js';

// Settings → a checklist template (student onboarding, HR's list, a new
// joiner's own list). Each step is text, an optional description (shown on
// hover / tap where it's ticked) and an optional button with a link. Steps
// are added and edited in a pop-up; Save sends the whole list.

const C = {
  text: '#1a1f36', sub: '#3c4257', muted: '#64748b', border: '#e2e8f0', soft: '#f8fafc',
  accent: '#4f5bd5', accentSoft: '#eef2ff', danger: '#b91c1c', ok: '#15803d',
};
/** Index used while adding a step (not a real row). */
const NEW = -1;

/** Which staff list a timed editor is for (FB-109): Before start is HR's only. Students never pass one. */
export type TimedList = 'hr' | 'own';

/**
 * A step while it's being edited. Its When is the unit select's `choice` and the number box's `numberText`, kept exactly
 * as typed (FB-141, BR-ONB-51). The text is set aside, not dropped, while Any time or Before start is chosen, so switching
 * back to a unit restores it; saved as Any time it goes.
 */
type EditorItem = Omit<ChecklistItem, 'when'> & { choice: WhenChoice; numberText: string };

const BLANK: EditorItem = { task: '', choice: 'any', numberText: '' };

const toEditor = ({ when, ...it }: ChecklistItem): EditorItem => {
  const shown = whenChoiceOf(when);
  return typeof shown === 'string' ? { ...it, choice: shown, numberText: '' } : { ...it, choice: shown.unit, numberText: String(shown.n) };
};
/** The typed number's problem while a unit is chosen. */
const numberProblem = (it: EditorItem) => (isWhenUnit(it.choice) ? whenNumberProblem(it.numberText, it.choice) : null);
/** What's saved: Any time has no When; a unit only with a valid number (Save is off until then). */
const toSaved = ({ choice, numberText, ...it }: EditorItem): ChecklistItem => {
  if (choice === 'any') return it;
  if (choice === 'beforeStart') return { ...it, when: 'beforeStart' };
  return whenNumberProblem(numberText, choice) ? it : { ...it, when: whenOf(choice, Number(numberText.trim())) };
};

export default function ChecklistEditor({ settingKey, initialItems, isAdmin, onSaved, timed }: {
  settingKey: string; initialItems: ChecklistItem[]; isAdmin: boolean; onSaved: () => void;
  /** Staff onboarding's two lists: each step gets a When (UI-CONVENTIONS §5 "Settings → Staff onboarding"). */
  timed?: TimedList;
}) {
  const { isMobile } = useIsMobile();
  const [items, setItems] = useState<EditorItem[]>(() => initialItems.map(toEditor));
  const [editing, setEditing] = useState<number | null>(null);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');
  const [dragOver, setDragOver] = useState<number | null>(null);
  const dragIdx = useRef<number | null>(null);

  const change = (next: EditorItem[]) => { setItems(next); setDirty(true); setSaved(false); };
  const commit = (item: EditorItem) => {
    change(editing === NEW ? [...items, item] : items.map((it, i) => (i === editing ? item : it)));
    setEditing(null);
  };
  const drop = (target: number) => {
    const from = dragIdx.current;
    setDragOver(null); dragIdx.current = null;
    if (from === null || from === target) return;
    const next = [...items];
    const [moved] = next.splice(from, 1);
    next.splice(target, 0, moved);
    change(next);
  };
  const save = async () => {
    setSaving(true); setError('');
    try {
      await patchSetting(settingKey, items.map(toSaved) as unknown as Record<string, unknown>[]);
      setDirty(false); setSaved(true); onSaved();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Couldn’t save.');
    } finally {
      setSaving(false);
    }
  };

  // A When that can't be saved keeps Save off — its row says why, and the footer which steps (never a silent change to
  // what was typed).
  const whenProblems = timed ? whenProblemsLine(items.flatMap((it, i) => { const problem = numberProblem(it); return problem ? [{ step: i + 1, problem }] : []; })) : null;
  const offSave = saving || !!whenProblems;

  return (
    <div style={s.card}>
      {items.length === 0 && <p style={{ margin: 0, fontSize: 13, color: C.muted }}>No steps yet.</p>}
      <ol style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
        {items.map((it, idx) => (
          <li key={idx}
            draggable={isAdmin}
            onDragStart={() => { dragIdx.current = idx; }}
            onDragOver={e => { e.preventDefault(); setDragOver(idx); }}
            onDragLeave={() => setDragOver(null)}
            onDrop={() => drop(idx)}
            style={{ ...s.row, ...(dragOver === idx ? { borderColor: C.accent, background: C.accentSoft } : {}) }}>
            {isAdmin && <FontAwesomeIcon icon={faGripVertical} title="Drag to reorder" style={{ color: C.muted, cursor: 'grab', fontSize: 12, marginTop: 4 }} />}
            <span style={s.num}>{idx + 1}.</span>
            <div style={{ flex: 1, minWidth: 0 }}>
              {/* A phone row's When runs on under Edit / Remove: the text is at least their height, so it starts below them. */}
              <div style={{ fontSize: 14, color: C.text, lineHeight: 1.45, minHeight: timed && isMobile && isAdmin ? ICON_BTN : undefined }}>{it.task}</div>
              {it.description && <div style={s.desc}>{it.description}</div>}
              {it.linkLabel && it.linkUrl && (
                <div style={s.linkLine}>
                  <FontAwesomeIcon icon={faLink} style={{ fontSize: 10 }} />
                  <span style={{ fontWeight: 600, color: C.sub }}>{it.linkLabel}</span>
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0 }}>→ {it.linkUrl}</span>
                  {isExternalLink(it.linkUrl) && <FontAwesomeIcon icon={faArrowUpRightFromSquare} style={{ fontSize: 9 }} />}
                </div>
              )}
              {timed && isMobile && <WhenField item={it} timed={timed} mobile disabled={!isAdmin} onChange={next => change(items.map((x, i) => (i === idx ? next : x)))} />}
            </div>
            {timed && !isMobile && <WhenField item={it} timed={timed} disabled={!isAdmin} onChange={next => change(items.map((x, i) => (i === idx ? next : x)))} />}
            {isAdmin && (
              <>
                <button type="button" onClick={() => setEditing(idx)} aria-label={`Edit “${it.task}”`} title="Edit" style={s.iconBtn}><FontAwesomeIcon icon={faPen} /></button>
                <button type="button" onClick={() => change(items.filter((_, i) => i !== idx))} aria-label={`Remove “${it.task}”`} title="Remove" style={s.iconBtn}><FontAwesomeIcon icon={faXmark} /></button>
              </>
            )}
          </li>
        ))}
      </ol>

      {isAdmin && (
        <>
          <button type="button" onClick={() => setEditing(NEW)} style={s.addBtn}>
            <FontAwesomeIcon icon={faPlus} /> Add step
          </button>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 12, marginTop: 16, flexWrap: 'wrap' }}>
            {error && <span role="alert" style={{ fontSize: 12, color: C.danger, marginRight: 'auto' }}>{error}</span>}
            {!error && whenProblems && (
              <span role={whenProblems.wrong ? 'alert' : 'status'} style={{ fontSize: 12, color: whenProblems.wrong ? C.danger : C.muted, marginRight: 'auto' }}>{whenProblems.text}</span>
            )}
            {!error && !whenProblems && <span role="status" style={{ fontSize: 13, color: saved ? C.ok : C.muted, marginRight: 'auto' }}>
              {saved ? <><FontAwesomeIcon icon={faCheck} /> Saved</> : dirty ? 'Unsaved changes' : ''}
            </span>}
            <button type="button" onClick={save} disabled={offSave} title={whenProblems?.text}
              style={{ ...s.saveBtn, opacity: offSave ? 0.5 : 1, cursor: offSave ? 'default' : 'pointer' }}>
              {saving ? 'Saving…' : 'Save changes'}
            </button>
          </div>
        </>
      )}

      {editing !== null && (
        <StepDialog initial={editing === NEW ? BLANK : items[editing]} isNew={editing === NEW} timed={timed} storedLinks={storedLinksOf(initialItems)}
          onCancel={() => setEditing(null)} onDone={commit} />
      )}
    </div>
  );
}

/** Adding or editing one step: its text, an optional description and an optional link button. */
function StepDialog({ initial, isNew, timed, storedLinks, onCancel, onDone }: {
  initial: EditorItem; isNew: boolean; timed?: TimedList; onCancel: () => void; onDone: (item: EditorItem) => void;
  /** The links on the saved list: one may stay as it is, even an old http one (the server's rule). */
  storedLinks: ReadonlySet<string>;
}) {
  const [draft, setDraft] = useState<EditorItem>(initial);
  const [showLink, setShowLink] = useState(!!(initial.linkLabel || initial.linkUrl));
  const [touched, setTouched] = useState(false);
  const problem = checklistItemProblem(draft, storedLinks);
  const whenOff = !!timed && !!numberProblem(draft);
  const finish = () => {
    setTouched(true);
    if (problem || whenOff) return;
    // The When goes through as it is in the draft — a set-aside number too (BR-ONB-51).
    const item: EditorItem = timed ? { task: draft.task.trim(), choice: draft.choice, numberText: draft.numberText } : { ...BLANK, task: draft.task.trim() };
    if (draft.description?.trim()) item.description = draft.description.trim();
    if (draft.linkLabel?.trim() || draft.linkUrl?.trim()) { item.linkLabel = draft.linkLabel!.trim(); item.linkUrl = draft.linkUrl!.trim(); }
    onDone(item);
  };
  const descLength = (draft.description ?? '').trim().length;

  return (
    <FormModal title={isNew ? 'Add step' : 'Edit step'} onClose={onCancel} width={520}
      primary={{ label: isNew ? 'Add step' : 'Done', onClick: finish, disabled: !!problem || whenOff }}>
      <label style={s.label} htmlFor="step-text">Step</label>
      <input id="step-text" autoFocus value={draft.task} placeholder="e.g. Fill in the EPF form"
        onChange={e => setDraft({ ...draft, task: e.target.value })}
        onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); finish(); } }} style={s.input} />

      {timed && (
        <>
          <label style={{ ...s.label, marginTop: 16 }} htmlFor="step-when">When</label>
          <WhenField item={draft} timed={timed} inDialog id="step-when" onChange={setDraft} />
        </>
      )}

      <label style={{ ...s.label, marginTop: 16 }} htmlFor="step-desc">Description <span style={s.optional}>(optional)</span></label>
      <textarea id="step-desc" rows={3} value={draft.description ?? ''} placeholder="More detail — shown when someone hovers over the step (taps it on a phone)."
        onChange={e => setDraft({ ...draft, description: e.target.value })}
        style={{ ...s.input, minHeight: 80, padding: '8px 10px', resize: 'vertical' }} />
      <div style={{ fontSize: 12, color: descLength > MAX_DESCRIPTION_LENGTH ? C.danger : C.muted, textAlign: 'right', marginTop: 4 }}>
        {descLength} / {MAX_DESCRIPTION_LENGTH}
      </div>

      {showLink ? (
        <div style={{ marginTop: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={s.label}>Button <span style={s.optional}>(optional)</span></span>
            <button type="button" onClick={() => { setShowLink(false); setDraft(({ linkLabel: _l, linkUrl: _u, ...rest }) => rest); }} style={s.linkBtn}>Remove button</button>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 8 }}>
            <input aria-label="Button label" value={draft.linkLabel ?? ''} placeholder="Label, e.g. Open form"
              onChange={e => setDraft({ ...draft, linkLabel: e.target.value })} style={s.input} />
            <input aria-label="Link" value={draft.linkUrl ?? ''} placeholder="https://… or /page-in-the-app"
              onChange={e => setDraft({ ...draft, linkUrl: e.target.value })} onBlur={() => setTouched(true)} style={s.input} />
          </div>
          <p style={{ margin: '4px 0 0', fontSize: 12, color: C.muted }}>Web links open in a new tab; app pages open in place.</p>
        </div>
      ) : (
        <button type="button" onClick={() => setShowLink(true)} style={{ ...s.linkBtn, marginTop: 8 }}>
          <FontAwesomeIcon icon={faLink} /> Add a button with a link
        </button>
      )}

      {touched && problem && draft.task.trim() && <p role="alert" style={{ margin: '12px 0 0', fontSize: 13, color: C.danger }}>{problem}</p>}
    </FormModal>
  );
}

// The When control's sizes (FB-141 design): a fixed slot on a desktop row so the rows line up; wider on a phone and in
// the step pop-up — there on a computer at the height and text size of the pop-up's Step box (s.input).
const WHEN_ROW = { select: 120, box: 64, height: 36, font: 13 };
const WHEN_DIALOG = { select: 160, box: 72, height: 38, font: 14 };
const WHEN_PHONE = { select: 152, box: 72, height: 44, font: 16 };
const WHEN_GAP = 8;
const ROW_GAP = 8;
const ICON_BTN = 32;
/** A step row's Edit and Remove buttons, beside the step's text — a phone row's When slot runs on under them. */
const ROW_ACTIONS_W = 2 * (ICON_BTN + ROW_GAP);

/**
 * A step's When (FB-109, FB-141; UI-CONVENTIONS §5 "Settings → Staff onboarding"): a unit select — Any time, Before start
 * (HR's list), Day, Week, Month — then, for a unit, its number: "Week [6]". What's typed stays as typed; under it, grey
 * "Enter a number." while empty, red "Use a whole number from 1 to ⟨365 / 52 / 12⟩." while wrong (BR-ONB-51).
 */
function WhenField({ item, timed, onChange, mobile = false, inDialog = false, disabled = false, id }: {
  item: EditorItem; timed: TimedList; onChange: (next: EditorItem) => void;
  mobile?: boolean; inDialog?: boolean; disabled?: boolean; id?: string;
}) {
  const { isMobile } = useIsMobile();
  const reasonId = useId();
  const box = useRef<HTMLInputElement>(null);
  // A unit picked with nothing typed yet: the number box takes focus once it's drawn.
  const focusBox = useRef(false);
  useEffect(() => {
    if (!focusBox.current) return;
    focusBox.current = false;
    box.current?.focus();
  }, [item.choice]);

  const unit = isWhenUnit(item.choice) ? item.choice : null;
  const problem = numberProblem(item);
  const wrong = problem?.kind === 'wrong';
  const roomy = mobile || inDialog || isMobile;
  const size = mobile || isMobile ? WHEN_PHONE : inDialog ? WHEN_DIALOG : WHEN_ROW;
  // A phone row (admin): the text column is narrow beside Edit / Remove, so the When slot (controls and reason) runs on
  // under them to the row's padding. A read-only row has no buttons and keeps the plain column. Only a row narrower than
  // the slot shrinks the select below its width.
  const underActions = mobile && !disabled;
  const reasonPlace: React.CSSProperties | undefined = roomy ? undefined : { display: 'flex', justifyContent: 'flex-end' };
  // Before start: HR's list; on their own list only for a step that already has it, labelled to move off.
  const choices = WHEN_CHOICES.filter(c => c.value !== 'beforeStart' || timed === 'hr' || item.choice === 'beforeStart');
  const control: React.CSSProperties = {
    height: size.height, borderRadius: 8, border: `1px solid ${C.border}`, background: '#fff', color: C.text,
    fontSize: size.font, fontFamily: 'inherit', padding: '0 8px', boxSizing: 'border-box', cursor: disabled ? 'default' : 'pointer',
  };
  const pick = (choice: WhenChoice) => {
    if (isWhenUnit(choice) && !item.numberText.trim()) focusBox.current = true;
    // The typed number is kept — checked again against the new unit, or set aside for Any time / Before start.
    onChange({ ...item, choice });
  };
  const unitLabel = WHEN_CHOICES.find(c => c.value === unit)?.label ?? '';

  return (
    <div style={{ flexShrink: 0, width: underActions ? 'auto' : roomy ? '100%' : size.select + WHEN_GAP + size.box, marginTop: mobile ? 8 : 0, marginRight: underActions ? -ROW_ACTIONS_W : undefined }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: WHEN_GAP }}>
        <select id={id} value={item.choice} disabled={disabled} aria-label={inDialog ? undefined : `When: ${item.task}`}
          onChange={e => pick(e.target.value as WhenChoice)} style={{ ...control, width: size.select, flex: '0 1 auto', minWidth: 0 }}>
          {choices.map(c => <option key={c.value} value={c.value}>{c.value === 'beforeStart' && timed === 'own' ? 'Before start (HR’s list only)' : c.label}</option>)}
        </select>
        {unit && (
          <input ref={box} type="text" inputMode="numeric" value={item.numberText} disabled={disabled}
            aria-label={`${unitLabel} number: ${item.task || 'this step'}`} aria-invalid={wrong || undefined} aria-describedby={problem ? reasonId : undefined}
            onChange={e => onChange({ ...item, numberText: e.target.value })}
            style={{ ...control, width: size.box, flex: 'none', cursor: disabled ? 'default' : 'text', borderColor: wrong ? C.danger : C.border }} />
        )}
      </div>
      {problem && (
        // A desktop row: under the slot, flush right with the box, on one line (it may reach left past the slot).
        <div style={reasonPlace}>
          <p id={reasonId} role={wrong ? 'alert' : undefined}
            style={{ margin: '4px 0 0', fontSize: 12, color: wrong ? C.danger : C.muted, display: 'flex', alignItems: 'center', gap: 6, whiteSpace: roomy ? undefined : 'nowrap' }}>
            <FontAwesomeIcon icon={wrong ? faCircleExclamation : faCircleInfo} aria-hidden /> {problem.message}
          </p>
        </div>
      )}
    </div>
  );
}

const s: Record<string, React.CSSProperties> = {
  card: { background: '#fff', border: `1px solid ${C.border}`, borderRadius: 12, padding: 24 },
  row: { display: 'flex', alignItems: 'flex-start', gap: ROW_GAP, padding: '8px 8px 8px 12px', background: C.soft, border: `1px solid ${C.border}`, borderRadius: 8 },
  num: { fontSize: 12, fontWeight: 700, color: C.muted, width: 22, textAlign: 'right', flexShrink: 0, marginTop: 3 },
  desc: { marginTop: 2, fontSize: 13, color: C.muted, lineHeight: 1.5, whiteSpace: 'pre-wrap' },
  linkLine: { display: 'flex', alignItems: 'center', gap: 6, marginTop: 4, fontSize: 12, color: C.muted, minWidth: 0 },
  iconBtn: { width: ICON_BTN, height: ICON_BTN, border: 'none', borderRadius: 6, background: 'transparent', color: C.muted, cursor: 'pointer', flexShrink: 0 },
  label: { display: 'block', fontSize: 13, fontWeight: 600, color: C.sub, marginBottom: 6 },
  optional: { fontWeight: 400, color: C.muted },
  input: { width: '100%', minHeight: 38, padding: '0 10px', borderRadius: 8, fontSize: 14, fontFamily: 'inherit', boxSizing: 'border-box', background: '#fff', color: C.text },
  linkBtn: { display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: 32, padding: 0, border: 'none', background: 'none', color: C.accent, fontSize: 13, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit' },
  addBtn: { display: 'inline-flex', alignItems: 'center', gap: 6, marginTop: 12, minHeight: 36, padding: '0 14px', border: `1px dashed ${C.border}`, borderRadius: 8, background: '#fff', color: C.accent, fontSize: 13, fontWeight: 600, fontFamily: 'inherit', cursor: 'pointer' },
  saveBtn: { minHeight: 36, padding: '0 18px', borderRadius: 8, border: 'none', background: C.accent, color: '#fff', fontSize: 14, fontWeight: 600, fontFamily: 'inherit' },
};
