import { describe, it, expect } from 'vitest';
import { groupSummary, notificationSections, sharedLink, subjectOf } from '../../components/common/notificationGroups';
import type { AppNotification } from '../../api/notifications';

// The bell, grouped like Facebook: "New" (unread) and "Earlier", one row per kind.

let seq = 0;
const n = (kind: string, title: string, link: string, read = false): AppNotification => ({
  id: `n${++seq}`, kind, title, body: null, link, createdAt: new Date(Date.UTC(2026, 10, 25, 10, 60 - seq)).toISOString(), readAt: read ? '2026-11-25T11:00:00Z' : null,
});

describe('Notification bell — grouped like Facebook', () => {
  it('puts unread under “New” and read under “Earlier”, one row per kind, newest kind first', () => {
    const items = [
      n('NEW_LEAD', 'New lead: Cayden Ong', '/leads?edit=1'),
      n('NEW_APPLICATION', 'New job application: Shakthek', '/hr/candidates?candidate=1'),
      n('NEW_LEAD', 'New lead: 詹瑞恩', '/leads?edit=2'),
      n('NEW_APPLICATION', 'New job application: Tamilarasi', '/hr/candidates?candidate=2'),
      n('NEW_LEAD', 'New lead: Old one', '/leads?edit=3', true),
    ];
    const sections = notificationSections(items);
    expect(sections.map(s => s.title)).toEqual(['New', 'Earlier']);
    expect(sections[0].groups.map(g => [g.kind, g.items.length])).toEqual([['NEW_LEAD', 2], ['NEW_APPLICATION', 2]]);
    expect(sections[1].groups.map(g => [g.kind, g.items.length])).toEqual([['NEW_LEAD', 1]]);
    expect(notificationSections([])).toEqual([]);
  });

  it('opens a group on the page its items share — or expands it when they open different pages', () => {
    expect(sharedLink(['/hr/candidates?candidate=1', '/hr/candidates?candidate=2'])).toBe('/hr/candidates');
    expect(sharedLink(['/hr/new-staff', '/hr/new-staff'])).toBe('/hr/new-staff');
    expect(sharedLink(['/students/1', '/students/2'])).toBeNull();
    const [section] = notificationSections([n('NEW_STUDENT', 'New student: Ali', '/students/1'), n('NEW_STUDENT', 'New student: Bo', '/students/2')]);
    expect(section.groups[0].link).toBeNull();
  });

  it('expands a group of “you can now see ⟨B⟩’s lessons” — each opens the Timetable with its own colleague, never the bare Timetable (Mine)', () => {
    const [section] = notificationSections([
      n('SHADOW_ADDED', 'You can now see Alicia’s lessons on your Timetable.', '/teachers/t1/timetable?view=shadow&who=t-ali'),
      n('SHADOW_ADDED', 'You can now see Ben’s lessons on your Timetable.', '/teachers/t1/timetable?view=shadow&who=t-ben'),
    ]);
    expect(section.groups[0].link).toBeNull();
    expect(section.groups[0].items.map(i => i.link)).toEqual(['/teachers/t1/timetable?view=shadow&who=t-ali', '/teachers/t1/timetable?view=shadow&who=t-ben']);
  });

  it('sums a group up in words — “5 new job applications · A, B and 3 others”', () => {
    const names = ['Shakthek', 'Tamilarasi', 'Karishini', 'Mei Ling', 'Siti'];
    const [section] = notificationSections(names.map(x => n('NEW_APPLICATION', `New job application: ${x}`, '/hr/candidates')));
    expect(groupSummary(section.groups[0])).toEqual({ title: '5 new job applications', detail: 'Shakthek, Tamilarasi and 3 others' });

    const [two] = notificationSections([n('NEW_LEAD', 'New lead: A', '/leads'), n('NEW_LEAD', 'New lead: B', '/leads')]);
    expect(groupSummary(two.groups[0])).toEqual({ title: '2 new leads', detail: 'A and B' });

    // No names in the titles ("You received 5 points") → the newest title instead.
    // "Points updates", not "grants": the group also holds deductions and corrections (BR-PTS-36).
    const [points] = notificationSections([n('MY_POINTS', 'You received 5 points', '/r'), n('MY_POINTS', 'You received 2 points', '/r')]);
    expect(groupSummary(points.groups[0])).toEqual({ title: '2 happiness points updates', detail: 'You received 5 points' });
    const [mixed] = notificationSections([
      n('MY_POINTS', 'A grant was corrected from 30 points to 20 points', '/r'), n('MY_POINTS', 'You received 30 points', '/r'),
    ]);
    expect(groupSummary(mixed.groups[0])).toEqual({ title: '2 happiness points updates', detail: 'A grant was corrected from 30 points to 20 points' });
    expect(subjectOf('New lead: Cayden: Jr')).toBe('Cayden: Jr');
  });

  it('calls a group of reward notifications “updates on your rewards”, as it holds delivered and cancelled ones (BR-PTS-25)', () => {
    const [two] = notificationSections([
      n('MY_REWARD_DELIVERED', 'Reward cancelled: Coffee voucher — 100 points back', '/teachers/t1/rewards/my/rd-2'),
      n('MY_REWARD_DELIVERED', 'Reward delivered: Lunch voucher', '/teachers/t1/rewards/my/rd-1'),
    ]);
    expect(groupSummary(two.groups[0]).title).toBe('2 updates on your rewards');
    const [one] = notificationSections([n('MY_REWARD_DELIVERED', 'Reward delivered: Lunch voucher', '/teachers/t1/rewards/my/rd-1')]);
    expect(groupSummary(one.groups[0]).title).toBe('1 update on your rewards');
  });

  it('names what a notification is about up to the first “ — ”, so the points or price after it never land in the summary', () => {
    expect(subjectOf('Reward cancelled: Coffee voucher — 100 points back')).toBe('Coffee voucher');
    expect(subjectOf('Item bought: Paper × 2 — RM 10')).toBe('Paper × 2');
    expect(subjectOf('Reward delivered: Lunch treat')).toBe('Lunch treat');
    expect(subjectOf('New lead: Ali-Baba — Jr — the second')).toBe('Ali-Baba');
    expect(subjectOf('New lead: Ali-Baba')).toBe('Ali-Baba'); // a plain hyphen isn't “ — ”
    expect(subjectOf('Reward cancelled:  — 5 points back')).toBeNull();
    expect(subjectOf('New lead: ')).toBeNull();
    expect(subjectOf('You received 5 points')).toBeNull();
    const [rewards] = notificationSections([
      n('MY_REWARD_DELIVERED', 'Reward cancelled: Coffee voucher — 100 points back', '/teachers/t1/rewards/my/rd-2'),
      n('MY_REWARD_DELIVERED', 'Reward delivered: Lunch treat', '/teachers/t1/rewards/my/rd-1'),
    ]);
    expect(groupSummary(rewards.groups[0])).toEqual({ title: '2 updates on your rewards', detail: 'Coffee voucher and Lunch treat' });
  });
});

describe('Notification bell — rewards redeemed, for HR to deliver (FB-102 F2; BR-PTS-24)', () => {
  it('calls a group “2 rewards redeemed” (1 reward redeemed alone), names the rewards — not who redeemed them — and opens Rewards to deliver', () => {
    const [two] = notificationSections([
      n('REWARD_REDEEMED', 'Reward redeemed: Coffee treat — Mia Member', '/hr/rewards?r=rd-2'),
      n('REWARD_REDEEMED', 'Reward redeemed: Lunch voucher — Lee Tan', '/hr/rewards?r=rd-1'),
    ]);
    expect(groupSummary(two.groups[0])).toEqual({ title: '2 rewards redeemed', detail: 'Coffee treat and Lunch voucher' });
    expect(two.groups[0].link).toBe('/hr/rewards');
    const [one] = notificationSections([n('REWARD_REDEEMED', 'Reward redeemed: Coffee treat — Mia Member', '/hr/rewards?r=rd-2')]);
    expect(groupSummary(one.groups[0]).title).toBe('1 reward redeemed');
  });
});

describe('Notification bell — a colleague’s points requests (ADR 0045)', () => {
  it('calls a group “2 points requests to decide”, names the colleagues they are for, and opens To approve', () => {
    const [two] = notificationSections([
      n('POINTS_REQUESTED', 'Points request: Nurul Aisyah', '/hr/points/requests?r=rq-2'),
      n('POINTS_REQUESTED', 'Points request: Lee Chong', '/hr/points/requests?r=rq-1'),
    ]);
    expect(groupSummary(two.groups[0])).toEqual({ title: '2 happiness points requests to decide', detail: 'Nurul Aisyah and Lee Chong' });
    expect(two.groups[0].link).toBe('/hr/points/requests');
    const [one] = notificationSections([n('POINTS_REQUESTED', 'Points request: Nurul Aisyah', '/hr/points/requests?r=rq-2')]);
    expect(groupSummary(one.groups[0]).title).toBe('1 happiness points request to decide');
  });

  it('calls the asker’s group “updates on your points requests” — not “your requests”, which purchase requests use', () => {
    const [two] = notificationSections([
      n('MY_POINTS_REQUEST', 'Request approved: Nurul Aisyah', '/teachers/t1/rewards/requests'),
      n('MY_POINTS_REQUEST', 'Request declined: Lee Chong', '/teachers/t1/rewards/requests'),
    ]);
    expect(groupSummary(two.groups[0])).toEqual({ title: '2 updates on your happiness points requests', detail: 'Nurul Aisyah and Lee Chong' });
    expect(two.groups[0].link).toBe('/teachers/t1/rewards/requests');
  });
});
