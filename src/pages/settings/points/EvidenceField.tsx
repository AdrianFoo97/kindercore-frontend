import Segmented from '../../../components/common/Segmented.js';

// Whether a nomination under an earning rule needs a photo, video or PDF (BR-PTS-362 to 364; ADR 0081; UI-CONVENTIONS §5
// "Evidence: Optional / Required per activity"): the last row of the Nominations group, labelled at its left like "Limit
// per person". Shown only while someone can nominate under the rule; the saved choice stays while both switches are off.

const LABEL = 'Evidence';
const LABEL_COLOR = '#334155';

export default function EvidenceField({ mobile, required, onChange }: { mobile: boolean; required: boolean; onChange: (required: boolean) => void }) {
  const choice = (
    <Segmented<'optional' | 'required'> label={LABEL} fit={!mobile} height={mobile ? 44 : 32}
      isOn={k => (k === 'required') === required} onPick={k => onChange(k === 'required')}
      options={[{ key: 'optional', text: 'Optional' }, { key: 'required', text: 'Required' }]} />
  );
  if (mobile) {
    return (
      <div>
        <span aria-hidden style={{ display: 'block', fontSize: 13, fontWeight: 600, color: LABEL_COLOR }}>{LABEL}</span>
        <div style={{ marginTop: 4 }}>{choice}</div>
      </div>
    );
  }
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 12 }}>
      <span aria-hidden style={{ fontSize: 13, fontWeight: 600, color: LABEL_COLOR }}>{LABEL}</span>
      {choice}
    </div>
  );
}
