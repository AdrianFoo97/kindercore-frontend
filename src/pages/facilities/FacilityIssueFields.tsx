import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faTriangleExclamation } from '@fortawesome/free-solid-svg-icons';
import { FACILITY_ATTACHMENT_RULES, FACILITY_CATEGORIES, type FacilityDraft } from './facilityDisplay.js';
import { CATEGORY_ICON } from './facilityLook.js';
import AttachmentPicker from '../../components/common/AttachmentPicker.js';
import {
  FormColumns, OptionalMark, RequiredMark, STAFF_FIELD_GAP, StaffChoiceTile, useStaffFormLook,
} from '../../components/common/staffForm.js';
import { STAFF, STAFF_RADIUS } from '../../components/common/staffTheme.js';

// The "report a facility issue" fields — used by the teacher app's report
// page and the admin report pop-up, each with its own colours. The staff
// theme also takes the staff form's look (SPEC-forms §2); admin keeps its own.

export interface FacilityFieldsTheme {
  accent: string;
  accentSoft: string;
  text: string;
  muted: string;
  border: string;
  inputBg: string;
  /** The staff app's form look: its labels, fields, choice tiles and Urgent switch. Left out (admin): today's look. */
  staff?: boolean;
}

export const TEACHER_FACILITY_THEME: FacilityFieldsTheme = {
  accent: STAFF.violet, accentSoft: STAFF.lilacSoft, text: STAFF.plum, muted: STAFF.dusk, border: STAFF.chevron, inputBg: STAFF.card, staff: true,
};
export const ADMIN_FACILITY_THEME: FacilityFieldsTheme = {
  accent: '#5a67d8', accentSoft: '#eef2ff', text: '#0f172a', muted: '#64748b', border: '#e2e8f0', inputBg: '#ffffff',
};

/** Urgent is a real problem: always red, on any theme. */
const URGENT_RED = '#B91C1C';
const URGENT_LINE = 'Unsafe for the children, or stops a class running';

interface Props {
  value: FacilityDraft;
  onChange: (d: FacilityDraft) => void;
  theme: FacilityFieldsTheme;
  disabled?: boolean;
  /** Two columns (a wide staff screen): what, kind and where at the left; details, photo and Urgent at the right. */
  split?: boolean;
}

export default function FacilityIssueFields({ value, onChange, theme: t, disabled, split = false }: Props) {
  const set = <K extends keyof FacilityDraft>(key: K, v: FacilityDraft[K]) => onChange({ ...value, [key]: v });
  const staffLook = useStaffFormLook();
  const label: React.CSSProperties = t.staff ? staffLook.label : { display: 'block', fontSize: 13, fontWeight: 700, color: t.text, marginBottom: 6 };
  const input: React.CSSProperties = t.staff ? staffLook.input : {
    width: '100%', boxSizing: 'border-box', padding: '11px 12px', fontSize: 15, borderRadius: 10,
    border: `1px solid ${t.border}`, background: t.inputBg, color: t.text, fontFamily: 'inherit', outline: 'none',
  };
  const textarea: React.CSSProperties = t.staff ? staffLook.textarea : { ...input, minHeight: 84, resize: 'vertical' };
  const urgent = value.urgency === 'URGENT';
  const toggleUrgent = () => set('urgency', urgent ? 'NORMAL' : 'URGENT');

  const left = (
    <>
      <div>
        <label style={label} htmlFor="fac-title">What’s wrong?</label>
        <input id="fac-title" style={input} value={value.title} disabled={disabled} maxLength={191}
          placeholder="e.g. Toilet door won’t lock" onChange={e => set('title', e.target.value)} />
      </div>

      <div>
        <span style={label}>Kind of problem</span>
        {/* Staff: two columns on every width — a fixed eight, not a growing list. */}
        <div role="radiogroup" aria-label="Kind of problem" style={{
          display: 'grid', gridTemplateColumns: t.staff ? 'repeat(2, minmax(0, 1fr))' : 'repeat(auto-fill, minmax(130px, 1fr))', gap: 8,
        }}>
          {FACILITY_CATEGORIES.map(c => {
            const on = value.category === c.key;
            if (t.staff) {
              return <StaffChoiceTile key={c.key} on={on} disabled={disabled} icon={CATEGORY_ICON[c.key]} label={c.label} onClick={() => set('category', c.key)} />;
            }
            return (
              <button key={c.key} type="button" role="radio" aria-checked={on} disabled={disabled}
                onClick={() => set('category', c.key)} style={{
                  display: 'flex', alignItems: 'center', gap: 8, padding: '10px 12px', borderRadius: 10,
                  border: `1.5px solid ${on ? t.accent : t.border}`, background: on ? t.accentSoft : t.inputBg,
                  color: on ? t.accent : t.text, fontSize: 13, fontWeight: 700, fontFamily: 'inherit', textAlign: 'left',
                  cursor: disabled ? 'default' : 'pointer', WebkitTapHighlightColor: 'transparent',
                }}>
                <FontAwesomeIcon icon={CATEGORY_ICON[c.key]} style={{ fontSize: 13, width: 16, color: on ? t.accent : t.muted }} />
                {c.label}
              </button>
            );
          })}
        </div>
      </div>

      <div>
        <label style={label} htmlFor="fac-location">Where?</label>
        <input id="fac-location" style={input} value={value.location} disabled={disabled} maxLength={191}
          placeholder="e.g. Level 1 toilet, Sunflower class" onChange={e => set('location', e.target.value)} />
      </div>
    </>
  );

  const right = (
    <>
      <div>
        <label style={label} htmlFor="fac-desc">
          More details {t.staff ? <OptionalMark /> : <span style={{ fontWeight: 500, color: t.muted }}>(optional)</span>}
        </label>
        <textarea id="fac-desc" style={textarea} value={value.description} disabled={disabled}
          maxLength={5000} placeholder="Anything that helps fix it — since when, how bad…" onChange={e => set('description', e.target.value)} />
      </div>

      <div>
        {/* It can't be sent without one (facilityDraftProblem), so the staff form says so. */}
        <span style={label}>Photo or video{t.staff && <RequiredMark />}</span>
        <AttachmentPicker files={value.files} onChange={files => set('files', files)} rules={FACILITY_ATTACHMENT_RULES} theme={t} disabled={disabled} />
      </div>

      {/* Urgent = unsafe for the children or stops a class. */}
      {t.staff ? <StaffUrgentSwitch on={urgent} disabled={disabled} onToggle={toggleUrgent} /> : (
        <button type="button" role="switch" aria-checked={urgent} disabled={disabled}
          onClick={toggleUrgent} style={{
            display: 'flex', alignItems: 'center', gap: 12, padding: '12px 14px', borderRadius: 12, textAlign: 'left',
            border: `1.5px solid ${urgent ? '#fca5a5' : t.border}`, background: urgent ? '#fef2f2' : t.inputBg,
            fontFamily: 'inherit', cursor: disabled ? 'default' : 'pointer', WebkitTapHighlightColor: 'transparent',
          }}>
          <FontAwesomeIcon icon={faTriangleExclamation} style={{ fontSize: 16, color: urgent ? '#dc2626' : t.muted }} />
          <span style={{ flex: 1, minWidth: 0 }}>
            <span style={{ display: 'block', fontSize: 14, fontWeight: 700, color: urgent ? '#b91c1c' : t.text }}>Urgent</span>
            <span style={{ display: 'block', fontSize: 12.5, color: t.muted, marginTop: 1 }}>{URGENT_LINE}</span>
          </span>
          <span aria-hidden style={{
            width: 40, height: 24, borderRadius: 999, flexShrink: 0, position: 'relative',
            background: urgent ? '#dc2626' : '#cbd5e1', transition: 'background 0.15s',
          }}>
            <span style={{
              position: 'absolute', top: 3, left: 3, width: 18, height: 18, borderRadius: '50%', background: '#fff',
              transform: urgent ? 'translateX(16px)' : 'none', transition: 'transform 0.15s',
            }} />
          </span>
        </button>
      )}
    </>
  );

  return <FormColumns split={split} gap={t.staff ? STAFF_FIELD_GAP : 16} left={left} right={right} />;
}

/**
 * The staff Urgent switch, the whole row: a red warning circle, the word and what it means, the track at the right. On:
 * a red edge, a red track and the thumb moved over — the thumb and aria-checked carry the state, not colour alone.
 * (Reduce Motion stills the thumb: main.tsx.)
 */
function StaffUrgentSwitch({ on, disabled, onToggle }: { on: boolean; disabled?: boolean; onToggle: () => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} disabled={disabled} onClick={onToggle} className="kc-press-row" style={{
      display: 'flex', alignItems: 'center', gap: 12, minHeight: 64, padding: on ? '11.5px 15.5px' : '12px 16px', boxSizing: 'border-box',
      borderRadius: STAFF_RADIUS.block, background: STAFF.card, textAlign: 'left', fontFamily: 'inherit',
      border: on ? `1.5px solid ${URGENT_RED}` : `1px solid ${STAFF.hairline}`, cursor: disabled ? 'default' : 'pointer',
    }}>
      <span aria-hidden style={{
        width: 40, height: 40, borderRadius: STAFF_RADIUS.pill, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center',
        background: STAFF.errorBg, color: URGENT_RED, fontSize: 16,
      }}>
        <FontAwesomeIcon icon={faTriangleExclamation} />
      </span>
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ display: 'block', fontSize: 15, fontWeight: 700, color: STAFF.plum, lineHeight: 1.3 }}>Urgent</span>
        <span style={{ display: 'block', marginTop: 2, fontSize: 13, color: STAFF.dusk, lineHeight: 1.35 }}>{URGENT_LINE}</span>
      </span>
      <span aria-hidden style={{
        width: 44, height: 26, borderRadius: STAFF_RADIUS.pill, flexShrink: 0, position: 'relative',
        background: on ? URGENT_RED : STAFF.track, transition: 'background 150ms ease-out',
      }}>
        <span style={{
          position: 'absolute', top: 2, left: 2, width: 22, height: 22, borderRadius: STAFF_RADIUS.pill, background: '#fff',
          boxShadow: '0 1px 3px rgba(46,16,101,0.2)', transform: on ? 'translateX(18px)' : 'none', transition: 'transform 150ms ease-out',
        }} />
      </span>
    </button>
  );
}
