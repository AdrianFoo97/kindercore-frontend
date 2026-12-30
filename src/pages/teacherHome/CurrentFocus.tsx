import { Link } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faBullseye, faChevronRight } from '@fortawesome/free-solid-svg-icons';
import { STAFF, STAFF_CARD } from '../../components/common/staffTheme.js';
import { SectionHeader } from './SectionHeader.js';

// Home → Current focus (user's mock-up, 2026-12-24): the next step toward their next role, one row — a target tile,
// the step's name, an amber "Required" chip when it's required, and a chevron to My career. No role name beside the
// heading (user, 2026-12-24). Hidden when there's no next step (top role, or every step done). The warm Home (2026-12-30):
// a round 48 icon, the step 16 / 800 in Plum.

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
    <section aria-labelledby="home-focus" style={{ marginBottom: 28 }}>
      <SectionHeader id="home-focus" title="Current focus" />
      {/* One link, full width: pressed it dims (no scale) — the shared kit's `kc-press-row` (main.tsx). */}
      <Link to={careerHref} className="tap kc-press-row" aria-label={`${step.title}${step.required ? ', required' : ''}. Open My career`} style={{
        ...STAFF_CARD, display: 'flex', alignItems: 'center', gap: 12, minHeight: 72, padding: '12px 16px 12px 12px', boxSizing: 'border-box',
        textDecoration: 'none', color: 'inherit',
      }}>
        <span aria-hidden style={{
          width: 48, height: 48, borderRadius: '50%', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center',
          background: STAFF.lilac, color: STAFF.violet, fontSize: 22,
        }}>
          <FontAwesomeIcon icon={faBullseye} />
        </span>
        <span style={{ flex: 1, minWidth: 0, fontSize: 16, fontWeight: 800, color: STAFF.plum, lineHeight: 1.3, overflowWrap: 'break-word' }}>
          {step.title}
        </span>
        {/* The pill family of §5 "Action required": 12 / 700, 24 high. */}
        {step.required && (
          <span aria-hidden style={{
            flexShrink: 0, display: 'inline-flex', alignItems: 'center', minHeight: 24, padding: '0 8px', boxSizing: 'border-box',
            borderRadius: 999, background: STAFF.amberBg, color: STAFF.amberText, fontSize: 12, fontWeight: 700,
          }}>Required</span>
        )}
        <FontAwesomeIcon icon={faChevronRight} aria-hidden style={{ fontSize: 13, color: STAFF.chevron, flexShrink: 0 }} />
      </Link>
    </section>
  );
}
