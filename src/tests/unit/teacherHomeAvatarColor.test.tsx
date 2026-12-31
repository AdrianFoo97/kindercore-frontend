import { describe, it, expect, vi, beforeEach } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

// Staff Home's own avatar colour matches the Leaderboard's (utils/avatarColor.ts → staffAvatarColor): the colour picked
// for the teacher, or their stable hashed colour when theirs is the unpicked grey default; the neutral grey until the
// staff list has loaded, so it never flashes one colour and then another. The real Home page runs; the server's answers
// are faked, and the identity card is replaced by one that shows the colour it is given.

vi.mock('../../pages/teacherHome/IdentityHero.js', () => ({
  default: ({ avatarColor, ownPhoto }: { avatarColor: string; ownPhoto: boolean }) => <span data-testid="avatar-colour" data-own-photo={String(ownPhoto)}>{avatarColor}</span>,
}));
vi.mock('../../pages/teacherHome/useHighPerformer.js', () => ({ useIsHighPerformer: () => () => false }));
vi.mock('../../hooks/useMissionTargets.js', () => ({ useMissionTargets: () => ({ isTargeted: () => false, toggle: () => {}, canPinMore: true }) }));
vi.mock('../../hooks/useIsMobile.js', () => ({ useIsMobile: () => ({ isMobile: true, isTablet: true, width: 390 }) }));
vi.mock('../../hooks/usePermissions.js', () => ({ usePermissions: () => ({ isAdmin: false, hasAnyModule: true, hasModule: () => false, hasView: () => false, loading: false }) }));
/** Who Home asks the pool figures for — undefined = no request (the Home pool cards are held back, FB-133). */
const poolAsks = vi.hoisted(() => ({ team: [] as unknown[], annual: [] as unknown[] }));
const MONTHS = [{ monthIdx: 9, hit: true, isForecast: false, published: true }];
vi.mock('../../hooks/useTeamPoolSummary.js', () => ({ useTeamPoolSummary: (id: unknown) => { poolAsks.team.push(id); return { year: 2026, monthlyPools: MONTHS, hitsCount: 1, elapsedCount: 1, poolAmount: 2500 }; } }));
vi.mock('../../hooks/useAnnualBonusSummary.js', () => ({ useAnnualBonusSummary: (id: unknown) => { poolAsks.annual.push(id); return { year: 2026, isLoading: false, monthlyPools: MONTHS, hitsCount: 1, elapsedCount: 1, poolAmount: 2500 }; } }));
/** The staff list Home reads the teacher from: a test sets it, or leaves it loading. */
const staff = vi.hoisted(() => ({ list: [] as unknown[] | null }));
vi.mock('../../api/planner.js', async orig => ({
  ...(await orig<typeof import('../../api/planner.js')>()),
  fetchTeachers: () => (staff.list ? Promise.resolve(staff.list) : new Promise(() => {})),
}));
/** Their career: none by default; a test can give one that names them, so the card shows before the staff list arrives. */
const careerAnswer = vi.hoisted(() => ({ value: null as unknown }));
vi.mock('../../api/career-missions.js', async orig => ({ ...(await orig<typeof import('../../api/career-missions.js')>()), fetchTeacherCareer: async () => careerAnswer.value }));
vi.mock('../../api/teacher-appraisals.js', async orig => ({ ...(await orig<typeof import('../../api/teacher-appraisals.js')>()), fetchTeacherAppraisals: async () => ({ items: [] }) }));
vi.mock('../../api/sop-observations.js', async orig => ({ ...(await orig<typeof import('../../api/sop-observations.js')>()), fetchMyTraining: async () => ({ asTrainer: [], asTrainee: [] }) }));
vi.mock('../../api/staffOnboarding.js', async orig => ({ ...(await orig<typeof import('../../api/staffOnboarding.js')>()), fetchMyOnboarding: async () => ({ tasks: [] }) }));
vi.mock('../../api/appraisal-runs.js', async orig => ({ ...(await orig<typeof import('../../api/appraisal-runs.js')>()), fetchMyAppraisalTasks: async () => [] }));
vi.mock('../../api/schoolNews.js', async orig => ({ ...(await orig<typeof import('../../api/schoolNews.js')>()), fetchSchoolNews: async () => [] }));
vi.mock('../../api/staffTimetable.js', async orig => ({
  ...(await orig<typeof import('../../api/staffTimetable.js')>()),
  fetchStaffTimetable: async () => ({ teacherName: 'Tina', workHours: { startMinute: null, endMinute: null, days: [] }, branches: [], blocks: [] }),
}));
// Home's other asks — the strengths row under the card and whether any earning rule can be requested (the Request points
// tile) — answer too, so nothing reaches a real server.
vi.mock('../../api/strengths.js', async orig => ({ ...(await orig<typeof import('../../api/strengths.js')>()), fetchStrengths: async () => ({ name: 'Tina', coreValuesSetUp: true, top: null, values: [] }) }));
vi.mock('../../api/points.js', async orig => ({ ...(await orig<typeof import('../../api/points.js')>()), fetchEarningRules: async () => [] }));
// Nothing else reaches a server: a real one (the dev backend, if it is up) would answer 401, and the app's sign-out on 401
// would drop the signed-in user mid-test.
vi.stubGlobal('fetch', async () => new Response('{}', { status: 404, headers: { 'Content-Type': 'application/json' } }));
const { default: TeacherHomePage } = await import('../../pages/TeacherHomePage.js');

// The first test pays for the first full render of the redesigned Home page: 5 s timed out on a busy machine (2027-01-01).
vi.setConfig({ testTimeout: 30_000 });

const showHome = () => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter initialEntries={['/teachers/t-me/home']}>
      <Routes><Route path="/teachers/:id/home" element={<TeacherHomePage />} /></Routes>
    </MemoryRouter>
  </QueryClientProvider>,
);
const tina = (color: string) => [{ id: 't-other', name: 'Other', color: '#ef4444' }, { id: 't-me', name: 'Tina Tan', color }];

describe('Staff Home — the avatar colour', () => {
  it('draws the avatar in the colour picked for the teacher, as the Leaderboard does', async () => {
    staff.list = tina('#10b981');
    showHome();
    expect(await screen.findByText('#10b981')).toBeTruthy();
  });

  it('draws a teacher with the unpicked grey default in their own stable colour — the one Home always gave them', async () => {
    staff.list = tina('#94a3b8');
    showHome();
    expect(await screen.findByText('#6366f1')).toBeTruthy(); // t-me's hashed colour
  });

  it('keeps the neutral grey until the staff list has loaded, so the colour never changes in front of them', async () => {
    // Their career names them, so the card shows while the staff list (and its colour) is still on its way.
    staff.list = null;
    careerAnswer.value = { teacher: { name: 'Tina Tan' }, missions: [] };
    try {
      showHome();
      expect((await screen.findByTestId('avatar-colour')).textContent).toBe('#94a3b8');
    } finally { careerAnswer.value = null; }
  });
});

describe('Staff Home — whose photo the identity card loads', () => {
  beforeEach(() => { staff.list = tina('#10b981'); });
  const ownPhoto = async () => (await screen.findByTestId('avatar-colour')).getAttribute('data-own-photo');

  it('loads the signed-in person’s own photo on their own Home only — never on someone else’s, where it would be the viewer’s', async () => {
    localStorage.setItem('user', JSON.stringify({ id: 'u-me', email: 'x@kindertech.test', name: 'Tina', role: 'USER', teacherId: 't-me' }));
    try {
      showHome();
      expect(await ownPhoto()).toBe('true');
      cleanup();
      localStorage.setItem('user', JSON.stringify({ id: 'u-boss', email: 'b@kindertech.test', name: 'Boss', role: 'USER', teacherId: 't-boss' }));
      showHome();
      expect(await ownPhoto()).toBe('false');
    } finally { localStorage.removeItem('user'); }
  });

  it('loads the person’s own photo in an admin’s View Staff App window for them (the server answers as them)', async () => {
    localStorage.setItem('user', JSON.stringify({ id: 'u-ada', email: 'a@kindertech.test', name: 'Ada', role: 'ADMIN', teacherId: null }));
    window.name = 'kc-staff-app-t-me';
    try {
      showHome();
      expect(await ownPhoto()).toBe('true');
    } finally { window.name = ''; localStorage.removeItem('user'); }
  });
});

describe('Staff Home — the pool cards stay held back', () => {
  it('shows no Profit Sharing or Annual Bonus card on Home, and doesn’t ask for the pool figures, while they’re held back (FB-133)', async () => {
    staff.list = tina('#10b981');
    poolAsks.team = []; poolAsks.annual = [];
    showHome();
    await screen.findByText('#10b981');
    expect(screen.queryByText(/Profit Sharing Pool|Annual Bonus Pool|RM 2,500/)).toBeNull();
    expect(poolAsks.team.length).toBeGreaterThan(0);
    expect(new Set([...poolAsks.team, ...poolAsks.annual])).toEqual(new Set([undefined]));
  });
});
