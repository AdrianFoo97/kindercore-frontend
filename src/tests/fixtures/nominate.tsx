import { render } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation, useNavigationType } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { RequestOptions, RequestableRule } from '../../api/points.js';
import RequestPointsPage from '../../pages/rewards/RequestPointsPage.js';
import NominationDetailsPage from '../../pages/rewards/NominationDetailsPage.js';

// Made-up Nominate data and the two steps on their real routes, shared by requestPointsPage.test.tsx (step 1) and
// nominationDetailsPage.test.tsx (step 2). Each test file fakes the API itself (vi.mock is per file).

export const LOVE: RequestableRule = {
  id: 'rule-love', icon: 'heart', label: 'Love children', amount: 20, coreValues: [{ id: 'cv-1', name: 'Kindness', icon: 'hand-heart' }],
  forColleague: true, forSelf: false, requestLimit: 1, selfRequestLimit: null,
};
export const HELP: RequestableRule = {
  id: 'rule-help', icon: 'star', label: 'Helped a colleague', amount: 10, coreValues: [], forColleague: true, forSelf: false, requestLimit: 1, selfRequestLimit: null,
};
/** For themselves only. */
export const REFLECT: RequestableRule = {
  id: 'rule-reflect', icon: 'study', label: 'Writing reflection', amount: 15, coreValues: [{ id: 'cv-g', name: 'Growth', icon: 'seedling' }],
  forColleague: false, forSelf: true, requestLimit: 1, selfRequestLimit: 4,
};
/** For both, each with its own limit (AC-PTS-277). */
export const WORKSHOP: RequestableRule = {
  id: 'rule-workshop', icon: 'star', label: 'Led a parent workshop', amount: 50, coreValues: [{ id: 'cv-1', name: 'Kindness', icon: 'hand-heart' }],
  forColleague: true, forSelf: true, requestLimit: 3, selfRequestLimit: 2,
};

export const OPTIONS = (): RequestOptions => ({
  rules: [HELP, LOVE],
  colleagues: [
    { teacherId: 't-ai', name: 'Nurul Aisyah', branch: 'Bangsar', blocked: null },
    { teacherId: 't-ai2', name: 'Nurul Aisyah', branch: 'Cheras', blocked: null },
    { teacherId: 't-ravi', name: 'Ravi', blocked: null },
    { teacherId: 't-siti', name: 'Siti', blocked: 'canGrant' },
    { teacherId: 't-nora', name: 'Nora', blocked: 'noDecider' },
  ],
  self: { blocked: null },
  askedThisMonth: [{ teacherId: 't-ravi', ruleId: 'rule-love', count: 1 }],
  month: '2026-12',
});

export const NOTE = 'Stayed with a crying child at pick-up.';
export const STEP_ONE = '/teachers/t-mei/rewards/requests/new';
export const STEP_TWO = '/teachers/t-mei/rewards/requests/new/details';

/** Signs in as Mei (t-mei), or someone else. */
export const signInAs = (teacherId = 't-mei', name = 'Mei') =>
  localStorage.setItem('user', JSON.stringify({ id: `u-${teacherId}`, email: `${teacherId}@kindertech.test`, name, role: 'USER', teacherId }));

/** Where any other page would be: its path, how it was reached, and the state it was given. */
function Here() {
  const { pathname, state } = useLocation();
  return <p data-testid="here">{`${pathname} ${useNavigationType()} ${JSON.stringify(state)}`}</p>;
}

/** Both steps on their routes, opened from How to earn; `entries` are what's in history after it. `client` reloads what's shown. */
export function openNominate(entries: (string | { pathname: string; state: unknown })[] = [STEP_ONE]) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const view = render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/teachers/t-mei/rewards/earn', ...entries]} initialIndex={entries.length}>
        <Routes>
          <Route path="/teachers/:id/rewards/requests/new" element={<RequestPointsPage />} />
          <Route path="/teachers/:id/rewards/requests/new/details" element={<NominationDetailsPage />} />
          <Route path="*" element={<Here />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return { ...view, client };
}
