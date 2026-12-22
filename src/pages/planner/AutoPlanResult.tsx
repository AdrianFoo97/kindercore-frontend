import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCircleExclamation, faCircleInfo, faXmark } from '@fortawesome/free-solid-svg-icons';
import FormModal from '../../components/common/FormModal.js';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import type { AutoPlanResult, MissedPreference } from '../../api/planner.js';
import { C } from './plannerStyle.js';
import { bannerText, byClassThenSubject, missedSentence, missedWhy, unplacedCount, missedCount, unplacedSentence, lunchPlacedSentence, lunchUnplacedCount } from './autoPlanReport.js';
import { dayName, type RestRow } from './lunchFlags.js';

// After Auto-plan, when something couldn't be placed or isn't on its preferred day (FB-121 piece 2; UI-CONVENTIONS §5):
// a banner under the toolbar until closed, and "Show details" opens what it couldn't do, and why.

/** `restDays`: days over 5 hours without a 30-minute lunch part, in the week as it is now (FB-126; browser-only). */
export function AutoPlanBanner({ result, restDays = 0, onDetails, onClose }: { result: AutoPlanResult; restDays?: number; onDetails: () => void; onClose: () => void }) {
  const { isMobile } = useIsMobile();
  // Amber when something wasn't placed — a lesson or a lunch part. The rest-break count alone stays quiet.
  const amber = result.unplaced.length > 0 || lunchUnplacedCount(result) > 0;
  return (
    <div role="status" style={{
      display: 'flex', alignItems: 'center', gap: 8, minHeight: 40, padding: '8px 16px', boxSizing: 'border-box', fontSize: 13, color: C.text,
      background: amber ? '#fffbeb' : '#f8fafc', borderBottom: `1px solid ${amber ? '#fde68a' : C.border}`, flexWrap: 'wrap',
    }}>
      <FontAwesomeIcon icon={amber ? faCircleExclamation : faCircleInfo} style={{ color: amber ? '#b45309' : '#475569', flexShrink: 0 }} />
      <span style={{ flex: 1, minWidth: 0 }}>
        {bannerText(result, restDays)}{' '}
        <button type="button" onClick={onDetails}
          style={{ border: 'none', background: 'none', padding: isMobile ? '12px 0' : 0, color: C.primary, fontWeight: 600, fontSize: 13, textDecoration: 'underline', cursor: 'pointer', fontFamily: 'inherit' }}>
          Show details
        </button>
      </span>
      <button type="button" aria-label="Close" title="Close" onClick={onClose}
        style={{ width: isMobile ? 44 : 28, height: isMobile ? 44 : 28, flexShrink: 0, border: 'none', borderRadius: 6, background: 'none', color: C.muted, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <FontAwesomeIcon icon={faXmark} />
      </button>
    </div>
  );
}

const sectionTitle: React.CSSProperties = { margin: 0, fontSize: 13, fontWeight: 600, color: C.text };
const rowName: React.CSSProperties = { fontSize: 13, fontWeight: 600, color: C.text };
const sentence: React.CSSProperties = { fontSize: 13, color: '#334155' };
const why: React.CSSProperties = { fontSize: 12, color: '#475569' };

/**
 * `canShow(row)`: whether any of its lessons are still in the week (Undo or editing may have removed them).
 * `restRows`: the week's days over 5 hours without a 30-minute lunch part (FB-126). `onShowTeacherDay` selects that
 * teacher's day.
 */
export function AutoPlanResultModal({ result, onClose, onShow, canShow, restRows = [], onShowTeacherDay }: {
  result: AutoPlanResult; onClose: () => void;
  onShow: (row: MissedPreference) => void; canShow: (row: MissedPreference) => boolean;
  restRows?: RestRow[]; onShowTeacherDay?: (teacherId: string, day: number) => void;
}) {
  const { isMobile } = useIsMobile();
  const lunchRows = [...(result.lunchUnplaced ?? [])].sort((a, b) => a.teacherName.localeCompare(b.teacherName) || a.day - b.day);
  const showButton = (label: string, onClick: () => void) => (
    <button type="button" onClick={onClick} aria-label={`Show ${label}`}
      style={{
        flexShrink: 0, minHeight: isMobile ? 44 : 28, padding: '0 12px', borderRadius: 8, border: `1px solid ${C.border}`, background: '#fff',
        color: C.text, fontSize: 13, fontWeight: 600, fontFamily: 'inherit', cursor: 'pointer', alignSelf: isMobile ? 'flex-start' : 'center',
      }}>
      Show
    </button>
  );
  const unplaced = byClassThenSubject(result.unplaced);
  const missed = byClassThenSubject(result.missedPreferences ?? []);
  const row = (key: string, first: boolean, body: React.ReactNode, action?: React.ReactNode) => (
    <div key={key} style={{ borderTop: first ? 'none' : `1px solid ${C.border}`, padding: '12px 0', display: 'flex', flexDirection: isMobile ? 'column' : 'row', alignItems: isMobile ? 'stretch' : 'flex-start', gap: isMobile ? 8 : 16 }}>
      <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>{body}</div>
      {action}
    </div>
  );
  return (
    <FormModal title="Auto-plan result" onClose={onClose} width={520}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
        {unplaced.length > 0 && (
          <section>
            <h3 style={sectionTitle}>Couldn’t place · {unplacedCount(result)}</h3>
            {unplaced.map((u, i) => row(`u:${u.classId}:${u.subjectId}`, i === 0, <>
              <span style={rowName}>{u.className} · {u.subjectName}</span>
              <span style={sentence}>{unplacedSentence(u.missing)}</span>
              <span style={why}>{u.reason}</span>
            </>))}
          </section>
        )}
        {lunchRows.length > 0 && (
          <section>
            <h3 style={sectionTitle}>Lunch not placed · {lunchUnplacedCount(result)}</h3>
            {lunchRows.map((u, i) => {
              const title = `${u.teacherName} · ${dayName(u.day)}`;
              return row(`l:${u.teacherId}:${u.day}`, i === 0, <>
                <span style={rowName}>{title}</span>
                <span style={sentence}>{lunchPlacedSentence(u.placed, u.parts)}</span>
                <span style={why}>{u.reason}</span>
              </>, onShowTeacherDay && showButton(title, () => onShowTeacherDay(u.teacherId, u.day)));
            })}
          </section>
        )}
        {restRows.length > 0 && (
          <section>
            <h3 style={sectionTitle}>No break for over 5 hours · {restRows.length}</h3>
            {restRows.map((w, i) => row(`r:${w.teacherId}:${w.day}`, i === 0, <>
              <span style={rowName}>{w.title}</span>
              <span style={sentence}>{w.sentence}</span>
            </>, onShowTeacherDay && showButton(w.title, () => onShowTeacherDay(w.teacherId, w.day))))}
          </section>
        )}
        {missed.length > 0 && (
          <section>
            <h3 style={sectionTitle}>Not on the preferred day · {missedCount(result)}</h3>
            {missed.map((m, i) => {
              const gone = !canShow(m);
              const goneId = `gone-${m.classId}-${m.subjectId}`;
              return row(`m:${m.classId}:${m.subjectId}`, i === 0, <>
                <span style={rowName}>{m.className} · {m.subjectName}</span>
                <span style={sentence}>{missedSentence(m)}</span>
                {missedWhy(m).map(w => <span key={w} style={why}>{w}</span>)}
                {gone && <span id={goneId} style={{ fontSize: 12, color: C.muted, marginTop: 2 }}>These lessons have changed since.</span>}
              </>, (
                <button type="button" onClick={() => { if (!gone) onShow(m); }} aria-disabled={gone || undefined} aria-describedby={gone ? goneId : undefined}
                  aria-label={`Show ${m.className} · ${m.subjectName}`}
                  style={{
                    flexShrink: 0, minHeight: isMobile ? 44 : 28, padding: '0 12px', borderRadius: 8, border: `1px solid ${C.border}`, background: gone ? '#f8fafc' : '#fff',
                    color: gone ? C.muted : C.text, fontSize: 13, fontWeight: 600, fontFamily: 'inherit', cursor: gone ? 'default' : 'pointer', alignSelf: isMobile ? 'flex-start' : 'center',
                  }}>
                  Show
                </button>
              ));
            })}
          </section>
        )}
      </div>
    </FormModal>
  );
}
