import { useRef } from 'react';

// One row of equal choices for ONE choice in a form (Operations Planner pop-ups, Settings → Talent matrix): the chosen one
// is raised white with bold text. Several on at once is a different look — toggle pills (e.g. the Planner's DaysPicker) —
// so "one of" and "any of" never look alike (UI-CONVENTIONS §4). Switching views is SegmentedControl, not this.
// A radio group to the keyboard: one Tab stop (the chosen one, else the first that can be picked); the arrow keys, Home
// and End move to another and pick it, skipping those that can't be picked.

const TEXT = '#0f172a';
const MUTED = '#64748b';
/** A choice that can't be picked stays in place, dimmed (never hidden). */
const OFF = '#94a3b8';
const NEXT_KEYS = new Set(['ArrowRight', 'ArrowDown']);
const BACK_KEYS = new Set(['ArrowLeft', 'ArrowUp']);

export default function Segmented<K extends string | number>({ label, options, isOn, onPick, fit, height = 32, describedBy }: {
  label: string; isOn: (k: K) => boolean; onPick: (k: K) => void;
  /**
   * `disabled`: shown but can't be picked (say why beside the control, and point `describedBy` at it). `ariaLabel`:
   * what it's read as when the text alone isn't enough ("EN" → "English"); `lang`: the text's language ("中文" → zh).
   */
  options: { key: K; text: string; disabled?: boolean; ariaLabel?: string; lang?: string }[];
  /** The id of the line that says why a choice is off. */
  describedBy?: string;
  /** As wide as its choices (in a label-left row), not the whole width. */
  fit?: boolean;
  /** Choice height — 44 on a phone where it stands alone. */
  height?: number;
}) {
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const chosen = options.findIndex(o => isOn(o.key));
  const firstOn = options.findIndex(o => !o.disabled);
  // Always one Tab stop, even when none can be picked (it then says why beside it).
  const tabStop = chosen >= 0 ? chosen : firstOn >= 0 ? firstOn : 0;

  /** The next choice that can be picked, `step` (+1 / -1) at a time, round the ends; null when none can. */
  const nextFrom = (from: number, step: number): number | null => {
    for (let n = 1; n <= options.length; n++) {
      const i = (from + step * n + options.length * n) % options.length;
      if (!options[i].disabled) return i;
    }
    return null;
  };
  const onKeyDown = (e: React.KeyboardEvent, at: number) => {
    let to: number | null = null;
    if (NEXT_KEYS.has(e.key)) to = nextFrom(at, 1);
    else if (BACK_KEYS.has(e.key)) to = nextFrom(at, -1);
    else if (e.key === 'Home') to = nextFrom(-1, 1);
    else if (e.key === 'End') to = nextFrom(options.length, -1);
    else return;
    e.preventDefault();
    if (to === null) return;
    buttons.current[to]?.focus();
    onPick(options[to].key);
  };

  return (
    <div role="radiogroup" aria-label={label} aria-describedby={describedBy} style={{ display: 'flex', gap: 2, padding: 2, borderRadius: 10, background: '#f1f5f9', width: fit ? 'fit-content' : undefined }}>
      {options.map((o, i) => {
        const on = isOn(o.key);
        return (
          <button key={String(o.key)} ref={el => { buttons.current[i] = el; }} type="button" role="radio" aria-checked={on} aria-disabled={o.disabled || undefined}
            aria-label={o.ariaLabel} lang={o.lang}
            tabIndex={i === tabStop ? 0 : -1}
            onClick={() => { if (!o.disabled) onPick(o.key); }} onKeyDown={e => onKeyDown(e, i)}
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
