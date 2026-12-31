import { useId } from 'react';
import { Link } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faChevronDown, faChevronRight, faChevronUp } from '@fortawesome/free-solid-svg-icons';
import type { SopStep } from '../../../api/sop-steps.js';
import { StepPhotoPanel } from '../guidePhotos/StepPhoto.js';
import { detailLinesOf, renderDetailLines } from './detailLines.js';
import { READER } from './readerLook.js';

// One section of a guide read on a phone: its header — a button that folds the section's card — and the card, one step
// a row with hairlines between. Full shows every step's body; Steps only shows titles, a step opening at a tap.

/** The step number's circle. */
const CHIP = 28;
/** Where the line between steps starts: 16 padding, the 28 number, 12 — under the step's title. */
const HAIRLINE_INSET = 56;

interface Props {
  name: string;
  /** The first section sits right under what's above it. */
  first: boolean;
  steps: SopStep[];
  open: boolean;
  onFold: () => void;
  headerRef: (el: HTMLElement | null) => void;
  collapsedSteps: boolean;
  isOpen: (id: string) => boolean;
  toggleStep: (id: string) => void;
  linkedGuide: (id: string | null) => { id: string; title: string } | undefined;
  guideHref: (id: string) => string;
}

export default function ReaderSection({ name, first, steps, open, onFold, headerRef, collapsedSteps, isOpen, toggleStep, linkedGuide, guideHref }: Props) {
  const cardId = useId();
  return (
    <section style={{ marginTop: first ? 0 : 24 }}>
      <button ref={headerRef} type="button" onClick={onFold} aria-expanded={open} aria-controls={open ? cardId : undefined} style={{
        display: 'flex', alignItems: 'center', gap: 8, width: '100%', minHeight: 44, padding: 0, marginBottom: 8, border: 'none',
        background: 'transparent', textAlign: 'left', fontFamily: 'inherit', cursor: 'pointer', color: READER.text,
      }}>
        <span style={{ minWidth: 0, fontSize: 20, fontWeight: 800, lineHeight: 1.25, letterSpacing: '-0.01em' }}>{name}</span>
        <span style={{ fontSize: 15, fontWeight: 700, color: READER.muted, fontVariantNumeric: 'tabular-nums' }}>{steps.length}</span>
        {/* Its 44 box overhangs by 12, so the glyph lines up with the cards' right edge. */}
        <span aria-hidden style={{ marginLeft: 'auto', marginRight: -12, width: 44, height: 44, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <FontAwesomeIcon icon={faChevronUp} className="guide-chevron" style={{ fontSize: 14, color: READER.muted, transform: open ? 'none' : 'rotate(180deg)' }} />
        </span>
      </button>
      {open && (
        <ol id={cardId} className="guide-fade" style={{
          listStyle: 'none', margin: 0, padding: 0, ...READER.card,
        }}>
          {steps.map((st, i) => (
            <ReaderStep key={st.id} step={st} number={i + 1} divider={i > 0} collapsed={collapsedSteps} open={isOpen(st.id)}
              onToggle={() => toggleStep(st.id)} linked={linkedGuide(st.linkedTemplateId ?? null)} guideHref={guideHref} />
          ))}
        </ol>
      )}
    </section>
  );
}

function ReaderStep({ step, number, divider, collapsed, open, onToggle, linked, guideHref }: {
  step: SopStep; number: number; divider: boolean; collapsed: boolean; open: boolean; onToggle: () => void;
  linked: { id: string; title: string } | undefined; guideHref: (id: string) => string;
}) {
  const lines = detailLinesOf(step.detail);
  const hasMore = lines.length > 0 || !!step.imageId || !!linked;
  const body = (
    <>
      {lines.length > 0 && (
        <div className="guide-detail" style={{ marginTop: 4, fontSize: 15, lineHeight: 1.5, color: READER.body }}>
          {renderDetailLines(lines, { list: { margin: '0 0 4px', paddingLeft: 18 }, para: { margin: '0 0 4px' }, item: { marginTop: 2 } })}
        </div>
      )}
      {step.imageId && <StepPhotoPanel imageId={step.imageId} alt={step.title} />}
      {linked && (
        <Link to={guideHref(linked.id)} style={{
          display: 'flex', width: 'fit-content', alignItems: 'center', gap: 6, minHeight: 44, marginTop: -8, marginBottom: -12,
          fontSize: 15, fontWeight: 700, color: READER.accentDeep, textDecoration: 'none',
        }}>
          Open “{linked.title}”<FontAwesomeIcon icon={faChevronRight} aria-hidden style={{ fontSize: 10 }} />
        </Link>
      )}
    </>
  );
  const chip = (
    <span aria-hidden style={{
      width: CHIP, height: CHIP, flexShrink: 0, borderRadius: '50%', background: READER.soft, color: READER.accentDeep, fontSize: 13,
      fontWeight: 800, fontVariantNumeric: 'tabular-nums', display: 'flex', alignItems: 'center', justifyContent: 'center',
    }}>{number}</span>
  );
  const title = <span style={{ flex: 1, minWidth: 0, fontSize: 16, fontWeight: 800, lineHeight: 1.35, color: READER.text }}>{step.title}</span>;
  // Between steps, a hairline from under the title to 16 short of the card's edge.
  const hairline = divider ? <div aria-hidden style={{ height: 1, margin: `0 16px 0 ${HAIRLINE_INSET}px`, background: READER.hairline }} /> : null;

  if (!collapsed) {
    return (
      <li>
        {hairline}
        {/* No hanging indent: the number sits in the title's row, the body runs the card's full width under both. */}
        <div style={{ padding: 16 }}>
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
            <span style={{ marginTop: -2, display: 'flex', flexShrink: 0 }}>{chip}</span>{title}
          </div>
          {body}
        </div>
      </li>
    );
  }

  // Steps only: the row (title + chevron) is the button — never the whole card, so links inside stay their own targets.
  const row = { display: 'flex', alignItems: 'center', gap: 12, width: '100%', minHeight: 56, padding: '14px 4px 14px 16px', boxSizing: 'border-box' } as const;
  return (
    <li>
      {hairline}
      {hasMore ? (
        <button type="button" onClick={onToggle} aria-expanded={open} aria-label={`${open ? 'Hide' : 'Show'} details of “${step.title}”`} style={{
          ...row, border: 'none', background: 'transparent', textAlign: 'left', fontFamily: 'inherit', cursor: 'pointer',
        }}>
          {chip}{title}
          <span aria-hidden style={{ width: 44, height: 44, margin: '-12px 0', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <FontAwesomeIcon icon={faChevronDown} className="guide-chevron" style={{ fontSize: 12, color: READER.chevron, transform: open ? 'rotate(180deg)' : 'none' }} />
          </span>
        </button>
      ) : (
        <div style={row}>{chip}{title}</div>
      )}
      {open && hasMore && (
        <div className="guide-fade" style={{ padding: '0 16px 16px', marginTop: -8 }}>{body}</div>
      )}
    </li>
  );
}
