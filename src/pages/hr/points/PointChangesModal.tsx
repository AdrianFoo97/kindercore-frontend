import { useQuery } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faArrowRight } from '@fortawesome/free-solid-svg-icons';
import FormModal from '../../../components/common/FormModal.js';
import LoadingSpinner from '../../../components/common/LoadingSpinner.js';
import { useIsMobile } from '../../../hooks/useIsMobile.js';
import { useDelayedFlag } from '../../../hooks/useDelayedFlag.js';
import { fetchPointChanges } from '../../../api/points.js';
import { HR, firstNameOf } from './pointsHrUi.js';
import { changeLines } from './staffPointsHistory.js';

// Changes to someone's points (FB-102 F1 §5.5): every correction and removal, newest first, read-only (BR-PTS-36).
// Shares the page's query, so opening it costs nothing when the page already has the log.

export default function PointChangesModal({ teacherId, name, onClose }: { teacherId: string; name: string; onClose: () => void }) {
  const { isMobile } = useIsMobile();
  const q = useQuery({ queryKey: ['points-changes', teacherId], queryFn: () => fetchPointChanges(teacherId) });
  const slow = useDelayedFlag(q.isPending);

  const body = () => {
    if (q.isPending) return <div style={{ minHeight: 160, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{slow && <LoadingSpinner inline />}</div>;
    if (q.isError) {
      return (
        <div style={{ minHeight: 160, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
          <p style={{ margin: 0, fontSize: 13, fontWeight: 600, color: HR.text }}>Couldn’t load the changes.</p>
          <button type="button" onClick={() => void q.refetch()} style={{
            minHeight: isMobile ? 44 : 32, padding: '0 8px', border: 'none', background: 'none', color: HR.accent, fontSize: 13, fontWeight: 700, fontFamily: 'inherit', cursor: 'pointer',
          }}>Retry</button>
        </div>
      );
    }
    if (!q.data.length) return <p style={{ margin: 0, padding: '24px 0', textAlign: 'center', fontSize: 13, color: HR.muted }}>No changes yet.</p>;
    return (
      <ol style={{ listStyle: 'none', margin: 0, padding: 0 }}>
        {q.data.map((c, i) => {
          const { verb, head, facts, reason } = changeLines(c);
          return (
            <li key={c.id} style={{ padding: '12px 0', borderTop: i ? `1px solid ${HR.border}` : 'none' }}>
              <p style={{ margin: 0, fontSize: 13, color: HR.text }}><strong>{verb}</strong> {head}</p>
              {facts.map((f, j) => (
                <p key={j} style={{ margin: '4px 0 0', fontSize: 13, color: HR.strong, overflowWrap: 'anywhere' }}>
                  {f.label}{f.from}
                  {f.to !== null && (
                    <>
                      <FontAwesomeIcon icon={faArrowRight} aria-label="to" style={{ fontSize: 10, color: HR.muted, margin: '0 6px' }} />
                      {f.to}
                    </>
                  )}
                </p>
              ))}
              <p style={{ margin: '4px 0 0', fontSize: 12, color: HR.muted, overflowWrap: 'anywhere' }}>Reason: {reason}</p>
            </li>
          );
        })}
      </ol>
    );
  };

  return (
    <FormModal title={`Changes to ${firstNameOf(name)}’s happiness points`} onClose={onClose} width={520}>
      {body()}
    </FormModal>
  );
}
