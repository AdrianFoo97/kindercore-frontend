import { Link } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faBullseye, faChevronRight } from '@fortawesome/free-solid-svg-icons';
import { HOME_CARD, SectionHeader } from './SectionHeader.js';

// Home → Current focus (user's mock-up, 2026-12-24): the next step toward their next role, one row — a target tile,
// the step's name, an amber "Required" chip when it's required, and a chevron to My career. No role name beside the
// heading (user, 2026-12-24). Hidden when there's no next step (top role, or every step done).

interface StepLike { title: string; positionId: string; required: boolean; displayOrder: number; progress?: { status?: string } | null }

/** The next step for the next role: its first unfinished required step in board order, else its first unfinished one. */
export function nextStep<M extends StepLike>(missions: M[], nextPositionId: string | null | undefined): M | null {
  if (!nextPositionId) return null;
  const open = missions
    .filter(m => m.positionId === nextPositionId && m.progress?.status !== 'COMPLETED')
    .sort((a, b) => a.displayOrder - b.displayOrder);
  return open.find(m => m.required) ?? open[0] ?? null;
}

export default function CurrentFocus({ step, careerHref }: {
  step: { title: string; required: boolean } | null; careerHref: string;
}) {
  if (!step) return null;
  return (
    <section aria-labelledby="home-focus" style={{ marginBottom: 24 }}>
      <SectionHeader id="home-focus" title="Current focus" />
      <Link to={careerHref} className="tap" aria-label={`${step.title}${step.required ? ', required' : ''}. Open My career`} style={{
        ...HOME_CARD, display: 'flex', alignItems: 'center', gap: 14, minHeight: 72, padding: '12px 14px', boxSizing: 'border-box',
        textDecoration: 'none', color: 'inherit', WebkitTapHighlightColor: 'transparent',
      }}>
        <span aria-hidden style={{
          width: 44, height: 44, borderRadius: 13, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center',
          background: '#f5f3ff', color: '#7c3aed', fontSize: 20,
        }}>
          <FontAwesomeIcon icon={faBullseye} />
        </span>
        <span style={{ flex: 1, minWidth: 0, fontSize: 15, fontWeight: 800, color: '#1e293b', lineHeight: 1.3, letterSpacing: '-0.01em', overflowWrap: 'break-word' }}>
          {step.title}
        </span>
        {step.required && (
          <span aria-hidden style={{ flexShrink: 0, padding: '4px 10px', borderRadius: 999, background: '#fef3c7', color: '#92400e', fontSize: 13, fontWeight: 700 }}>Required</span>
        )}
        <FontAwesomeIcon icon={faChevronRight} aria-hidden style={{ fontSize: 13, color: '#94a3b8', flexShrink: 0 }} />
      </Link>
    </section>
  );
}
