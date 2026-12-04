import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faArrowRight } from '@fortawesome/free-solid-svg-icons';
import { eventStagesKey, fetchEventStages, invalidateSchoolEvents, moveEventStage } from '../../api/schoolEvents.js';
import { useToast } from '../../components/common/Toast.js';
import { ADMIN_THEME as T } from '../staffNotices/NoticeParts.js';
import StageMeter from './StageMeter.js';

// Moving an event along its stages (BR-EV-40, 41; user, 2026-12-03: "a button to move to next stage", not a dropdown).
// On the event page: the meter and the stage's name, a labelled "Move to …" button, and a quiet way one step back for a
// mis-click. In a list row (NextStageButton): one "Next stage" button among the row's actions, its tooltip naming the
// stage. No button at the last stage — "Completed" comes by itself once the event has ended. Saves at once, quietly; on
// failure it stays and says why. Clicks never reach the row.

/** The next and the previous stage of an event, from the school's list, and the move. */
function useStageMove(eventId: string, stageId: string | null) {
  const qc = useQueryClient();
  const { showToast } = useToast();
  const stages = useQuery({ queryKey: eventStagesKey, queryFn: fetchEventStages });
  const move = useMutation({
    mutationFn: (to: string) => moveEventStage(eventId, to),
    onSuccess: () => void invalidateSchoolEvents(qc),
    onError: (e: unknown) => showToast(e instanceof Error ? e.message : 'Couldn’t move the stage.', 'error'),
  });
  const list = stages.data?.stages ?? [];
  const at = list.findIndex(s => s.id === stageId);
  return { next: at >= 0 ? list[at + 1] : list[0], back: at > 0 ? list[at - 1] : null, move };
}

/** A row's "Next stage" action (none at the last stage). */
export function NextStageButton({ eventId, stageId, title }: { eventId: string; stageId: string | null; title: string }) {
  const { next, move } = useStageMove(eventId, stageId);
  if (!next) return null;
  return (
    <button type="button" disabled={move.isPending} onClick={ev => { ev.stopPropagation(); move.mutate(next.id); }}
      aria-label={`Move ${title} to ${next.name}`} title={`Move to ${next.name}`} style={{
        display: 'inline-flex', alignItems: 'center', gap: 6, height: 28, padding: '0 10px', border: `1px solid ${T.border}`, borderRadius: 8, background: '#fff',
        color: T.accent, fontSize: 12, fontWeight: 700, fontFamily: 'inherit', whiteSpace: 'nowrap', cursor: move.isPending ? 'default' : 'pointer', opacity: move.isPending ? 0.5 : 1,
      }}>{move.isPending ? 'Moving…' : <>Next stage <FontAwesomeIcon icon={faArrowRight} style={{ fontSize: 10 }} /></>}</button>
  );
}

/** The event page's stage: the meter and name, "Move to …", and "Back to …". */
export default function StageStepper({ eventId, stageId, stage, position }: {
  eventId: string; stageId: string | null; stage: string; position: { at: number; of: number } | null;
}) {
  const { next, back, move } = useStageMove(eventId, stageId);
  const busy = move.isPending;
  return (
    <span onClick={ev => ev.stopPropagation()} style={{ display: 'inline-flex', alignItems: 'center', flexWrap: 'wrap', gap: 8, maxWidth: '100%', opacity: busy ? 0.5 : 1 }}>
      <StageMeter stage={stage} position={position} />
      {next && (
        <button type="button" disabled={busy} onClick={() => move.mutate(next.id)} style={{
          display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: 32, padding: '0 12px', border: `1px solid ${T.border}`, borderRadius: 8,
          background: '#fff', color: T.accent, fontSize: 13, fontWeight: 700, fontFamily: 'inherit', cursor: busy ? 'default' : 'pointer',
        }}>{busy ? 'Moving…' : <>Move to {next.name} <FontAwesomeIcon icon={faArrowRight} style={{ fontSize: 11 }} /></>}</button>
      )}
      {back && (
        <button type="button" disabled={busy} onClick={() => move.mutate(back.id)} style={{
          minHeight: 32, padding: 0, border: 'none', background: 'transparent', color: '#64748b', fontSize: 12, fontWeight: 600, fontFamily: 'inherit',
          cursor: busy ? 'default' : 'pointer', textDecoration: 'underline',
        }}>Back to {back.name}</button>
      )}
    </span>
  );
}
