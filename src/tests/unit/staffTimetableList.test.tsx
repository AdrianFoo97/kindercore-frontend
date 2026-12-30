import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { MyTimetable, MyTimetableBlock, WorkHours } from '../../api/staffTimetable.js';
import type { PersonalTask, PersonalTasks } from '../../api/personalTasks.js';
import { ToastProvider } from '../../components/common/Toast.js';
import { DeleteDialogProvider } from '../../components/common/DeleteDialog.js';

// Staff app → Timetable on a phone (user, 2026-12-28): a "Schedule | Planner" switch under the days, on your own Mine only,
// opening on Schedule and remembered on the device (localStorage kc-timetable-mode).
//  • Schedule — the day as a Google-Calendar hour grid: an hour ruler, each lesson, school task and personal task as a block
//    placed by its time and as tall as it lasts, free time as empty space, the time outside working hours lightly shaded,
//    today's now line; nothing to add. A colleague's timetable and By class get only this, with no switch.
//  • Planner — the day as an agenda: one-line times, the free time inside working hours as violet boxes (an hour or more)
//    or slim rows with “+ Add task” (opening a new task on that time, at most an hour), “+ Add task” beside the weekday,
//    the closing time with a hairline, and today's now line (pinned to the top of a slim row).
// No Timeline and no floating “+” any more; an old ?layout=timeline link opens the Schedule. The page, both views and the
// task pop-up run for real; the timetable and personal-task requests are faked. The agenda's maths: dayAgenda.test.ts.
// Days: 0 = Monday … 4 = Friday; 2026-12-02 is a Wednesday.

vi.setConfig({ testTimeout: 15_000 });

const api = vi.hoisted(() => ({
  fetchStaffTimetable: vi.fn<(id: string) => Promise<MyTimetable>>(),
  fetchPersonalTasks: vi.fn<(id: string) => Promise<PersonalTasks>>(),
  mobile: true,
}));
vi.mock('../../api/staffTimetable.js', async orig => ({
  ...(await orig<typeof import('../../api/staffTimetable.js')>()),
  fetchStaffTimetable: (id: string) => api.fetchStaffTimetable(id),
  fetchMyShadowing: async () => ({ people: [], shadowedBy: [] }),
  fetchTimetableTeam: async () => [{ id: 't-ben', name: 'Ben' }],
  fetchTimetableClasses: async () => [{ id: 'c-n1', name: 'N1', branchName: 'Bukit Indah' }],
  fetchClassTimetable: async () => ({
    className: 'N1', branchName: 'Bukit Indah', openMinute: 480, closeMinute: 1080, workHours: { startMinute: 480, endMinute: 1080, days: [] },
    blocks: [{ dayOfWeek: 2, startMinute: 570, durationMinutes: 60, subject: 'Science', color: '#3b82f6', teachers: ['Tina', 'Ben'] }],
  }),
}));
vi.mock('../../api/personalTasks.js', async orig => ({
  ...(await orig<typeof import('../../api/personalTasks.js')>()),
  fetchPersonalTasks: (id: string) => api.fetchPersonalTasks(id),
}));
vi.mock('../../hooks/useIsMobile.js', () => ({ useIsMobile: () => ({ isMobile: api.mobile, isTablet: false, width: api.mobile ? 390 : 1280 }) }));
// jsdom drops a gradient with calc() and env() from a style; the page gets a plain stand-in it keeps (the real one is
// checked in teacherPageBg.test.tsx).
vi.mock('../../components/common/teacherPageBg.js', async orig => ({
  ...(await orig<typeof import('../../components/common/teacherPageBg.js')>()),
  TEACHER_WASH_FULL: 'rgb(245, 243, 255)',
}));
const { default: TeacherTimetablePage } = await import('../../pages/timetable/TeacherTimetablePage.js');
const { categoryTone } = await import('../../components/common/categoryTone.js');
Element.prototype.scrollIntoView = function () { /* nothing to scroll in jsdom */ };

const at = (h: number, m = 0) => h * 60 + m;
const EIGHT_TO_FIVE: WorkHours = { startMinute: at(8), endMinute: at(17), days: [] };
const block = (over: Partial<MyTimetableBlock>): MyTimetableBlock => ({
  dayOfWeek: 2, startMinute: at(9, 30), durationMinutes: 60, kind: 'lesson', title: 'Science', color: '#22c55e', icon: null, classId: 'c-n1', className: 'N1', branchName: 'Bukit Indah', ...over,
});
const SCIENCE = block({});
const LUNCH = block({ startMinute: at(12, 30), durationMinutes: 30, kind: 'task', title: 'Lunch Break', classId: null, className: null, icon: 'meal' });
/** Wednesday 1:30–4:30 PM: leaves 30 minutes free either side of it. */
const MARKING: PersonalTask = { id: 'pt-1', title: 'Mark workbooks', dayOfWeek: 2, startMinute: at(13, 30), durationMinutes: 180 };
const timetable = (blocks: MyTimetableBlock[], workHours: WorkHours = EIGHT_TO_FIVE): MyTimetable => ({
  teacherName: 'Tina', blocks, workHours,
  branches: [{ name: 'Bukit Indah', timetable: 'Term 1', publishedAt: null, openMinute: at(8), closeMinute: at(18) }],
});
const MODE_KEY = 'kc-timetable-mode';

let where = '';
function Address() { const l = useLocation(); where = l.pathname + l.search; return null; }
const show = (address = '/teachers/t-tina/timetable?day=2') => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <ToastProvider>
      <DeleteDialogProvider>
        <MemoryRouter initialEntries={[address]}>
          <Routes><Route path="/teachers/:id/timetable" element={<><TeacherTimetablePage /><Address /></>} /></Routes>
        </MemoryRouter>
      </DeleteDialogProvider>
    </ToastProvider>
  </QueryClientProvider>,
);
const srOnly = (el: Element) => (el as HTMLElement).style.position === 'absolute' && (el as HTMLElement).style.width === '1px';
/** What's on screen: the text without the parts only screen readers hear. */
const visibleText = (el: Element) => { const c = el.cloneNode(true) as HTMLElement; c.querySelectorAll('span').forEach(x => { if (srOnly(x)) x.remove(); }); return c.textContent ?? ''; };
const saidOnly = (el: Element) => [...el.querySelectorAll('span')].filter(srOnly).map(s => s.textContent).join('');
/** A colour as the browser stores it in a style (jsdom keeps `color-mix(…)` as written, a hex as rgb()). */
const asCss = (colour: string) => { const probe = document.createElement('span'); probe.style.color = colour; return probe.style.color; };
/** How a school task's block looks: the element with its 4 px left bar (fill + bar), its icon's colour, its name's colour. */
const taskLook = (li: HTMLElement, name: string) => {
  const box = [li, ...li.querySelectorAll<HTMLElement>('div, span')].find(e => e.style.borderLeft.startsWith('4px solid'))!;
  const icon = li.querySelector('svg') as unknown as HTMLElement;
  const named = [li, ...li.querySelectorAll<HTMLElement>('*')].filter(e => e.style?.color && e.textContent?.includes(name)).pop()!;
  return { fill: box.style.background, bar: box.style.borderLeft, icon: icon.style.color, name: named.style.color };
};
/** What BR-TCAT-17 asks of a school task on the staff Timetable, in the colour of its category. */
const schoolTaskIn = (colour: string) => {
  expect(asCss(categoryTone(colour).fg), 'jsdom keeps the deeper tone').not.toBe('');
  return { fill: 'rgb(241, 238, 248)', bar: `4px solid ${asCss(colour)}`, icon: asCss(categoryTone(colour).fg), name: 'rgb(59, 51, 85)' };
};
/** The day card, and its entries: the Schedule's blocks, or the Planner's rows. */
const dayCard = () => screen.getByRole('region', { name: 'Wednesday' });
const entries = () => within(dayCard()).getAllByRole('listitem');
const entryWith = (words: string) => {
  const li = entries().find(r => visibleText(r).includes(words));
  if (!li) throw new Error(`No entry “${words}”: ${entries().map(visibleText).join(' | ')}`);
  return li;
};
const modeSwitch = () => screen.queryByRole('tablist', { name: 'Schedule or planner' });
const pick = (mode: 'Schedule' | 'Planner') => fireEvent.click(within(modeSwitch()!).getByRole('tab', { name: mode }));
const picked = () => within(modeSwitch()!).getAllByRole('tab').find(t => t.getAttribute('aria-selected') === 'true')?.textContent;
const dayShown = async () => { await screen.findByText('Science'); return dayCard(); };
const plannerShown = async () => { await dayShown(); pick('Planner'); await screen.findByText('2 hours free'); return dayCard(); };
/** The free-time box in a Planner row (it carries the solid edge). */
const freeBox = (li: HTMLElement) => [...li.querySelectorAll('div')].find(d => d.style.border.startsWith('1px')) as HTMLElement;
const slotLinks = () => screen.queryAllByRole('button', { name: /^Add task, / });
const anyAdd = () => screen.queryAllByRole('button', { name: /Add task/ });
const nowLine = () => document.querySelector('[data-now-line]') as HTMLElement | null;
/** An hour label in the grid's ruler (hidden from screen readers, like the whole ruler). */
const hourLabel = (within: Element, text: string) => [...within.querySelectorAll<HTMLElement>('div[aria-hidden] > span')].find(x => x.textContent === text)!;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-02T07:00:00')); // a Wednesday, before work
  localStorage.setItem('user', JSON.stringify({ id: 'u-tina', teacherId: 't-tina', name: 'Tina', email: 't@x', role: 'USER' }));
  localStorage.removeItem(MODE_KEY);
  api.mobile = true;
  api.fetchStaffTimetable.mockResolvedValue(timetable([SCIENCE, LUNCH]));
  api.fetchPersonalTasks.mockImplementation(async () => ({ managersCanSee: true, tasks: [MARKING] }));
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  localStorage.removeItem('user');
  localStorage.removeItem(MODE_KEY);
  api.fetchStaffTimetable.mockReset();
  api.fetchPersonalTasks.mockReset();
});

describe('Staff Timetable on a phone — Schedule or Planner', () => {
  it('shows the Schedule | Planner switch under the days on your own Mine, opening on Schedule', async () => {
    show();
    await dayShown();
    expect(modeSwitch()).not.toBeNull();
    expect(picked()).toBe('Schedule');
    // Under the Mon–Fri days, before the day card.
    const days = screen.getByRole('tab', { name: /^Wednesday/ }).closest('[role="tablist"]')!;
    expect(days.compareDocumentPosition(modeSwitch()!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(modeSwitch()!.compareDocumentPosition(dayCard()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(within(modeSwitch()!).getAllByRole('tab').map(t => t.textContent)).toEqual(['Schedule', 'Planner']);
  });

  it('remembers the choice on this device — the Planner opens next time; nothing stored, or something unreadable, opens Schedule', async () => {
    const first = show();
    await dayShown();
    pick('Planner');
    await screen.findByText('2 hours free');
    expect(localStorage.getItem(MODE_KEY)).toBe('planner');
    first.unmount();

    const again = show();
    await screen.findByText('2 hours free');
    expect(picked()).toBe('Planner');
    pick('Schedule');
    await waitFor(() => expect(screen.queryByText('2 hours free')).toBeNull());
    expect(localStorage.getItem(MODE_KEY)).toBe('schedule');
    again.unmount();

    localStorage.setItem(MODE_KEY, 'timeline');
    const odd = show();
    await dayShown();
    expect(picked()).toBe('Schedule');
    odd.unmount();

    // Storage blocked (private mode): Schedule, and switching still works for this visit.
    const { getItem, setItem } = Storage.prototype;
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(function (this: Storage, key: string) { if (key === MODE_KEY) throw new Error('blocked'); return getItem.call(this, key); });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, key: string, v: string) { if (key === MODE_KEY) throw new Error('blocked'); setItem.call(this, key, v); });
    show();
    await dayShown();
    expect(picked()).toBe('Schedule');
    pick('Planner');
    expect(await screen.findByText('2 hours free')).toBeTruthy();
  });

  it('gives someone else’s timetable and By class the Schedule only, with no switch — even when the Planner was chosen', async () => {
    localStorage.setItem(MODE_KEY, 'planner');
    const ben = show('/teachers/t-ben/timetable?day=2');
    await dayShown();
    expect(modeSwitch()).toBeNull();
    expect(screen.queryByText(/free/)).toBeNull(); // the calendar, not the Planner's list
    expect(anyAdd()).toEqual([]);
    ben.unmount();

    show('/teachers/t-tina/timetable?day=2&view=class&class=c-n1');
    await dayShown();
    expect(modeSwitch()).toBeNull();
    expect(screen.queryByText(/free/)).toBeNull();
    expect(anyAdd()).toEqual([]);
  });

  it('opens an old “?layout=timeline” link on the Schedule — there is no Timeline and no floating “+” any more', async () => {
    show('/teachers/t-tina/timetable?day=2&layout=timeline');
    await dayShown();
    expect(picked()).toBe('Schedule');
    expect(screen.queryByRole('button', { name: /Show (timeline|list)/ })).toBeNull();
    expect(anyAdd()).toEqual([]);
    expect(screen.queryAllByRole('button').filter(b => b.style.position === 'fixed')).toEqual([]);
  });
});

describe('Staff Timetable on a phone — the Schedule, an hour grid', () => {
  it('places each block by its time and as tall as it lasts, under an hour ruler from 8 AM to 5 PM', async () => {
    show();
    await dayShown();
    // 64 px an hour from 8 AM: Science 9:30–10:30, Lunch 12:30–1, Mark workbooks 1:30–4:30 (each 2 px short of its slot, 1 px in).
    const place = (name: string) => { const li = entryWith(name); return [li.style.top, li.style.height]; };
    expect(place('Science')).toEqual(['97px', '62px']);
    expect(place('Lunch Break')).toEqual(['289px', '30px']);
    expect(place('Mark workbooks')).toEqual(['353px', '190px']);
    for (const hour of ['8 AM', '9 AM', '12 PM', '5 PM']) expect(within(dayCard()).getByText(hour)).toBeTruthy();
    expect(within(dayCard()).queryByText('6 PM')).toBeNull();
  });

  it('shows free time as empty space, and nothing to add — no “+ Add task” anywhere, not even beside the weekday', async () => {
    show();
    await dayShown();
    // Only the three blocks: no rows for the free time between them.
    expect(entries().map(visibleText)).toEqual(['ScienceN19:30–10:30 AM', 'Lunch Break', 'Mark workbooks1:30–4:30 PM']);
    expect(screen.queryByText(/free|unscheduled/)).toBeNull();
    expect(anyAdd()).toEqual([]);
    expect(within(dayCard()).getByRole('heading', { level: 2, name: 'Wednesday' })).toBeTruthy();
  });

  it('shades the time outside working hours very lightly', async () => {
    // Works 9 AM to 4 PM; the task runs to 4:30, so the grid reaches 5 PM and 4–5 is outside their hours.
    api.fetchStaffTimetable.mockResolvedValue(timetable([SCIENCE], { startMinute: at(9), endMinute: at(16), days: [] }));
    show();
    await dayShown();
    const shade = [...dayCard().querySelectorAll('div[aria-hidden]')].filter(d => (d as HTMLElement).style.background === 'rgb(244, 245, 248)') as HTMLElement[];
    expect(shade.map(d => [d.style.top, d.style.height])).toEqual([['448px', '64px']]); // 4 PM to 5 PM (from 9 AM)
  });

  it('draws a lesson in its colour with the class chip and its time, and a short school task as its title only — its time said to screen readers', async () => {
    show();
    await dayShown();
    const science = entryWith('Science');
    const bar = science.querySelector('span[style*="border-left"]') as HTMLElement;
    expect(bar.style.borderLeft).toBe('4px solid rgb(34, 197, 94)'); // its own colour, #22c55e
    expect(visibleText(science)).toBe('ScienceN19:30–10:30 AM');
    expect(saidOnly(science)).toContain('Class ');
    // Lunch is 30 min (30 px, under 40): no time line on it; the icon HR picked; inert.
    const lunch = entryWith('Lunch Break');
    expect(visibleText(lunch)).toBe('Lunch Break');
    expect(saidOnly(lunch)).toBe('Task, , 12:30–1 PM');
    expect(lunch.querySelector('svg[data-icon="utensils"]')).not.toBeNull();
    expect(within(lunch).queryByRole('button')).toBeNull();
  });

  it('draws a school task in the soft lilac-grey fill with its category’s colour on the left bar and, deeper, on its icon, its name in ink — in the Schedule and the Planner, green and then teal (AC-TCAT-15, 17)', async () => {
    const green = show();
    await dayShown();
    expect(taskLook(entryWith('Lunch Break'), 'Lunch Break')).toEqual(schoolTaskIn('#22c55e'));
    pick('Planner');
    await screen.findByText('2 hours free');
    expect(taskLook(entryWith('Lunch Break'), 'Lunch Break')).toEqual(schoolTaskIn('#22c55e'));
    green.unmount();

    // Break changed to teal: the server now sends Lunch Break in teal.
    localStorage.removeItem(MODE_KEY);
    api.fetchStaffTimetable.mockResolvedValue(timetable([SCIENCE, { ...LUNCH, color: '#14b8a6' }]));
    show();
    await dayShown();
    expect(taskLook(entryWith('Lunch Break'), 'Lunch Break')).toEqual(schoolTaskIn('#14b8a6'));
    expect(entryWith('Science').querySelector('span[style*="border-left"]')!.getAttribute('style')).not.toContain('241, 238, 248'); // a lesson keeps its wash
  });

  it('never draws a block under 22 px, and gives a short task of your own a 44 px tap area', async () => {
    const QUICK: PersonalTask = { id: 'pt-2', title: 'Call parent', dayOfWeek: 2, startMinute: at(11), durationMinutes: 15 };
    api.fetchPersonalTasks.mockImplementation(async () => ({ managersCanSee: true, tasks: [MARKING, QUICK] }));
    show();
    await dayShown();
    const quick = entryWith('Call parent');
    expect(quick.style.height).toBe('22px'); // 15 min is 16 px, drawn at 22
    const button = within(quick).getByRole('button');
    const reach = [...button.children].find(c => (c as HTMLElement).style.top === '-11px') as HTMLElement;
    expect(reach, 'the hit area reaching 44 px').toBeTruthy();
    expect(reach.style.bottom).toBe('-11px');
  });

  it('sets a task that clashes beside the lesson, with the amber “!” and the clash said to screen readers', async () => {
    const OVERLAP: PersonalTask = { id: 'pt-3', title: 'Reading', dayOfWeek: 2, startMinute: at(10), durationMinutes: 30 };
    api.fetchPersonalTasks.mockImplementation(async () => ({ managersCanSee: true, tasks: [OVERLAP] }));
    show();
    await dayShown();
    const reading = entryWith('Reading');
    expect(reading.querySelector('svg[data-icon="circle-exclamation"]')).not.toBeNull();
    expect(saidOnly(reading)).toContain('Clashes with Science · N1.');
    // Two lanes, side by side.
    expect(entryWith('Science').style.width).toBe('calc(50% - 4px)');
    expect(reading.style.width).toBe('calc(50% - 4px)');
    expect(entryWith('Lunch Break').style.width).toBe('calc(100% - 4px)');
  });

  it('draws today’s now line where now is, and marks the block holding now for screen readers — and on another day none', async () => {
    vi.setSystemTime(new Date('2026-12-02T09:45:00'));
    const today = show();
    await dayShown();
    expect(nowLine()).not.toBeNull();
    expect(nowLine()!.getAttribute('aria-hidden')).toBe('true');
    expect(nowLine()!.style.top).toBe('111px'); // 1¾ hours below 8 AM is 112 px, the 2 px line centred on it
    const current = entries().filter(li => li.getAttribute('aria-current') === 'time');
    expect(current.map(visibleText)).toEqual(['ScienceN19:30–10:30 AM']);
    expect(saidOnly(current[0])).toMatch(/^Now, /);
    today.unmount();

    show('/teachers/t-tina/timetable?day=4');
    await screen.findByText('Nothing planned on Friday.');
    expect(nowLine()).toBeNull();
  });

  it('shows the time in a violet pill on the now line — “10:05”, hidden from screen readers — hiding the 10 AM label it would cover but not 11 AM', async () => {
    vi.setSystemTime(new Date('2026-12-02T10:05:00'));
    show();
    await dayShown();
    const pill = dayCard().querySelector('[data-now-pill]') as HTMLElement;
    expect([pill.textContent, pill.getAttribute('aria-hidden')]).toEqual(['10:05', 'true']);
    expect(hourLabel(dayCard(), '10 AM').style.visibility).toBe('hidden');
    expect(hourLabel(dayCard(), '11 AM').style.visibility).toBe('');
    // The line itself stays where it was: 2 1/12 hours below 8 AM, the 2 px line centred on it.
    expect(nowLine()!.style.top).toBe(`${((at(10, 5) - at(8)) / 60) * 64 - 1}px`);
    const current = entries().filter(li => li.getAttribute('aria-current') === 'time');
    expect(saidOnly(current[0])).toMatch(/^Now, /);
  });

  it('opens a task in a centred pop-up when it’s tapped — your own to change it, a colleague’s to read', async () => {
    const mine = show();
    await dayShown();
    fireEvent.click(within(entryWith('Mark workbooks')).getByRole('button'));
    const s = await screen.findByRole('dialog', { name: 'Edit task' });
    expect((within(s).getByLabelText('Title') as HTMLInputElement).value).toBe('Mark workbooks');
    // The pop-up (user, 2026-12-28: “use pop up instead of this”), not the bottom sheet: centred, no grabber.
    expect(s.className).toBe('kc-popup');
    expect((s.parentElement as HTMLElement).style.alignItems).toBe('center');
    expect([...s.querySelectorAll('span')].some(x => x.style.width === '36px' && x.style.height === '5px')).toBe(false);
    mine.unmount();

    // A team member's task, from My team: read-only, in the same pop-up.
    show('/teachers/t-tina/timetable?day=2&view=team&who=t-ben');
    await dayShown();
    fireEvent.click(within(entryWith('Mark workbooks')).getByRole('button'));
    expect((await screen.findByRole('dialog', { name: 'Mark workbooks' })).className).toBe('kc-popup');
  });

  it('shows By class with who teaches each lesson beside its title instead of a class chip', async () => {
    show('/teachers/t-tina/timetable?day=2&view=class&class=c-n1');
    await dayShown();
    expect(entries().map(visibleText)).toEqual(['ScienceTina, Ben9:30–10:30 AM']);
    expect(saidOnly(entries()[0])).not.toContain('Class ');
  });
});

describe('Staff Timetable on a phone — the Planner, a list to fill free time', () => {
  it('lists the day with one-line times — free time, lessons, tasks — and ends with the closing time and a hairline', async () => {
    show();
    await plannerShown();
    expect(entries().map(r => visibleText(r.firstElementChild!))).toEqual(['8:00 AM', '9:30 AM', '10:30 AM', '12:30 PM', '1:00 PM', '1:30 PM', '4:30 PM', '5:00 PM']);
    const time = within(entries()[1]).getByText('9:30 AM');
    expect([time.style.fontSize, time.style.fontWeight, time.style.color, time.style.width, time.style.whiteSpace]).toEqual(['15px', '600', 'rgb(87, 80, 107)', '72px', 'nowrap']);
    const end = entries()[entries().length - 1];
    expect(end.textContent).toContain('Ends 5 PM');
    expect(within(end).queryByRole('button')).toBeNull();
    const line = [...end.querySelectorAll('span')].find(s => s.style.height === '1px' && s.style.flex.startsWith('1'));
    expect(line, 'the hairline after the closing time').toBeTruthy();
    expect(within(entryWith('Lunch Break')).getByText('30 min')).toBeTruthy(); // a school task's length on the right
  });

  it('shows an hour or more free as a violet box — “2 hours free”, the range and “+ Add task” — and less as a slim “30 min + Add task” row, both with a solid edge', async () => {
    show();
    await plannerShown();
    const tall = entryWith('2 hours free');
    expect(visibleText(tall)).toContain('10:30 AM – 12:30 PM');
    const link = within(tall).getByRole('button', { name: 'Add task, 10:30 AM to 12:30 PM' });
    expect(link.textContent).toBe('Add task');
    expect([link.style.minHeight, link.style.background]).toEqual(['44px', 'none']); // a text link, 44 px to tap
    expect(freeBox(tall).style.background).toBe('rgb(245, 243, 255)'); // violet
    expect(visibleText(entryWith('1 hour 30 min free'))).toContain('8 AM – 9:30 AM');
    const slim = entryWith('30 minAdd task');
    expect(within(slim).getByRole('button', { name: 'Add task, 1 PM to 1:30 PM' })).toBeTruthy();
    for (const li of [tall, slim]) {
      expect(freeBox(li).style.border).toMatch(/^1px solid /);
      expect(freeBox(li).style.border).not.toContain('dashed');
    }
    expect(slotLinks().map(b => b.getAttribute('aria-label'))).toEqual([
      'Add task, 8 AM to 9:30 AM', 'Add task, 10:30 AM to 12:30 PM', 'Add task, 1 PM to 1:30 PM', 'Add task, 4:30 PM to 5 PM',
    ]);
  });

  it('opens a new task on the free time picked — its start, and its length capped at the free time and at an hour', async () => {
    show();
    await plannerShown();
    fireEvent.click(screen.getByRole('button', { name: 'Add task, 10:30 AM to 12:30 PM' }));
    let s = await screen.findByRole('dialog', { name: 'New task' });
    const times = () => [(within(s).getByLabelText('Starts') as HTMLInputElement).value, (within(s).getByLabelText('Ends') as HTMLInputElement).value];
    expect(times()).toEqual(['10:30', '11:30']); // 2 hours free, an hour planned
    expect(within(s).getByRole('radio', { name: 'Wed' }).getAttribute('aria-checked')).toBe('true');
    fireEvent.click(within(s).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'New task' })).toBeNull());

    fireEvent.click(screen.getByRole('button', { name: 'Add task, 4:30 PM to 5 PM' }));
    s = await screen.findByRole('dialog', { name: 'New task' });
    expect(times()).toEqual(['16:30', '17:00']); // 30 minutes free, all of it
  });

  it('has “+ Add task” beside the weekday, on one row, opening a blank new task on that day', async () => {
    show();
    const card = await plannerShown();
    const weekday = within(card).getByRole('heading', { level: 2, name: 'Wednesday' });
    const add = within(card).getByRole('button', { name: 'Add task' });
    expect([...weekday.parentElement!.children]).toEqual([weekday, add]);
    expect([add.style.minHeight, add.style.color]).toEqual(['44px', 'rgb(109, 40, 217)']);
    fireEvent.click(add);
    const sheet = await screen.findByRole('dialog', { name: 'New task' });
    expect(within(sheet).getByRole('radio', { name: 'Wed' }).getAttribute('aria-checked')).toBe('true');
  });

  it('still offers Add on a fully booked day (no free time) and on an empty day off — only in the Planner, never the Schedule', async () => {
    api.fetchStaffTimetable.mockResolvedValue(timetable([block({ startMinute: at(8), durationMinutes: at(9) })]));
    api.fetchPersonalTasks.mockImplementation(async () => ({ managersCanSee: true, tasks: [] }));
    const full = show();
    await dayShown();
    expect(anyAdd()).toEqual([]); // the Schedule
    pick('Planner');
    await waitFor(() => expect(within(dayCard()).getByRole('button', { name: 'Add task' })).toBeTruthy());
    expect(slotLinks()).toEqual([]);
    full.unmount();

    api.fetchStaffTimetable.mockResolvedValue(timetable([], { ...EIGHT_TO_FIVE, days: [0, 1, 3, 4] }));
    show(); // the Planner is remembered
    expect(await screen.findByText('You don’t work on Wednesdays.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Add task' }));
    expect(await screen.findByRole('dialog', { name: 'New task' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    pick('Schedule');
    await waitFor(() => expect(anyAdd()).toEqual([]));
    expect(screen.getByText('You don’t work on Wednesdays.')).toBeTruthy();
  });

  it('draws today’s now line part-way down a tall row, and on the top edge of a slim one, so it never strikes through its words', async () => {
    vi.setSystemTime(new Date('2026-12-02T09:45:00')); // a quarter through Science
    const tall = show();
    await plannerShown();
    const science = entryWith('Science');
    expect(science.getAttribute('aria-current')).toBe('time');
    expect(within(science).getByText('Now')).toBeTruthy();
    const inScience = science.querySelector('[data-now-line]') as HTMLElement;
    expect(inScience).not.toBeNull();
    expect(inScience.style.top).not.toBe('0px');
    expect(inScience.style.top).toContain('0.25');
    tall.unmount();

    for (const [clockTime, row] of [['2026-12-02T13:10:00', '30 minAdd task'], ['2026-12-02T12:40:00', 'Lunch Break']] as const) {
      vi.setSystemTime(new Date(clockTime));
      const slim = show();
      await screen.findByText('2 hours free');
      const li = entryWith(row);
      expect(li.getAttribute('aria-current'), row).toBe('time');
      expect((li.querySelector('[data-now-line]') as HTMLElement).style.top, row).toBe('0px');
      expect(document.querySelectorAll('[data-now-line]')).toHaveLength(1);
      slim.unmount();
    }
  });
});

describe('Staff Timetable — the page', () => {
  it('keeps “Couldn’t load the timetable.” on Retry, its button saying “Trying again…” and off — no spinner — then shows the day', async () => {
    let release: (t: MyTimetable) => void = () => {};
    api.fetchStaffTimetable.mockReset();
    api.fetchStaffTimetable.mockRejectedValueOnce(new Error('offline'));
    api.fetchStaffTimetable.mockImplementationOnce(() => new Promise<MyTimetable>(res => { release = res; }));
    show();
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('Couldn’t load the timetable.');
    fireEvent.click(within(alert).getByRole('button', { name: 'Retry' }));
    const busy = await screen.findByRole('button', { name: 'Trying again…' });
    expect(busy.getAttribute('aria-disabled')).toBe('true');
    await act(() => new Promise(res => setTimeout(res, 300))); // past the spinner's 250 ms delay
    expect(screen.getByRole('alert').textContent).toContain('Couldn’t load the timetable.');
    expect(screen.queryByRole('status')).toBeNull();

    await act(async () => release(timetable([SCIENCE, LUNCH])));
    expect(await screen.findByText('Science')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('says “Now, 10:05 AM” to a screen reader on a computer’s grid, where the pill “10:05” is hidden from it and hides the 10 AM label', async () => {
    vi.setSystemTime(new Date('2026-12-02T10:05:00'));
    api.mobile = false;
    show();
    await screen.findByText('Science');
    expect(screen.getByText('Now, 10:05 AM')).toBeTruthy();
    const pill = document.querySelector('[data-now-pill]') as HTMLElement;
    expect([pill.textContent, pill.getAttribute('aria-hidden')]).toEqual(['10:05', 'true']);
    expect(hourLabel(document.body, '10 AM').style.visibility).toBe('hidden');
    expect(hourLabel(document.body, '11 AM').style.visibility).toBe('');
  });

  it('puts the class in a pill after a lesson’s name on a computer’s grid, not “· N1” on its time line — and By class shows who teaches it as text, with no pill', async () => {
    api.mobile = false;
    const mine = show();
    await screen.findByText('Science');
    /** The grid's block holding the lesson (the innermost list item with its name). */
    const lesson = () => screen.getAllByRole('listitem').filter(li => li.textContent?.includes('Science')).pop()!;
    /** A class pill: a span starting with the screen-reader-only “Class ” before the class's name. */
    const pills = () => [...lesson().querySelectorAll('span')].filter(x => x.firstElementChild && srOnly(x.firstElementChild) && x.firstElementChild.textContent === 'Class ');
    expect(pills().map(x => [x.textContent, visibleText(x)])).toEqual([['Class N1', 'N1']]);
    expect(visibleText(lesson())).not.toContain('· N1');
    expect(visibleText(lesson())).toContain('9:30 AM–10:30 AM');
    mine.unmount();

    show('/teachers/t-tina/timetable?day=2&view=class&class=c-n1');
    await screen.findByText('Science');
    expect(pills()).toEqual([]);
    expect(saidOnly(lesson())).not.toContain('Class ');
    expect(visibleText(lesson())).toContain('Tina, Ben');
  });

  it('washes the whole page in violet on a phone — and on a computer keeps the grey page and the grid, with no day card or switch', async () => {
    const phone = show();
    await dayShown();
    const page = document.querySelector('[data-own-wash]') as HTMLElement;
    expect(page).not.toBeNull();
    expect(page.style.background).toBe('rgb(245, 243, 255)');
    expect(page.contains(screen.getByRole('heading', { level: 1, name: 'Timetable' }))).toBe(true);
    phone.unmount();

    api.mobile = false;
    show();
    await screen.findByText('Science');
    expect(document.querySelector('[data-own-wash]')).toBeNull();
    const root = screen.getByRole('heading', { level: 1, name: 'Timetable' }).closest('div[style*="min-height: 100vh"]') as HTMLElement;
    expect(root.style.background).not.toBe('rgb(245, 243, 255)');
    expect(root.style.background).not.toBe(''); // the grey page
    expect(modeSwitch()).toBeNull();
    expect(screen.queryByRole('region', { name: 'Wednesday' })).toBeNull();
    expect(slotLinks()).toEqual([]);
    // A computer's own Add task sits beside the title, as before.
    expect(screen.getByRole('button', { name: 'Add task' }).style.borderRadius).toBe('999px');
  });
});
