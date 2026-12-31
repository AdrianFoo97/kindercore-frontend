import { useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { reportFacilityIssue } from '../../api/facilityIssues.js';
import { wasRefused } from '../../api/client.js';
import { useToast } from '../../components/common/Toast.js';
import { SEND_FAILED, StaffSendArea } from '../../components/common/staffForm.js';
import { useIsWide } from '../../hooks/useIsWide.js';
import { useWarnOnUnload } from '../../hooks/useWarnOnUnload.js';
import { useKeptDraft } from '../../hooks/useKeptDraft.js';
import { keptValue, myDraftKey, readDraft } from '../../utils/formDrafts.js';
import FacilityIssueFields, { TEACHER_FACILITY_THEME } from './FacilityIssueFields.js';
import { emptyFacilityDraft, facilityDraftProblem, facilityDraftToInput, type FacilityDraft } from './facilityDisplay.js';
import { sendingLabel } from '../../components/common/privateFiles.js';
import { RewardsFrame } from '../rewards/rewardsUi.js';
import { OwnAppOnly } from '../staffApp/OthersAppOnly.js';

// Teacher app → Report a facility issue (SPEC-forms §2). The office follows it up at Operation → Facilities. "Reported
// by" is the signed-in teacher. Send stays off until the report is complete, saying what's next above it; a failed send
// says why there, keeping everything typed and attached.

/** Only in the person's own app — anyone else's (View Staff App) shows a view-only note instead: nothing is filed as the viewer. */
export default function TeacherReportFacilityPage() {
  return <OwnAppOnly title="Report a facility issue" action="report a facility issue"><TeacherReportFacilityPageOwn /></OwnAppOnly>;
}

/** Anything typed, picked or attached (Urgent counts: it was switched on). */
const hasWork = (d: FacilityDraft) =>
  !!d.title.trim() || !!d.category || !!d.location.trim() || !!d.description.trim() || d.urgency === 'URGENT' || d.files.length > 0;

function TeacherReportFacilityPageOwn() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const qc = useQueryClient();
  const wide = useIsWide();
  const { showToast } = useToast();
  // A half-written report, photos and videos included, comes back as it was left until the page reloads (ADR 0091).
  const draftKey = myDraftKey(id!, 'facility', 'new');
  const [draft, setDraft] = useState<FacilityDraft>(() => keptValue(readDraft<FacilityDraft>(draftKey, null)) ?? emptyFacilityDraft());
  const [submitting, setSubmitting] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  /** Upload progress 0–1 while photos / videos are sending; null otherwise. */
  const [progress, setProgress] = useState<number | null>(null);
  // Kept while sending too: closing the tab mid-upload still asks. A sent report navigates away, which removes it.
  useWarnOnUnload(hasWork(draft));
  const { settled } = useKeptDraft(draftKey, draft, hasWork(draft));
  const problem = facilityDraftProblem(draft);

  const submit = async () => {
    if (problem || submitting) return;
    setSubmitting(true);
    setFailed(null);
    try {
      await reportFacilityIssue(facilityDraftToInput(draft), draft.files, draft.files.length ? setProgress : undefined);
      settled();
      qc.invalidateQueries({ queryKey: ['my-facility-issues'] });
      qc.invalidateQueries({ queryKey: ['facility-issues'] });
      showToast('Report sent', 'success');
      // Opened from the Facilities list (or Home) — go back to where they
      // were; a cold deep link has nothing to pop, so land on the list.
      if (location.key !== 'default') navigate(-1);
      else navigate(`/teachers/${id}/facilities`, { replace: true });
    } catch (e) {
      setFailed(wasRefused(e) ? e.message : SEND_FAILED);
      setSubmitting(false);
      setProgress(null);
    }
  };

  return (
    <RewardsFrame title="Report a facility issue" maxWidth={wide ? 960 : 640}>
      <FacilityIssueFields value={draft} onChange={d => { setDraft(d); setFailed(null); }}
        theme={TEACHER_FACILITY_THEME} disabled={submitting} split={wide} />
      <StaffSendArea why={problem} failed={failed} sending={submitting} label={sendingLabel(submitting, progress, 'Send report')} onSend={submit} />
    </RewardsFrame>
  );
}
