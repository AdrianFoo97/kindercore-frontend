import { describe, it, expect, beforeEach, vi } from 'vitest';
import { teacherNavMatch } from '../../components/common/TeacherMobileNav';
import { teacherTopBar } from '../../components/common/TeacherTopBar';
import { hasInAppHistory } from '../../hooks/useGoBack';

// The teacher app on a phone: the bottom bar (Home · Timetable · Notices · Ranking · Guides) highlights the tab a screen
// belongs to, and the top-left back arrow returns to where you came from. Notices took Career's tab (staff-noticeboard.md
// BR-NB-25); Career opens from Home's identity card, so its pages light Home and have a back arrow. Ranking is the
// signed-in person's own Leaderboard (points-rewards.md BR-PTS-28, 29; AC-PTS-43) — signed in here as t-1; "t" is a colleague.

const TEACHER_ID = 't-1';
const GO_BACK = '__history_back__';

beforeEach(() => {
  const store: Record<string, string> = { user: JSON.stringify({ teacherId: TEACHER_ID }) };
  vi.stubGlobal('localStorage', { getItem: (k: string) => store[k] ?? null });
});

describe('Teacher app — which bottom tab is highlighted', () => {
  it('shows My guide ideas, one idea and the new-guide form under Home, where they are opened from', () => {
    for (const path of ['/operations/sops/my-suggestions', '/operations/sops/my-suggestions/r-9', '/operations/sops/propose']) {
      expect(teacherNavMatch(path, '?app=teacher')?.activeSeg).toBe('home');
    }
    // Making the changes a supervisor asked for — opened from My guide ideas too.
    expect(teacherNavMatch('/operations/sops/g-1/propose', '?resubmit=r-1&app=teacher')?.activeSeg).toBe('home');
  });

  it('keeps the guide library, a guide and Suggest an Edit under Guides', () => {
    for (const path of ['/operations/sops', '/operations/sops/g-1', '/operations/sops/g-1/propose']) {
      expect(teacherNavMatch(path, '?app=teacher')?.activeSeg).toBe('sop');
    }
  });

  it('highlights the Timetable tab on the timetable, whichever view or day is open', () => {
    expect(teacherNavMatch('/teachers/t/timetable')).toEqual({ teacherId: 't', activeSeg: 'timetable' });
    expect(teacherNavMatch('/teachers/t/timetable', '?view=class&day=3')).toEqual({ teacherId: 't', activeSeg: 'timetable' });
    expect(teacherNavMatch('/teachers/t/timetable/')?.activeSeg).toBe('timetable');
  });

  it('keeps My pay and every page opened from it under Home, as My pay is a Home tile, not a tab', () => {
    for (const tail of ['my-compensation', 'my-compensation/', 'my-compensation/appraisal', 'my-compensation/pools', 'my-compensation/annual-bonus',
      'my-compensation/benefits', 'my-compensation/earn-more']) {
      expect(teacherNavMatch(`/teachers/t/${tail}`)).toEqual({ teacherId: 't', activeSeg: 'home' });
    }
  });

  it('keeps My Career and its missions under Home, as Career now opens from Home’s identity card (AC-NB-24)', () => {
    for (const tail of ['my-career', 'my-career/', 'my-career/journey', 'my-career/skill-badges', 'career/missions']) {
      expect(teacherNavMatch(`/teachers/t/${tail}`), tail).toEqual({ teacherId: 't', activeSeg: 'home' });
    }
  });

  it('keeps Rewards and every page opened from it under Home, as Rewards opens from a Home tile, not a tab (AC-PTS-16)', () => {
    // The tab bar shows on all of them — a reward and a redeemed reward included (they used to hide it).
    // Request points too, whether opened from How to earn or from its Home tile (AC-PTS-261: Home stays lit).
    for (const tail of ['rewards', 'rewards/', 'rewards/catalog', 'rewards/catalog/r-1', 'rewards/earn', 'rewards/my/m-1', 'rewards/my/m-1/', 'rewards/requests', 'rewards/requests/new']) {
      expect(teacherNavMatch(`/teachers/t/${tail}`), tail).toEqual({ teacherId: 't', activeSeg: 'home' });
    }
  });

  it('lights the Ranking tab on your own Leaderboard, with or without a trailing slash (AC-PTS-43)', () => {
    expect(teacherNavMatch(`/teachers/${TEACHER_ID}/leaderboard`)).toEqual({ teacherId: TEACHER_ID, activeSeg: 'leaderboard' });
    expect(teacherNavMatch(`/teachers/${TEACHER_ID}/leaderboard/`)).toEqual({ teacherId: TEACHER_ID, activeSeg: 'leaderboard' });
    // Only "preview=1" is the Settings preview.
    expect(teacherNavMatch(`/teachers/${TEACHER_ID}/leaderboard`, '?preview=0')?.activeSeg).toBe('leaderboard');
  });

  it('lights no tab on a colleague’s Leaderboard, or on the Settings preview of your own — those are pages you were taken to', () => {
    expect(teacherNavMatch('/teachers/t/leaderboard')).toEqual({ teacherId: 't', activeSeg: '' });
    expect(teacherNavMatch('/teachers/t/leaderboard/')).toEqual({ teacherId: 't', activeSeg: '' });
    expect(teacherNavMatch(`/teachers/${TEACHER_ID}/leaderboard`, '?preview=1')).toEqual({ teacherId: TEACHER_ID, activeSeg: '' });
  });

  it('highlights the Notices tab on the board and every page opened from it', () => {
    for (const tail of ['notices', 'notices/', 'notices/past', 'notices/drafts', 'notices/new', 'notices/n-1', 'notices/n-1/edit', 'notices/n-1/read-list', 'notices/n-1/history']) {
      expect(teacherNavMatch(`/teachers/t/${tail}`), tail).toEqual({ teacherId: 't', activeSeg: 'notices' });
    }
  });
});

describe('Teacher app — a school event’s page', () => {
  it('lights Notices on a school event opened from the board, and keeps Home lit on one opened from Home’s Coming up', () => {
    expect(teacherNavMatch('/teachers/t/notices/events/e-1')).toEqual({ teacherId: 't', activeSeg: 'notices' });
    expect(teacherNavMatch('/teachers/t/notices/events/e-1', '?from=home')).toEqual({ teacherId: 't', activeSeg: 'home' });
    // Only an event page asks: the board itself is always Notices.
    expect(teacherNavMatch('/teachers/t/notices', '?category=cat-events')).toEqual({ teacherId: 't', activeSeg: 'notices' });
  });

  it('titles a school event “Event”, with a back arrow to wherever it was opened from', () => {
    expect(teacherTopBar('/teachers/t/notices/events/e-1')).toEqual({ title: 'Event', showBack: true, backTo: GO_BACK });
    expect(teacherTopBar('/teachers/t/notices/events/e-1', '?from=home')).toEqual({ title: 'Event', showBack: true, backTo: GO_BACK });
  });
});

describe('Teacher app — the back arrow', () => {
  it('returns to wherever you came from when leaving a suggestion form, not a fixed screen', () => {
    expect(teacherTopBar('/operations/sops/propose', '?app=teacher&step=1')?.backTo).toBe(GO_BACK);
    expect(teacherTopBar('/operations/sops/g-1/propose', '?app=teacher&step=1')?.backTo).toBe(GO_BACK);
    expect(teacherTopBar('/operations/sops/my-suggestions', '?app=teacher')?.backTo).toBe(GO_BACK);
  });

  it('goes from step 2 of a suggestion form back to step 1, not out of the form', () => {
    expect(teacherTopBar('/operations/sops/propose', '?app=teacher&step=2')?.backTo).toContain('/operations/sops/propose');
    expect(teacherTopBar('/operations/sops/g-1/propose', '?app=teacher&step=2')?.backTo).toContain('step=1');
  });

  it('shows no back arrow on the Timetable and Notices tabs, like Home', () => {
    expect(teacherTopBar('/teachers/t/timetable')).toMatchObject({ title: 'Timetable', showBack: false });
    expect(teacherTopBar('/teachers/t/timetable', '?view=class&day=3')?.showBack).toBe(false);
    expect(teacherTopBar('/teachers/t/notices')).toMatchObject({ title: 'Notices', showBack: false });
    expect(teacherTopBar('/teachers/t/home')?.showBack).toBe(false);
  });

  it('gives My Career a back arrow that returns to wherever it was opened from, as it is no longer a tab', () => {
    expect(teacherTopBar('/teachers/t/my-career')).toEqual({ title: 'My career', showBack: true, backTo: GO_BACK });
    expect(teacherTopBar('/teachers/t/my-career/journey')).toEqual({ title: 'Career journey', showBack: true, backTo: GO_BACK });
    expect(teacherTopBar('/teachers/t/career/missions')).toEqual({ title: 'Mission board', showBack: true, backTo: GO_BACK });
  });

  it('gives each page under Notices its own title and a back arrow to wherever it was opened from (a notice also opens from the bell)', () => {
    const cases: [string, string][] = [
      ['notices/past', 'Past notices'], ['notices/drafts', 'Drafts'], ['notices/new', 'New notice'], ['notices/n-1', 'Notice'],
      ['notices/n-1/edit', 'Edit notice'], ['notices/n-1/read-list', 'Read list'], ['notices/n-1/history', 'History'],
    ];
    for (const [tail, title] of cases) expect(teacherTopBar(`/teachers/t/${tail}`), tail).toEqual({ title, showBack: true, backTo: GO_BACK });
  });

  it('titles External training’s pages — the list “External training”, a course “Course”, Send proof “Send proof” — each with a back arrow to wherever it was opened from', () => {
    expect(teacherTopBar('/teachers/t/my-training/external')).toEqual({ title: 'External training', showBack: true, backTo: GO_BACK });
    expect(teacherTopBar('/teachers/t/my-training/external/c-first-aid')).toEqual({ title: 'Course', showBack: true, backTo: GO_BACK });
    expect(teacherTopBar('/teachers/t/my-training/external/c-first-aid', '?semester=2026-S2')).toEqual({ title: 'Course', showBack: true, backTo: GO_BACK });
    expect(teacherTopBar('/teachers/t/my-training/external/c-first-aid/proof')).toEqual({ title: 'Send proof', showBack: true, backTo: GO_BACK });
  });

  it('gives My pay a back arrow that returns to wherever it was opened from, as it is no longer a tab', () => {
    expect(teacherTopBar('/teachers/t/my-compensation')).toEqual({ title: 'My pay', showBack: true, backTo: GO_BACK });
    expect(teacherTopBar('/teachers/t/my-compensation/')).toEqual({ title: 'My pay', showBack: true, backTo: GO_BACK });
    expect(teacherTopBar('/teachers/t/my-compensation/appraisal')).toEqual({ title: 'My appraisal', showBack: true, backTo: GO_BACK });
  });

  it('gives Rewards and each page opened from it their own title and a back arrow to wherever they were opened from (Home, or the bell) (AC-PTS-16)', () => {
    const cases: [string, string][] = [
      // The three lists opened from the balance card are screens of their own (BR-PTS-132); the old Redeem rewards
      // address is the Rewards catalogue now, never “Redeem Rewards” or “All Rewards” (BR-PTS-151).
      ['rewards', 'Rewards'], ['rewards/', 'Rewards'], ['rewards/catalog', 'Rewards catalogue'], ['rewards/past', 'Past rewards'],
      ['rewards/history', 'Happiness point history'], ['rewards/catalog/r-1', 'Reward'],
      ['rewards/earn', 'How to earn happiness points'], ['rewards/my/m-1', 'My reward'],
      // Nominating for points, opened from How to earn (ADR 0045, 0055).
      ['rewards/requests', 'My nominations'], ['rewards/requests/new', 'Nominate'],
    ];
    for (const [tail, title] of cases) {
      expect(teacherTopBar(`/teachers/t/${tail}`), tail).toEqual({ title, showBack: true, backTo: GO_BACK });
      expect(teacherTopBar(`/teachers/${TEACHER_ID}/${tail}`), `own ${tail}`).toEqual({ title, showBack: true, backTo: GO_BACK });
    }
  });

  it('shows no back arrow on your own Leaderboard — it’s the Ranking tab — and titles it “Leaderboard” (AC-PTS-43)', () => {
    const own = { title: 'Leaderboard', showBack: false, backTo: `/teachers/${TEACHER_ID}/leaderboard` };
    expect(teacherTopBar(`/teachers/${TEACHER_ID}/leaderboard`)).toEqual(own);
    expect(teacherTopBar(`/teachers/${TEACHER_ID}/leaderboard/`)).toEqual(own);
  });

  it('gives a colleague’s Leaderboard, and the Settings preview of your own, a back arrow to wherever it was opened from', () => {
    const page = { title: 'Leaderboard', showBack: true, backTo: GO_BACK };
    expect(teacherTopBar('/teachers/t/leaderboard')).toEqual(page);
    expect(teacherTopBar(`/teachers/${TEACHER_ID}/leaderboard`, '?preview=1')).toEqual(page);
  });

  it('only uses the fallback screen when the page was opened directly, with nothing to go back to', () => {
    expect(hasInAppHistory('default')).toBe(false);
    expect(hasInAppHistory('k3j9x')).toBe(true);
  });
});
