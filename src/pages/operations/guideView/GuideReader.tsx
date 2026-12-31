import { useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faBullseye, faCirclePlay, faListOl, faStar } from '@fortawesome/free-solid-svg-icons';
import type { ReadableSopTemplate } from '../../../api/sop-templates.js';
import type { SopStep } from '../../../api/sop-steps.js';
import SegmentedControl from '../../../components/common/SegmentedControl.js';
import LoadingSpinner from '../../../components/common/LoadingSpinner.js';
import StaffStateCard from '../../../components/common/StaffStateCard.js';
import { TEACHER_CONTENT_TOP } from '../../../components/common/TeacherTopBar.js';
import { useDelayedFlag } from '../../../hooks/useDelayedFlag.js';
import { useIsMobile } from '../../../hooks/useIsMobile.js';
import { isSafeExternalUrl } from '../../../utils/externalLink.js';
import GuideMoreMenu, { type MenuItem } from './GuideMoreMenu.js';
import ReaderSection from './ReaderSection.js';
import SectionSelect, { ALL_SECTIONS, EMPTY_STEPS_LINE_ID } from './SectionSelect.js';
import { STEPS_VIEW_SEGMENTS, useStepsCollapsed, type StepsView } from './useStepsCollapsed.js';
import { READER, READER_CSS } from './readerLook.js';

// The staff app's How-To Guide page — reading one guide (UI-CONVENTIONS §5 "How-To Guide page — reading one guide"), on a
// phone and, in the staff page column, on a computer. The title on the wash, Full / Steps only and the section dropdown,
// Purpose and the video, then each section as a header that folds its card of steps. Editing lives in the manager view,
// so there is none here. The star and ⋯ sit in the phone's floating top bar; a computer has none, so they sit by the title.

const GLASS: CSSProperties = {
  width: 32, height: 32, borderRadius: '50%', boxSizing: 'border-box', padding: 0, display: 'inline-flex', alignItems: 'center',
  justifyContent: 'center', border: '1px solid rgba(255,255,255,0.32)', background: 'rgba(255,255,255,0.22)',
  backdropFilter: 'blur(22px) saturate(180%)', WebkitBackdropFilter: 'blur(22px) saturate(180%)',
  boxShadow: '0 2px 10px rgba(15,23,42,0.12)', fontSize: 16, color: '#334155', cursor: 'pointer',
};
/** A computer's star and ⋯, beside the title: a quiet 36 circle, tinted on hover (UI-CONVENTIONS §1 staff look). */
const WIDE_BUTTON: CSSProperties = {
  // -4 above and below: centred on the title's first line (22 × 1.25).
  width: 36, height: 36, margin: '-4px 0', borderRadius: 999, padding: 0, border: 'none', background: '#fff', display: 'inline-flex',
  alignItems: 'center', justifyContent: 'center', fontSize: 15, color: READER.muted, cursor: 'pointer', flexShrink: 0,
};
/** The top bar's buttons: the 44 × 44 box is the button (transparent), the 32 px glass circle inside it. */
const BOX: CSSProperties = {
  width: 44, height: 44, padding: 0, border: 'none', background: 'transparent', display: 'flex', alignItems: 'center',
  justifyContent: 'center', cursor: 'pointer',
};

export interface GuideReaderProps {
  rootRef: (el: HTMLDivElement | null) => void;
  template: ReadableSopTemplate;
  steps: SopStep[];
  /** This guide's sections, in Settings order. */
  sections: string[];
  counts: Map<string, number>;
  stepsLoading: boolean;
  stepsFailed: boolean;
  onRetrySteps: () => void;
  /** A retry of the steps under way (the Retry button says so). */
  retryingSteps?: boolean;
  /** A linked guide the reader may open (BR-GUIDE-18), else undefined. */
  linkedGuide: (id: string | null) => { id: string; title: string } | undefined;
  guideHref: (id: string) => string;
  /** Scroll-spy: the top bar's title follows the section being read. */
  sectionRef: (name: string) => (el: HTMLElement | null) => void;
  topbarSlot: HTMLElement | null;
  /** Null when the guide is open only through training (BR-GUIDE-9): no star. */
  star: { on: boolean; label: string; toggle: () => void } | null;
  menu: MenuItem[];
  /** Null when they may not suggest (training only — BR-GUIDE-16). */
  onSuggest: (() => void) | null;
}

export default function GuideReader(p: GuideReaderProps) {
  const { template, steps, sections, counts } = p;
  const stepsView = useStepsCollapsed();
  const view: StepsView = stepsView.collapsed ? 'steps' : 'full';
  const [picked, setSection] = useState(ALL_SECTIONS);
  // A section that's gone (its steps moved or archived since) falls back to all of them.
  const section = picked !== ALL_SECTIONS && !sections.includes(picked) ? ALL_SECTIONS : picked;
  const [folded, setFolded] = useState<ReadonlySet<string>>(new Set());
  const slowSteps = useDelayedFlag(p.stepsLoading);
  const shownSections = section === ALL_SECTIONS ? sections : sections.filter(s => s === section);
  const fold = (name: string) => setFolded(prev => {
    const next = new Set(prev);
    if (next.has(name)) next.delete(name); else next.add(name);
    return next;
  });
  const full = view === 'full';
  const { isMobile } = useIsMobile();
  const title = (
    <h1 style={{ margin: isMobile ? '0 0 16px' : 0, fontSize: 22, fontWeight: 800, lineHeight: 1.25, letterSpacing: '-0.01em', color: READER.text, overflowWrap: 'anywhere', ...(isMobile ? null : { flex: 1, minWidth: 0 }) }}>
      {template.title}
    </h1>
  );

  return (
    <div ref={p.rootRef} style={{
      paddingTop: TEACHER_CONTENT_TOP, paddingLeft: isMobile ? 16 : 32, paddingRight: isMobile ? 16 : 32, paddingBottom: isMobile ? 16 : 40, minHeight: '100%',
      fontFamily: READER.font, color: READER.text, '--sop-accent': READER.accent, '--sop-accent-soft': READER.soft,
    } as CSSProperties}>
      <style>{READER_CSS}</style>
      <div style={{ maxWidth: 640, margin: '0 auto' }}>
      {p.topbarSlot && createPortal(
        <div style={{ display: 'flex', alignItems: 'center' }}>
          {p.star && (
            <button type="button" onClick={p.star.toggle} aria-pressed={p.star.on} aria-label={p.star.label}
              title={p.star.on ? 'Remove from favourites' : 'Add to favourites'} style={BOX}>
              <span aria-hidden style={{ ...GLASS, color: p.star.on ? READER.starOn : READER.muted }}>
                <FontAwesomeIcon icon={faStar} style={{ fontSize: 16 }} />
              </span>
            </button>
          )}
          <GuideMoreMenu items={p.menu} buttonStyle={BOX} circleStyle={GLASS} phone />
        </div>,
        p.topbarSlot,
      )}

      {isMobile ? title : (
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8, marginBottom: 16 }}>
          {title}
          {p.star && (
            <button type="button" onClick={p.star.toggle} aria-pressed={p.star.on} aria-label={p.star.label}
              title={p.star.on ? 'Remove from favourites' : 'Add to favourites'} className="kc-press kc-hover-tint"
              style={{ ...WIDE_BUTTON, color: p.star.on ? READER.starOn : READER.muted }}>
              <FontAwesomeIcon icon={faStar} aria-hidden />
            </button>
          )}
          <GuideMoreMenu items={p.menu} buttonStyle={WIDE_BUTTON} phone={false} />
        </div>
      )}

      {/* The switch takes its natural width; the section list fills the rest, and drops to its own row on a narrow phone. */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
        {/* At its own width, both segments equal and at least 184 together, so the bold "Steps only" fits whole. */}
        <div style={{ flex: '1 0 auto', minWidth: 184 }}>
          <SegmentedControl<StepsView> ariaLabel="How much to show" tone="staff" value={view}
            onChange={v => stepsView.setCollapsed(v === 'steps')}
            segments={STEPS_VIEW_SEGMENTS} />
        </div>
        <div style={{ flex: '1 1 160px', minWidth: 0, display: 'flex' }}>
          <SectionSelect variant="phone" sections={sections} counts={counts} total={steps.length} value={section}
            onChange={setSection} tone="staff" describedBy={!p.stepsLoading && !steps.length ? EMPTY_STEPS_LINE_ID : undefined} />
        </div>
      </div>

      {full && template.goal && (
        // A bullseye in a lilac circle, then "Purpose" on its own line over the text.
        <div style={{ display: 'flex', gap: 12, margin: '0 0 24px', padding: 16, borderRadius: 20, background: '#fff' }}>
          <span aria-hidden style={{
            width: 36, height: 36, borderRadius: 999, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center',
            background: READER.soft, color: READER.accent, fontSize: 16,
          }}><FontAwesomeIcon icon={faBullseye} /></span>
          <p style={{ margin: 0, minWidth: 0, fontSize: 15, lineHeight: 1.5, color: READER.body, overflowWrap: 'anywhere' }}>
            <strong style={{ display: 'block', fontSize: 13, fontWeight: 800, color: READER.accentDeep }}>Purpose</strong>
            {template.goal}
          </p>
        </div>
      )}
      {/* Only an https link is drawn: a stored javascript: or data: link would run inside the app. */}
      {full && template.videoUrl && isSafeExternalUrl(template.videoUrl) && (
        <a href={template.videoUrl} target="_blank" rel="noopener noreferrer" style={{
          display: 'flex', width: 'fit-content', alignItems: 'center', gap: 8, minHeight: 44, margin: '-12px 0 12px',
          fontSize: 15, fontWeight: 700, color: READER.accentDeep, textDecoration: 'none',
        }}>
          <FontAwesomeIcon icon={faCirclePlay} aria-hidden />Watch video
        </a>
      )}

      {p.stepsLoading ? (
        slowSteps ? <div style={{ padding: 32, textAlign: 'center' }}><LoadingSpinner /></div> : null
      ) : p.stepsFailed ? (
        <StaffStateCard tone="error" title="Couldn’t load the steps." action={{ label: 'Retry', onClick: p.onRetrySteps, busy: p.retryingSteps }} />
      ) : steps.length === 0 ? (
        <StaffStateCard icon={faListOl} title="No steps yet." titleId={EMPTY_STEPS_LINE_ID}
          action={p.onSuggest ? { label: 'Suggest an improvement', onClick: p.onSuggest } : undefined} />
      ) : (
        shownSections.map((name, i) => (
          <ReaderSection key={name} name={name} first={i === 0} steps={steps.filter(st => st.section === name)}
            open={!folded.has(name)} onFold={() => fold(name)} headerRef={p.sectionRef(name)}
            collapsedSteps={stepsView.collapsed} isOpen={stepsView.isOpen} toggleStep={stepsView.toggleStep}
            linkedGuide={p.linkedGuide} guideHref={p.guideHref} />
        ))
      )}

      {!p.stepsLoading && !p.stepsFailed && steps.length > 0 && (
        <p style={{ margin: '16px 0 0', fontSize: 13, color: READER.muted, textAlign: 'center' }}>
          Last updated {fmtUpdated(template.updatedAt)} · v{template.currentVersion}
        </p>
      )}
      </div>
    </div>
  );
}

export function fmtUpdated(iso: string): string {
  return new Date(iso).toLocaleDateString('en-MY', { day: 'numeric', month: 'short', year: 'numeric' });
}
