import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import type { AutoPlanResult } from '../../api/planner.js';

// The lunch break on the Planner's screens (FB-126; ADR 0053; operations-planner.md BR-PLAN-105, 110, 111; AC-PLAN-129,
// 137, 140; UI-CONVENTIONS §5 "Lunch break", "Flags as built — rulings"): the quiet amber flag (desktop: an icon with its
// reason read out; phone: its own button with a card that any tap closes), and Auto-plan's report of lunch parts it
// couldn't place and days without a break. The screens run for real; only the screen size is faked.

const fake = vi.hoisted(() => ({ mobile: false }));
vi.mock('../../hooks/useIsMobile.js', () => ({ useIsMobile: () => ({ isMobile: fake.mobile, isTablet: fake.mobile, width: fake.mobile ? 390 : 1280 }) }));
const { default: QuietFlag } = await import('../../pages/planner/QuietFlag.js');
const { AutoPlanBanner, AutoPlanResultModal } = await import('../../pages/planner/AutoPlanResult.js');

const LINES = ['Mei’s lunch blocks don’t match her lunch break (45 min).', 'Tue: more than 5 hours without a 30-minute break.'];

beforeEach(() => { fake.mobile = false; });

describe('Planner — the quiet lunch flag', () => {
  it('on a computer is an amber icon whose reason is read out and shown on hover — never a button', () => {
    render(<QuietFlag lines={LINES} />);
    const flag = screen.getByRole('img');
    expect(flag.getAttribute('aria-label')).toBe(LINES.join(' '));
    expect(flag.title).toBe(LINES.join(' '));
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('on a teacher’s chip leaves the tooltip to the chip’s own breakdown, still reading the reason out', () => {
    render(<QuietFlag lines={LINES} tooltip={false} />);
    expect([screen.getByRole('img').title, screen.getByRole('img').getAttribute('aria-label')]).toEqual(['', LINES.join(' ')]);
  });

  it('on a phone is its own 44-pixel button: a tap opens a card with one line per reason, and the next tap anywhere closes it', async () => {
    vi.useFakeTimers();
    try {
      fake.mobile = true;
      render(<QuietFlag lines={LINES} />);
      const button = screen.getByRole('button', { name: LINES.join(' ') });
      expect([button.style.minWidth, button.getAttribute('aria-expanded')]).toEqual(['44px', 'false']);
      fireEvent.click(button);
      expect(button.getAttribute('aria-expanded')).toBe('true');
      const card = screen.getByRole('tooltip');
      expect([...card.children].map(c => c.textContent)).toEqual(LINES);
      await act(async () => { vi.advanceTimersByTime(1); });
      fireEvent.pointerDown(document.body);
      expect(screen.queryByRole('tooltip')).toBeNull();
      // A tap on the icon again opens it again — the icon's own press never reaches the row under it.
      fireEvent.click(button);
      expect(screen.getByRole('tooltip')).toBeTruthy();
      await act(async () => { vi.advanceTimersByTime(1); });
      fireEvent.scroll(window);
      expect(screen.queryByRole('tooltip')).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it('shows nothing with no reason', () => {
    const { container } = render(<QuietFlag lines={[]} />);
    expect(container.innerHTML).toBe('');
  });
});

const RESULT: AutoPlanResult = {
  added: 40, lessons: 40, load: [], unplaced: [], missedPreferences: [],
  lunchUnplaced: [
    { teacherId: 't-mei', teacherName: 'Mei', day: 1, placed: 1, parts: 2, partMinutes: 30, reason: 'No free 30 minutes inside 12 PM to 2 PM.' },
    { teacherId: 't-ali', teacherName: 'Ali', day: 3, placed: 0, parts: 1, partMinutes: 45, reason: 'Lunch times are full: at most 2 at once.' },
  ],
};

describe('Planner — what Auto-plan says about lunch (AC-PLAN-129)', () => {
  it('turns the banner amber when a lunch part wasn’t placed, and counts the parts and the days without a break', () => {
    render(<AutoPlanBanner result={RESULT} restDays={1} onDetails={() => {}} onClose={() => {}} />);
    const banner = screen.getByRole('status');
    expect(banner.textContent).toContain('2 lunch parts couldn’t be placed, and 1 day has more than 5 hours without a break.');
    expect(banner.querySelector('svg')!.getAttribute('data-icon')).toBe('circle-exclamation');
  });

  it('keeps the banner calm when only a day without a break is to report', () => {
    render(<AutoPlanBanner result={{ ...RESULT, lunchUnplaced: [] }} restDays={2} onDetails={() => {}} onClose={() => {}} />);
    expect(screen.getByRole('status').querySelector('svg')!.getAttribute('data-icon')).toBe('circle-info');
    expect(screen.getByRole('status').textContent).toContain('2 days have more than 5 hours without a break.');
  });

  it('lists each teacher’s day whose lunch wasn’t placed, A to Z, with how much was and why — Show opens that teacher’s day', () => {
    const show = vi.fn();
    const restRows = [{ teacherId: 't-mei', name: 'Mei', day: 1, title: 'Mei · Tuesday', sentence: '5 h 30 min in a row, 8 AM to 1:30 PM, without a 30-minute break.' }];
    render(<AutoPlanResultModal result={RESULT} onClose={() => {}} onShow={() => {}} canShow={() => true} restRows={restRows} onShowTeacherDay={show} />);
    const lunch = screen.getByRole('heading', { name: 'Lunch not placed · 2' }).closest('section')!;
    const rows = within(lunch).getAllByRole('button', { name: /^Show / }).map(b => b.getAttribute('aria-label'));
    expect(rows).toEqual(['Show Ali · Thursday', 'Show Mei · Tuesday']);
    expect(lunch.textContent).toContain('Ali · ThursdayLunch not placed.Lunch times are full: at most 2 at once.');
    expect(lunch.textContent).toContain('Mei · Tuesday1 of 2 lunch parts placed.No free 30 minutes inside 12 PM to 2 PM.');
    fireEvent.click(within(lunch).getByRole('button', { name: 'Show Mei · Tuesday' }));
    expect(show).toHaveBeenCalledWith('t-mei', 1);
    const rest = screen.getByRole('heading', { name: 'No break for over 5 hours · 1' }).closest('section')!;
    expect(rest.textContent).toContain('Mei · Tuesday5 h 30 min in a row, 8 AM to 1:30 PM, without a 30-minute break.');
  });

  it('has no lunch sections when every part was placed and every day has its break', () => {
    render(<AutoPlanResultModal result={{ ...RESULT, lunchUnplaced: [] }} onClose={() => {}} onShow={() => {}} canShow={() => true} />);
    expect(screen.queryByRole('heading', { name: /Lunch not placed|No break for over 5 hours/ })).toBeNull();
  });
});
