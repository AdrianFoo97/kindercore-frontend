import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faArrowUpRightFromSquare } from '@fortawesome/free-solid-svg-icons';
import { MEDICAL_HR, fetchOwnLimit } from '../../api/medicalClaims.js';
import { amountProblem, amountUnfinished, perPeriod, senInput, senOf } from '../medicalClaims/claimWords.js';
import { CheckRow, DEFAULT_BOX, DefaultUnlessTicked, EC, editStyles } from './StaffEditParts.js';

// The staff record's medical claim limit (ADR 0061; medical-claims.md UC-MED-2), last in Edit → Pay: the school's limit
// unless a different one is ticked for this person. Saved with the record's one Save — sent only when changed. HR with
// "See pay & salaries" only, never on their own record, never on Add staff.

export const medicalLimitKey = (teacherId: string) => [MEDICAL_HR, 'limit', teacherId] as const;

interface LimitEdit { own: boolean; text: string }

/** The limit as loaded, what this person changed, and what Save should send (`undefined` = leave it out). */
export function useMedicalLimit({ teacherId, enabled }: { teacherId: string | undefined; enabled: boolean }) {
  const q = useQuery({ queryKey: medicalLimitKey(teacherId ?? ''), queryFn: () => fetchOwnLimit(teacherId!), enabled: enabled && !!teacherId });
  const [edit, setEdit] = useState<LimitEdit | null>(null);
  const data = enabled ? q.data : undefined;
  const school = data?.schoolLimit ?? null;
  const saved: LimitEdit | null = data ? { own: data.ownLimitSen != null, text: data.ownLimitSen != null ? senInput(data.ownLimitSen) : '' } : null;
  const shown = edit ?? saved;
  const usable = !!school && !!shown;
  const problem = usable && shown.own ? amountProblem(shown.text, 0, 'Enter the limit.') : null;
  const wanted = edit && usable && !problem ? (edit.own ? senOf(edit.text) : null) : undefined;
  return {
    q, school, shown, problem,
    /** Still being typed ("" or "15.") — the footer says it in grey, not red. */
    unfinished: problem !== null && !!shown && amountUnfinished(shown.text),
    sendSen: wanted === undefined || wanted === data?.ownLimitSen ? undefined : wanted,
    setOwn: (own: boolean) => setEdit(e => {
      const cur = e ?? saved ?? { own: false, text: '' };
      return { own, text: own && cur.text === '' && school ? senInput(school.amountSen) : cur.text };
    }),
    setText: (text: string) => setEdit(e => ({ ...(e ?? saved ?? { own: true, text: '' }), text })),
  };
}

export type MedicalLimit = ReturnType<typeof useMedicalLimit>;

const LABEL = 'Medical claim limit';
const BOX_WIDTH = 120;

export default function MedicalLimitField({ limit, ownRecord, firstName, isMobile }: {
  limit: MedicalLimit; ownRecord: boolean; firstName: string; isMobile: boolean;
}) {
  const st = editStyles(isMobile);
  const tickLabel = `Use a different limit for ${firstName || 'them'}`;
  const emptyBox = (id: string) => (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
      <span style={{ fontSize: 13, color: EC.muted }}>RM</span>
      <input id={id} disabled value="" style={{ ...st.input, width: BOX_WIDTH, ...DEFAULT_BOX }} aria-label={LABEL} />
    </div>
  );

  if (ownRecord) {
    return (
      <div>
        <span style={st.label}>{LABEL}</span>
        {emptyBox('et-medical-limit')}
        <p style={st.note}>You can’t change your own limit.</p>
      </div>
    );
  }
  if (limit.q.isError && !limit.q.data) {
    return (
      <div>
        <span style={st.label}>{LABEL}</span>
        <p role="status" style={{ ...st.note, marginTop: 0, display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          Couldn’t load the limit.
          <button id="et-medical-limit" type="button" onClick={() => void limit.q.refetch()}
            style={{ minHeight: isMobile ? 44 : 28, padding: '0 12px', border: `1px solid ${EC.border}`, borderRadius: 8, background: '#fff', color: EC.text, fontSize: 12, fontWeight: 600, fontFamily: 'inherit', cursor: 'pointer' }}>
            Retry
          </button>
        </p>
      </div>
    );
  }
  if (!limit.q.data || !limit.shown) {
    return (
      <div aria-busy={limit.q.isFetching || undefined}>
        <span style={st.label}>{LABEL}</span>
        {emptyBox('et-medical-limit-box')}
        <CheckRow id="et-medical-limit" checked={false} onChange={() => {}} label={tickLabel} isMobile={isMobile} disabled />
      </div>
    );
  }
  if (!limit.school) {
    return (
      <div>
        <span style={st.label}>{LABEL}</span>
        {emptyBox('et-medical-limit-box')}
        <p style={st.note}>
          Set the school’s limit first.{' '}
          <a href="/settings/medical-claims" target="_blank" rel="noopener noreferrer" style={{ color: EC.accent, fontWeight: 600, textDecoration: 'none' }}>
            Open Settings <FontAwesomeIcon icon={faArrowUpRightFromSquare} style={{ fontSize: 10 }} />
          </a>
        </p>
        <CheckRow id="et-medical-limit" checked={false} onChange={() => {}} label={tickLabel} isMobile={isMobile} disabled />
      </div>
    );
  }
  const period = perPeriod(limit.school.period);
  return (
    <DefaultUnlessTicked id="et-medical-limit-box" tickId="et-medical-limit" label={LABEL} isMobile={isMobile} prefix="RM" width={BOX_WIDTH} inputMode="decimal"
      own={limit.shown.own} onOwn={limit.setOwn} text={limit.shown.text} onText={limit.setText} defaultText={senInput(limit.school.amountSen)}
      ownWords={period} defaultWords={`${period} (the school’s)`} tickLabel={tickLabel}
      problem={limit.unfinished ? null : limit.problem} />
  );
}
