import { useState } from 'react';
import { describe, it, expect } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import Segmented from '../../components/common/Segmented.js';
import PlannerSegmented from '../../pages/planner/Segmented.js';

// The shared one-choice row (components/common/Segmented.tsx — moved from the Operations Planner for Settings → Talent
// matrix; UI-CONVENTIONS §4): a radio group whose chosen option is raised. The Planner still imports it from its old place.

const AXES = [{ key: 'PERFORMANCE', text: 'Performance' }, { key: 'VALUES', text: 'Values' }, { key: 'NOT_COUNTED', text: 'Not counted' }] as const;

describe('Segmented — one choice of a few', () => {
  it('is a named radio group saying which one is chosen, and sends the one picked', () => {
    let picked = '';
    render(<Segmented label="Monthly EI — KPI" options={[...AXES]} isOn={k => k === 'VALUES'} onPick={k => { picked = k; }} />);
    const group = screen.getByRole('radiogroup', { name: 'Monthly EI — KPI' });
    expect(group).toBeInTheDocument();
    expect(screen.getAllByRole('radio').map(r => [r.textContent, r.getAttribute('aria-checked')])).toEqual([
      ['Performance', 'false'], ['Values', 'true'], ['Not counted', 'false'],
    ]);
    fireEvent.click(screen.getByRole('radio', { name: 'Performance' }));
    expect(picked).toBe('PERFORMANCE');
  });

  it('fills the width with equal choices 32 px high by default; “fit” sizes it to its choices, and it takes a phone height', () => {
    const plain = render(<Segmented label="Plain" options={[...AXES]} isOn={() => false} onPick={() => {}} />);
    let group = screen.getByRole('radiogroup');
    expect(group.style.width).toBe('');
    expect(screen.getAllByRole('radio').map(r => [r.style.flex, r.style.minHeight])).toEqual(Array(3).fill(['1 1 0%', '32px']));
    plain.unmount();
    render(<Segmented label="Fit" options={[...AXES]} isOn={() => false} onPick={() => {}} fit height={44} />);
    group = screen.getByRole('radiogroup');
    expect(group.style.width).toBe('fit-content');
    expect(screen.getAllByRole('radio').map(r => [r.style.flex, r.style.minHeight])).toEqual(Array(3).fill(['0 0 auto', '44px'])); // flex: none
  });

  it('keeps a choice that can’t be picked in its place, dimmed and said to be unavailable — a tap on it does nothing (UI-CONVENTIONS §4)', () => {
    const picked: number[] = [];
    const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'].map((text, key) => ({ key, text, disabled: key === 4 }));
    render(<Segmented label="Day" options={days} isOn={() => false} onPick={k => { picked.push(k); }} />);
    const radios = screen.getAllByRole('radio');
    expect(radios.map(r => r.textContent)).toEqual(['Mon', 'Tue', 'Wed', 'Thu', 'Fri']); // never hidden
    const friday = screen.getByRole('radio', { name: 'Fri' });
    expect(friday.getAttribute('aria-disabled')).toBe('true');
    expect(friday.style.color).toBe('rgb(148, 163, 184)'); // #94a3b8
    expect(friday.style.cursor).toBe('default'); // never not-allowed
    fireEvent.click(friday);
    expect(picked).toEqual([]);
    // The others stay as they were: pickable, no aria-disabled, a pointer.
    const thursday = screen.getByRole('radio', { name: 'Thu' });
    expect([thursday.getAttribute('aria-disabled'), thursday.style.cursor]).toEqual([null, 'pointer']);
    fireEvent.click(thursday);
    expect(picked).toEqual([3]);
  });

  it('points the group at the line saying why a choice is off, and reads a choice by its own name and language — “EN” as English, “中文” as Chinese', () => {
    render(<>
      <Segmented label="Language" describedBy="lang-why" isOn={k => k === 'en'} onPick={() => {}} options={[
        { key: 'en', text: 'EN', ariaLabel: 'English' },
        { key: 'zh', text: '中文', ariaLabel: '中文 Chinese', lang: 'zh', disabled: true },
      ]} />
      <p id="lang-why">No Chinese text yet.</p>
    </>);
    expect(screen.getByRole('radiogroup', { name: 'Language' }).getAttribute('aria-describedby')).toBe('lang-why');
    const english = screen.getByRole('radio', { name: 'English' });
    const chinese = screen.getByRole('radio', { name: '中文 Chinese' });
    expect([english.textContent, english.getAttribute('lang')]).toEqual(['EN', null]);
    expect([chinese.textContent, chinese.getAttribute('lang'), chinese.getAttribute('aria-disabled')]).toEqual(['中文', 'zh', 'true']);
  });

  it('adds no description, own name or language when none is given — a choice is read by its text', () => {
    render(<Segmented label="Axis" options={[...AXES]} isOn={() => false} onPick={() => {}} />);
    expect(screen.getByRole('radiogroup').hasAttribute('aria-describedby')).toBe(false);
    for (const r of screen.getAllByRole('radio')) expect([r.hasAttribute('aria-label'), r.hasAttribute('lang')]).toEqual([false, false]);
    expect(screen.getByRole('radio', { name: 'Performance' })).toBeTruthy();
  });

  it('is the very same component the Operations Planner imports from its old place', () => {
    expect(PlannerSegmented).toBe(Segmented);
  });
});

// A radio group to the keyboard (the earning rule form's limit and the Nominate form's Who; UI-CONVENTIONS §4): one Tab
// stop, the arrows / Home / End move and pick, skipping a choice that can't be picked.
describe('Segmented — the keyboard', () => {
  function Picker({ options, start }: { options: { key: string; text: string; disabled?: boolean }[]; start: string | null }) {
    const [on, setOn] = useState(start);
    return <Segmented label="Choice" options={options} isOn={k => k === on} onPick={k => setOn(String(k))} />;
  }
  const FOUR = ['North', 'East', 'South', 'West'].map(text => ({ key: text, text }));
  const tabStops = () => screen.getAllByRole('radio').filter(r => r.tabIndex === 0).map(r => r.textContent);
  const chosen = () => screen.getAllByRole('radio').filter(r => r.getAttribute('aria-checked') === 'true').map(r => r.textContent);

  it('is one Tab stop: the chosen one, else the first that can be picked', () => {
    const one = render(<Picker options={FOUR} start="South" />);
    expect(tabStops()).toEqual(['South']);
    one.unmount();
    render(<Picker options={FOUR.map(o => ({ ...o, disabled: o.text === 'North' }))} start={null} />);
    expect(tabStops()).toEqual(['East']);
  });

  it('moves and picks with the arrow keys, going round the ends, and skips a choice that can’t be picked', () => {
    render(<Picker options={FOUR.map(o => ({ ...o, disabled: o.text === 'East' }))} start="North" />);
    const radio = (name: string) => screen.getByRole('radio', { name });
    fireEvent.keyDown(radio('North'), { key: 'ArrowRight' });
    expect([chosen(), document.activeElement?.textContent, tabStops()]).toEqual([['South'], 'South', ['South']]);
    fireEvent.keyDown(radio('South'), { key: 'ArrowDown' });
    expect(chosen()).toEqual(['West']);
    fireEvent.keyDown(radio('West'), { key: 'ArrowRight' });
    expect(chosen()).toEqual(['North']); // round the end
    fireEvent.keyDown(radio('North'), { key: 'ArrowLeft' });
    expect(chosen()).toEqual(['West']); // and back round
    fireEvent.keyDown(radio('West'), { key: 'ArrowUp' });
    expect(chosen()).toEqual(['South']);
    fireEvent.keyDown(radio('South'), { key: 'ArrowUp' });
    expect(chosen()).toEqual(['North']); // East skipped
  });

  it('goes to the first and the last that can be picked with Home and End', () => {
    render(<Picker options={FOUR.map(o => ({ ...o, disabled: o.text === 'North' || o.text === 'West' }))} start="East" />);
    fireEvent.keyDown(screen.getByRole('radio', { name: 'East' }), { key: 'End' });
    expect([chosen(), document.activeElement?.textContent]).toEqual([['South'], 'South']);
    fireEvent.keyDown(screen.getByRole('radio', { name: 'South' }), { key: 'Home' });
    expect([chosen(), document.activeElement?.textContent]).toEqual([['East'], 'East']);
  });

  it('can still be reached with Tab when none can be picked — the first one — and the keys then pick nothing', () => {
    const picked: string[] = [];
    render(<Segmented label="Choice" options={FOUR.map(o => ({ ...o, disabled: true }))} isOn={() => false} onPick={k => { picked.push(k); }} />);
    expect(tabStops()).toEqual(['North']);
    for (const key of ['ArrowRight', 'ArrowLeft', 'Home', 'End']) fireEvent.keyDown(screen.getByRole('radio', { name: 'North' }), { key });
    expect(picked).toEqual([]);
  });

  it('leaves every other key alone, so Tab still moves on', () => {
    render(<Picker options={FOUR} start="North" />);
    expect(fireEvent.keyDown(screen.getByRole('radio', { name: 'North' }), { key: 'Tab' })).toBe(true);
    expect(fireEvent.keyDown(screen.getByRole('radio', { name: 'North' }), { key: 'ArrowRight' })).toBe(false);
  });
});
