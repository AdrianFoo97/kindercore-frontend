import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import { PAGE_BG, TEACHER_WASH, teacherPageBg, teacherWash } from '../../components/common/teacherPageBg';
import { FormSwitch } from '../../components/common/FormRow';

// The staff app's look on a phone (user, 2026-12-01: every page has Guides' colour design): a soft violet wash behind the
// page title that fades into the page grey, with no hard line; a computer gets flat grey. And the on / off switch takes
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

  it('rises from page grey to violet and back to grey, below the notch — never two stops at one point (no hard line)', () => {
    for (const depth of ['title', 'hero'] as const) {
      const s = stops(teacherWash(depth));
      expect(s.map(([c]) => c), depth).toEqual([PAGE_BG, TEACHER_WASH, TEACHER_WASH, PAGE_BG, PAGE_BG]);
      expect(s[0][1]).toBe('0');
      expect(s[4][1]).toBe('100%');
      const at = s.slice(0, 4).map(([, w]) => px(w));
      for (let i = 1; i < at.length; i++) expect(at[i], `${depth} stop ${i}`).toBeGreaterThan(at[i - 1]);
      for (const [, w] of s.slice(1, 4)) expect(w).toContain('env(safe-area-inset-top)');
    }
  });

  it('reaches further down behind a hero card than behind a title', () => {
    const end = (depth: 'title' | 'hero') => px(stops(teacherWash(depth))[3][1]);
    expect(end('title')).toBe(190);
    expect(end('hero')).toBeGreaterThan(end('title'));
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
