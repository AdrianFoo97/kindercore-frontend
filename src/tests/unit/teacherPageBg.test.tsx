import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import { PAGE_BG, TEACHER_PALE, TEACHER_WASH, TEACHER_WASH_FULL, teacherPageBg, teacherWash } from '../../components/common/teacherPageBg';
import { FormSwitch } from '../../components/common/FormRow';

// The staff app's look on a phone (user, 2026-12-01: every page has Guides' colour design): a soft violet wash behind the
// page title that eases into a pale violet all the way down — never the grey (user, 2026-12-27: “bottom should have the
// violet too”), with no hard line; a computer gets flat grey. And the on / off switch takes
// the surface's accent — violet in the staff app, the admin indigo by default.

/** The gradient's colour stops, in order, as [colour, where]. */
const stops = (css: string) => {
  const inner = css.slice('linear-gradient(to bottom, '.length, -1);
  return inner.split(/,\s(?![^(]*\))/).map(s => { const i = s.indexOf(' '); return [s.slice(0, i), s.slice(i + 1)]; });
};
/** A stop's distance in px (behind the iPhone notch, the same `env(safe-area-inset-top)` is added to each). */
const px = (where: string) => (where === '0' ? 0 : Number(where.match(/^calc\((\d+)px \+ env\(safe-area-inset-top\)\)$/)?.[1] ?? NaN));

describe('Staff app — the violet wash behind a page title', () => {
  it('is flat page grey on a computer, and the wash on a phone', () => {
    expect(teacherPageBg(false)).toBe('#f8fafc');
    expect(teacherPageBg(false, 'hero')).toBe('#f8fafc');
    expect(teacherPageBg(true)).toBe(teacherWash('title'));
    expect(teacherPageBg(true, 'hero')).toBe(teacherWash('hero'));
  });

  it('holds violet behind the title, then eases into a pale violet that stays to the foot — never the grey, and never two stops at one point (no hard line)', () => {
    expect(TEACHER_PALE).toBe('#f5f3ff');
    for (const css of [teacherWash('title'), teacherWash('hero'), TEACHER_WASH_FULL]) {
      const s = stops(css);
      expect(s.map(([c]) => c), css).toEqual([TEACHER_WASH, TEACHER_WASH, TEACHER_PALE, TEACHER_PALE]);
      expect(css).not.toContain(PAGE_BG);
      expect([s[0][1], s[3][1]]).toEqual(['0', '100%']);
      // The easing runs below the notch, downwards.
      expect(px(s[2][1]), css).toBeGreaterThan(px(s[1][1]));
      for (const [, w] of s.slice(1, 3)) expect(w).toContain('env(safe-area-inset-top)');
    }
  });

  it('reaches further down behind a hero card than behind a title', () => {
    const eased = (depth: 'title' | 'hero') => px(stops(teacherWash(depth))[2][1]);
    expect(eased('title')).toBe(310); // 190 + 120: fully pale by then
    expect(eased('hero')).toBe(410);
    expect(px(stops(teacherWash('title'))[1][1])).toBe(120);
    expect(px(stops(teacherWash('hero'))[1][1])).toBe(220);
  });
});

describe('Forms — an on / off switch in the surface’s colour', () => {
  const track = (accent?: string) => {
    const { container, unmount } = render(<FormSwitch on onChange={() => {}} title="Pin to the top" accent={accent} />);
    const bg = (container.querySelector('input[role="switch"]')!.nextElementSibling as HTMLElement).style.background;
    unmount();
    return bg;
  };

  it('fills the track with the staff app’s violet when given it, and the admin indigo otherwise; grey when off', () => {
    expect(track('#7c3aed')).toBe('rgb(124, 58, 237)');
    expect(track()).toBe('rgb(90, 103, 216)');
    const { container } = render(<FormSwitch on={false} onChange={() => {}} title="Pin to the top" accent="#7c3aed" />);
    expect((container.querySelector('input[role="switch"]')!.nextElementSibling as HTMLElement).style.background).toBe('rgb(203, 213, 225)');
  });
});
