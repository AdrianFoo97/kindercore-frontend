import { useEffect, useRef, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faChevronLeft } from '@fortawesome/free-solid-svg-icons';
import FormModal from '../../components/common/FormModal.js';
import SearchableIconChoices from '../../components/common/SearchableIconChoices.js';
import { CORE_VALUE_ICONS, CORE_VALUE_ICONS_PER_ROW, iconOptionOf } from '../../constants/coreValueIcons.js';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import { SR_ONLY } from '../../utils/srOnly.js';
import { MISSION_TEXT_MAX, MISSION_TITLE_MAX, MISSION_ZH_MAX, lengthProblem, type Mission } from '../../utils/companyProfile.js';
import { FieldPair, INDIGO, IconTile, PositionField, TextField, fieldLabel, missionTile, secondaryButton } from './companyParts.js';

// Add mission / Edit mission (UI-CONVENTIONS §5 "Settings → Company" → Pop-ups): the title and the mission, each with its
// Chinese; an optional icon chosen in a step inside the pop-up (Back returns, a tile chooses and returns); on Edit, the
// Position. Saved by the caller, which keeps the pop-up open with the reason when the save is refused.

export interface MissionDraft { mission: Mission; position: number }

export default function MissionModal({ mission, position, count, onSave, onClose }: {
  /** null: a new mission. */
  mission: Mission | null;
  /** Edit: where it sits now (0-based). */
  position: number;
  /** Edit: how many missions there are. */
  count: number;
  /** Resolves once saved; rejects with the reason to show. */
  onSave: (draft: MissionDraft) => Promise<void>;
  onClose: () => void;
}) {
  const { isMobile } = useIsMobile();
  const [title, setTitle] = useState(mission?.title ?? '');
  const [text, setText] = useState(mission?.text ?? '');
  const [zh, setZh] = useState(mission?.zh ?? '');
  const [icon, setIcon] = useState<string | null>(mission?.icon ?? null);
  const [at, setAt] = useState(position);
  const [choosing, setChoosing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const chooseBtn = useRef<HTMLButtonElement>(null);
  const step = useRef<HTMLDivElement>(null);
  const backBtn = useRef<HTMLButtonElement>(null);
  /** Moved between the fields and the icon step at least once: FormModal places focus only when it opens. */
  const moved = useRef(false);
  // Focus follows the step: into the icon step's search box (a phone: Back — the keyboard would cover the icons), and
  // back on "Choose icon" when it closes (Back, Escape or a pick).
  useEffect(() => {
    if (!moved.current) return;
    if (!choosing) { chooseBtn.current?.focus(); return; }
    if (isMobile) backBtn.current?.focus();
    else step.current?.querySelector<HTMLInputElement>('.icon-search')?.focus();
  }, [choosing, isMobile]);
  const showStep = (on: boolean) => { moved.current = true; setChoosing(on); };

  const titleTooLong = lengthProblem(title, MISSION_TITLE_MAX);
  const textTooLong = lengthProblem(text, MISSION_TEXT_MAX);
  const zhTooLong = lengthProblem(zh, MISSION_ZH_MAX);
  const wrong = titleTooLong ?? textTooLong ?? zhTooLong;
  const problem = !text.trim() ? 'Enter the mission.' : wrong;
  // With no icon, the number it will have: its position (a new one goes last), following the Position field (BR-CO-22).
  const tileWords = icon ? iconOptionOf(icon).label : 'No icon, shows its number';
  const edited = (set: (v: string) => void) => (v: string) => { set(v); setFailed(null); };

  const save = async () => {
    setSaving(true); setFailed(null);
    try {
      await onSave({ mission: { text, zh: zh || null, title: title || null, icon }, position: at });
      onClose();
    } catch (e) {
      setFailed(e instanceof Error && e.message ? e.message : 'Couldn’t save the mission.');
      setSaving(false);
    }
  };

  const titleField = <TextField id="mission-title" label="Title" value={title} onChange={edited(setTitle)} problem={titleTooLong} phone={isMobile} />;
  const textField = <TextField id="mission-text" label="Mission" rows={3} value={text} onChange={edited(setText)} problem={textTooLong} phone={isMobile} />;
  const zhField = <TextField id="mission-zh" label="Mission in Chinese" rows={3} zh value={zh} onChange={edited(setZh)} problem={zhTooLong} phone={isMobile} />;
  const iconField = (
    <div role="group" aria-labelledby="mission-icon-label" style={{ minWidth: 0 }}>
      <span id="mission-icon-label" style={fieldLabel}>Icon</span>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', minHeight: isMobile ? 44 : 36 }}>
        <span title={tileWords} style={{ display: 'inline-flex' }}><IconTile {...missionTile(icon, at)} /></span>
        {/* On a desktop the column beside Title has no room for the words too (they'd wrap): the tile says them on hover,
            and a screen reader still hears them. */}
        <span style={isMobile ? { fontSize: 13, color: '#334155', marginRight: 4 } : SR_ONLY}>{tileWords}</span>
        <button ref={chooseBtn} type="button" onClick={() => showStep(true)} style={secondaryButton(isMobile)}>Choose icon</button>
        {icon && (
          // It goes once pressed: focus moves on to "Choose icon".
          <button type="button" onClick={() => { setIcon(null); chooseBtn.current?.focus(); }} style={{ ...secondaryButton(isMobile), border: 'none', padding: '0 4px', color: '#475569' }}>Remove icon</button>
        )}
      </div>
    </div>
  );

  return (
    <FormModal title={mission ? 'Edit mission' : 'Add mission'} width={640} onClose={onClose}
      primary={{ label: saving ? (mission ? 'Saving…' : 'Adding…') : (mission ? 'Save' : 'Add'), onClick: () => void save(), busy: saving, disabled: !!problem }}
      problemText={failed ?? problem ?? undefined} problemTone={failed || wrong ? 'error' : 'info'}>
      {choosing ? (
        // Escape goes back to the fields (the typed text stays); the search box's own Escape clears its text first.
        <div ref={step} onKeyDown={e => { if (e.key === 'Escape' && !e.defaultPrevented) { e.preventDefault(); showStep(false); } }}>
          <button ref={backBtn} type="button" onClick={() => showStep(false)} style={{
            display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: isMobile ? 44 : 32, padding: 0, marginBottom: 8,
            border: 'none', background: 'none', color: INDIGO, fontSize: isMobile ? 16 : 13, fontWeight: 600, fontFamily: 'inherit', cursor: 'pointer',
          }}>
            <FontAwesomeIcon icon={faChevronLeft} aria-hidden style={{ fontSize: 12 }} />Back
          </button>
          <SearchableIconChoices options={CORE_VALUE_ICONS} perRow={CORE_VALUE_ICONS_PER_ROW.desktop}
            chosen={icon} title="Icon for this mission" phone={isMobile}
            onChoose={key => { setIcon(key); showStep(false); }} />
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* No "Title in Chinese" yet: the server keeps a mission's title in English only (ADR 0070). Desktop: Title | Icon,
              Mission | Mission in Chinese, Position; a phone: Title, Mission, Mission in Chinese, Icon, Position. */}
          {isMobile ? <>
            {titleField}
            {textField}
            {zhField}
            {iconField}
          </> : <>
            <FieldPair phone={false}>{titleField}{iconField}</FieldPair>
            <FieldPair phone={false}>{textField}{zhField}</FieldPair>
          </>}
          {mission && count > 1 && <PositionField id="mission-position" at={at} count={count} onChange={setAt} phone={isMobile} />}
        </div>
      )}
    </FormModal>
  );
}
