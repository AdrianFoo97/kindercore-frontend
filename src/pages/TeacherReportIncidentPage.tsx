import { useState } from 'react';
import { useLocation, useParams, useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { createIncident } from '../api/incidents.js';
import { wasRefused } from '../api/client.js';
import IncidentFormFields, {
  TEACHER_INCIDENT_THEME, emptyIncidentDraft, incidentDraftProblem, incidentDraftToInput, IncidentDraft,
} from '../components/incidents/IncidentFormFields.js';
import { SEND_FAILED, StaffSendArea } from '../components/common/staffForm.js';
import { useToast } from '../components/common/Toast.js';
import { useIsWide } from '../hooks/useIsWide.js';
import { useWarnOnUnload } from '../hooks/useWarnOnUnload.js';
import { useKeptDraft } from '../hooks/useKeptDraft.js';
import { keptValue, myDraftKey, readDraft } from '../utils/formDrafts.js';
import { RewardsFrame } from './rewards/rewardsUi.js';
import { OwnAppOnly } from './staffApp/OthersAppOnly.js';

// Teacher app → Report an incident (SPEC-forms §1). Replaces the Google Form; the office follows reports up at
// Operation → Incidents. "Reported by" is the signed-in teacher — never typed in. Send stays off until the report is
// complete, saying what's next above it; a failed send says why there, keeping everything typed.

/** Only in the person's own app — anyone else's (View Staff App) shows a view-only note instead: nothing is filed as the viewer. */
export default function TeacherReportIncidentPage() {
  return <OwnAppOnly title="Report an incident" action="report an incident"><TeacherReportIncidentPageOwn /></OwnAppOnly>;
}

/** Anything typed or picked (the date starts as today, so it doesn't count). */
const hasWork = (d: IncidentDraft) =>
  d.studentIds.length > 0 || !!d.otherChildren?.trim() || !!d.incidentTime || !!d.location.trim() || !!d.description.trim() || !!d.actionsTaken.trim();

function TeacherReportIncidentPageOwn() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const qc = useQueryClient();
  const wide = useIsWide();
  const { showToast } = useToast();
  // A half-written report comes back as it was left, until the page reloads (ADR 0091).
  const draftKey = myDraftKey(id!, 'incident', 'new');
  const [draft, setDraft] = useState<IncidentDraft>(() => keptValue(readDraft<IncidentDraft>(draftKey, null)) ?? emptyIncidentDraft());
  const [submitting, setSubmitting] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  // A half-written report must not vanish on a reload — nor one still sending (a sent one navigates away).
  useWarnOnUnload(hasWork(draft));
  const { settled } = useKeptDraft(draftKey, draft, hasWork(draft));
  const problem = incidentDraftProblem(draft);

  const submit = async () => {
    if (problem || submitting) return;
    setSubmitting(true);
    setFailed(null);
    try {
      await createIncident(incidentDraftToInput(draft));
      settled();
      qc.invalidateQueries({ queryKey: ['my-incidents'] });
      qc.invalidateQueries({ queryKey: ['incidents'] });
      showToast('Report sent', 'success');
      // This form is opened from My Incident Reports, which is right behind
      // it — go back to it (a forward push/replace would leave a second
      // copy of that list in history, so Back from it would seem stuck).
      // A cold deep link has nothing to pop, so replace with the list.
      if (location.key !== 'default') navigate(-1);
      else navigate(`/teachers/${id}/incidents`, { replace: true });
    } catch (e) {
      setFailed(wasRefused(e) ? e.message : SEND_FAILED);
      setSubmitting(false);
    }
  };

  return (
    <RewardsFrame title="Report an incident" maxWidth={wide ? 960 : 640}>
      <IncidentFormFields value={draft} onChange={d => { setDraft(d); setFailed(null); }}
        theme={TEACHER_INCIDENT_THEME} disabled={submitting} split={wide} />
      <StaffSendArea why={problem} failed={failed} sending={submitting} label={submitting ? 'Sending…' : 'Send report'} onSend={submit} />
    </RewardsFrame>
  );
}
