import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, within, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { GrowCardKey, GrowMyPay } from '../../api/growMyPay.js';

// Settings → Compensation & Benefits → Grow my pay on screen (grow-my-pay.md BR-GMP-1 to 17; AC-GMP-1, 3 to 7, 9): the six
// "Ways your earnings can grow" cards in the staff app's order, each with its own Save. Save stays off, with the reason,
// while a card can't be saved — what's typed is kept, never cut or re-sorted; "Use default text" shows only while the
// words differ from the default; Save sends that one card. The page runs for real; only the server and the toast are faked.

vi.setConfig({ testTimeout: 15_000 });

const growDefaults = (): GrowMyPay => ({
  cards: {
    promotion: { enabled: true, description: null, note: null, appraisalRequired: 75, needsSupervisorApproval: true },
    level: { enabled: true, description: null, note: null },
    trainingDay: { enabled: true, description: null, note: null, perDaySen: 2000, driveBonusSen: 6000, conditions: null },
    enrolment: {
      enabled: true, description: null, note: null, conditions: null,
      tiers: [{ enrolments: 1, ratePct: 15 }, { enrolments: 2, ratePct: 20 }, { enrolments: 3, ratePct: 25 }, { enrolments: 4, ratePct: 30 }],
    },
    requiredTraining: { enabled: true, description: null, note: null },
    qualification: { enabled: true, description: null, note: null },
  },
  defaults: {
    promotion: { description: 'Step up to the next career stage.', note: 'Promotion is recorded by admin once all gates are met.' },
    level: { description: 'Your level allowance can move at each review.', note: 'Applied at the next review cycle.' },
    // The drive card's defaults from 2027-01-01 (grow-my-pay.md BR-GMP-14, 25).
    trainingDay: { description: 'Drive your own vehicle to approved training and carpool with other teachers to earn a bonus for each trip, paid above petrol cost.', note: 'Submit trip details to HR.' },
    enrolment: { description: 'Earn commission for each enrolled student.', note: 'Tracked by HR.' },
    requiredTraining: { description: 'Allowance paid the following semester.', note: '' },
    qualification: { description: 'A monthly allowance for a qualification.', note: 'Submit qualification documents to HR for verification.' },
    trainingDayConditions: ['Drives own vehicle', 'Carpools with other teachers'],
    enrolmentConditions: ['Successfully enrolled student', 'Full payment received'],
  },
});

const api = vi.hoisted(() => ({ read: vi.fn(), save: vi.fn(), toast: vi.fn() }));
vi.mock('../../api/growMyPay.js', async orig => ({
  ...(await orig<typeof import('../../api/growMyPay.js')>()),
  fetchGrowMyPay: () => api.read(),
  saveGrowCard: (card: string, body: unknown) => api.save(card, body),
}));
vi.mock('../../components/common/Toast.js', () => ({ useToast: () => ({ showToast: api.toast }) }));
vi.mock('../../hooks/useIsMobile.js', () => ({ useIsMobile: () => ({ isMobile: false, isTablet: false, width: 1280 }) }));
const { default: GrowMyPaySettingsPage } = await import('../../pages/growMyPay/GrowMyPaySettingsPage.js');

let server: GrowMyPay;
beforeEach(() => {
  for (const f of Object.values(api)) f.mockReset();
  server = growDefaults();
  api.read.mockImplementation(async () => structuredClone(server));
  api.save.mockImplementation(async (card: GrowCardKey, body: never) => { server = { ...server, cards: { ...server.cards, [card]: body } }; return structuredClone(server); });
});

const open = () => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter><GrowMyPaySettingsPage /></MemoryRouter>
  </QueryClientProvider>,
);
const card = (title: string) => within(screen.getByRole('heading', { name: title }).closest('form') as HTMLElement);
const save = (title: string) => card(title).getByRole('button', { name: /^(Save|Saving…)$/ });
const description = (title: string) => card(title).getByLabelText('Description') as HTMLTextAreaElement;
const note = (title: string) => card(title).getByLabelText('Note') as HTMLInputElement;
const type = (el: HTMLElement, value: string) => fireEvent.change(el, { target: { value } });
/** Save is off, with this reason beside it. */
const offWith = (title: string, reason: string) => {
  expect(save(title).getAttribute('aria-disabled')).toBe('true');
  expect(card(title).getByText(reason)).toBeInTheDocument();
};
const LEVEL = 'Level up within their position';
const PROMOTION = 'Get promoted to the next position';
const ENROLMENT = 'Enrol new student with full payment';
const DRIVE = 'Drive to approved training';

describe('Settings → Grow my pay — the cards', () => {
  it('shows the six cards in the staff app’s order, each with its own Save and “Show on staff app” switch (AC-GMP-1)', async () => {
    open();
    await screen.findByRole('heading', { name: PROMOTION });
    expect(screen.getAllByRole('heading', { level: 2 }).map(h => h.textContent)).toEqual([
      PROMOTION, LEVEL, DRIVE, ENROLMENT, 'Complete all required training', 'Earn a qualification',
    ]);
    expect(screen.getAllByRole('button', { name: 'Save' })).toHaveLength(6);
    expect(screen.getAllByRole('switch', { name: /^Show .* on the staff app$/ }).map(s => s.getAttribute('aria-checked'))).toEqual(Array(6).fill('true'));
    expect(description(LEVEL).value).toBe('Your level allowance can move at each review.');
  });
});

describe('Settings → Grow my pay — Save off with the reason (AC-GMP-3, 5, 9)', () => {
  it('keeps Save off for a blank description, and for one over 300 characters — kept as typed — and on again at 300', async () => {
    open();
    await screen.findByRole('heading', { name: LEVEL });
    type(description(LEVEL), '   ');
    offWith(LEVEL, 'Enter a description.');
    type(description(LEVEL), 'x'.repeat(301));
    offWith(LEVEL, 'Keep the description to 300 characters (301 now).');
    expect(description(LEVEL).value).toHaveLength(301);
    type(description(LEVEL), 'x'.repeat(300));
    expect(save(LEVEL).getAttribute('aria-disabled')).toBeNull();
    fireEvent.click(save(LEVEL));
    await waitFor(() => expect(api.save).toHaveBeenCalledTimes(1));
  });

  it('keeps Save off for a note over 150 characters, and sends nothing when it’s pressed', async () => {
    open();
    await screen.findByRole('heading', { name: LEVEL });
    type(note(LEVEL), 'n'.repeat(151));
    offWith(LEVEL, 'Keep the note to 150 characters (151 now).');
    fireEvent.click(save(LEVEL));
    expect(api.save).not.toHaveBeenCalled();
  });

  it('keeps Save off for tiers that don’t rise — left where they were typed — and for a rate over 100%', async () => {
    open();
    await screen.findByRole('heading', { name: ENROLMENT });
    type(card(ENROLMENT).getByLabelText('Tier 3 enrolments a month'), '2');
    offWith(ENROLMENT, 'Each tier needs more enrolments than the one above.');
    expect([1, 2, 3, 4].map(i => (card(ENROLMENT).getByLabelText(`Tier ${i} enrolments a month`) as HTMLInputElement).value)).toEqual(['1', '2', '2', '4']);
    type(card(ENROLMENT).getByLabelText('Tier 3 enrolments a month'), '3');
    type(card(ENROLMENT).getByLabelText('Tier 4 commission'), '101');
    offWith(ENROLMENT, 'Commission must be more than 0% and at most 100%.');
    fireEvent.click(save(ENROLMENT));
    expect(api.save).not.toHaveBeenCalled();
  });

  it('keeps Save off for an average appraisal of 101 or 7.5', async () => {
    open();
    await screen.findByRole('heading', { name: PROMOTION });
    for (const bad of ['101', '7.5']) {
      type(card(PROMOTION).getByLabelText('Average appraisal needed'), bad);
      offWith(PROMOTION, 'The average appraisal needed must be a whole number from 1 to 100.');
    }
  });
});

describe('Settings → Grow my pay — the words and the save (AC-GMP-4, 6)', () => {
  it('shows “Use default text” only while the words differ from the default, and puts the default back', async () => {
    server.cards.level = { enabled: true, description: 'Our own words.', note: null };
    open();
    await screen.findByRole('heading', { name: LEVEL });
    // The description differs, the note is the default: one button, for the description.
    expect(card(LEVEL).getAllByRole('button', { name: 'Use default text' })).toHaveLength(1);
    fireEvent.click(card(LEVEL).getByRole('button', { name: 'Use default text' }));
    expect(description(LEVEL).value).toBe('Your level allowance can move at each review.');
    expect(card(LEVEL).queryByRole('button', { name: 'Use default text' })).toBeNull();
    type(note(LEVEL), 'Something else.');
    expect(card(LEVEL).getAllByRole('button', { name: 'Use default text' })).toHaveLength(1);
    // The other cards show their defaults: no button on any of them.
    expect(card(PROMOTION).queryByRole('button', { name: 'Use default text' })).toBeNull();
  });

  it('sends that card only, whole — with its switch, mark and supervisor setting — and says Saved', async () => {
    open();
    await screen.findByRole('heading', { name: PROMOTION });
    type(card(PROMOTION).getByLabelText('Average appraisal needed'), '70');
    fireEvent.click(card(PROMOTION).getByRole('switch', { name: 'Needs supervisor approval' }));
    fireEvent.click(card(PROMOTION).getByRole('switch', { name: `Show ${PROMOTION} on the staff app` }));
    fireEvent.click(save(PROMOTION));
    await waitFor(() => expect(api.toast).toHaveBeenCalledWith('Saved'));
    expect(api.save.mock.calls).toEqual([['promotion', {
      enabled: false, description: 'Step up to the next career stage.', note: 'Promotion is recorded by admin once all gates are met.',
      appraisalRequired: 70, needsSupervisorApproval: false,
    }]]);
  });

  it('has no “Allowance a day” on the drive card, and sends a blank note as no note, the condition lines as typed and a cleared drive bonus as RM 0 — with no daily allowance (AC-GMP-7, 10)', async () => {
    open();
    await screen.findByRole('heading', { name: DRIVE });
    expect(card(DRIVE).queryByLabelText('Allowance a day')).toBeNull();
    type(note(DRIVE), '');
    type(card(DRIVE).getByLabelText('Drive bonus a trip'), '');
    type(card(DRIVE).getByLabelText('Condition 2'), 'Carpools with a colleague');
    fireEvent.click(save(DRIVE));
    await waitFor(() => expect(api.save).toHaveBeenCalledTimes(1));
    expect(api.save.mock.calls[0]).toEqual(['trainingDay', {
      enabled: true, description: 'Drive your own vehicle to approved training and carpool with other teachers to earn a bonus for each trip, paid above petrol cost.', note: '',
      driveBonusSen: 0, conditions: ['Drives own vehicle', 'Carpools with a colleague'],
    }]);
  });

  it('says “Blank or RM 0: staff don’t see this card.” under the drive bonus while it is RM 0 or blank — and not once a bonus is typed (AC-GMP-20)', async () => {
    const HIDDEN = 'Blank or RM 0: staff don’t see this card.';
    server.cards.trainingDay.driveBonusSen = 0;
    open();
    await screen.findByRole('heading', { name: DRIVE });
    expect(card(DRIVE).getByText(HIDDEN)).toBeInTheDocument();
    const bonus = card(DRIVE).getByLabelText('Drive bonus a trip');
    type(bonus, '60');
    expect(card(DRIVE).queryByText(HIDDEN)).toBeNull();
    type(bonus, '');
    expect(card(DRIVE).getByText(HIDDEN)).toBeInTheDocument();
  });

  it('says the cards couldn’t be loaded, with Try again that loads them', async () => {
    api.read.mockRejectedValueOnce(new Error('offline'));
    open();
    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('heading', { name: PROMOTION })).toBeInTheDocument();
  });
});
