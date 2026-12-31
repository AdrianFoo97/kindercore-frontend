import { useQuery } from '@tanstack/react-query';
import { fetchRevision } from '../../api/sop-revisions.js';
import { fetchSteps } from '../../api/sop-steps.js';
import { compareSteps } from './sopStepCompare.js';

/**
 * One guide idea the person sent, and — while it's still a proposal for an existing guide — its steps beside the live
 * guide's. On trial the comparison is done (the page shows the version being tried); approved, it is the guide.
 */
export function useMySuggestion(id: string) {
  const revision = useQuery({ queryKey: ['sop-revision', id], queryFn: () => fetchRevision(id) });
  const r = revision.data;
  const compare = !!r?.sopTemplateId && r.status !== 'APPROVED' && r.status !== 'TRIAL';
  const { data: liveSteps } = useQuery({
    queryKey: ['sop-steps', r?.sopTemplateId], queryFn: () => fetchSteps(r!.sopTemplateId!), enabled: compare,
  });
  // Each supervisor comment sits under its step there.
  const compareRows = r && compare && liveSteps
    ? compareSteps([...liveSteps].sort((a, b) => a.displayOrder - b.displayOrder), r.stepsJson)
    : null;
  return { revision, compareRows };
}
