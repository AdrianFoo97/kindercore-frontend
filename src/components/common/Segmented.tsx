// One row of equal choices for ONE choice in a form (Operations Planner pop-ups, Settings → Talent matrix): the chosen one
// is raised white with bold text. Several on at once is a different look — toggle pills (e.g. the Planner's DaysPicker) —
// so "one of" and "any of" never look alike (UI-CONVENTIONS §4). Switching views is SegmentedControl, not this.

const TEXT = '#0f172a';
const MUTED = '#64748b';
/** A choice that can't be picked stays in place, dimmed (never hidden). */
const OFF = '#94a3b8';

export default function Segmented<K extends string | number>({ label, options, isOn, onPick, fit, height = 32 }: {
  label: string; isOn: (k: K) => boolean; onPick: (k: K) => void;
  /** `disabled`: shown but can't be picked (say why beside the control). */
  options: { key: K; text: string; disabled?: boolean }[];
  /** As wide as its choices (in a label-left row), not the whole width. */
  fit?: boolean;
  /** Choice height — 44 on a phone where it stands alone. */
  height?: number;
}) {
  return (
    <div role="radiogroup" aria-label={label} style={{ display: 'flex', gap: 2, padding: 2, borderRadius: 10, background: '#f1f5f9', width: fit ? 'fit-content' : undefined }}>
      {options.map(o => {
        const on = isOn(o.key);
        return (
          <button key={String(o.key)} type="button" role="radio" aria-checked={on} aria-disabled={o.disabled || undefined}
            onClick={() => { if (!o.disabled) onPick(o.key); }}
            style={{
              flex: fit ? 'none' : 1, minWidth: 0, minHeight: height, padding: fit ? '0 12px' : '0 6px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6, border: 'none', borderRadius: 8,
              background: on ? '#fff' : 'transparent', boxShadow: on ? '0 1px 2px rgba(15,23,42,0.12)' : 'none', color: o.disabled ? OFF : on ? TEXT : MUTED,
              fontSize: 13, fontWeight: on ? 700 : 500, fontFamily: 'inherit', cursor: o.disabled ? 'default' : 'pointer', whiteSpace: 'nowrap',
            }}>
            {o.text}
          </button>
        );
      })}
    </div>
  );
}
