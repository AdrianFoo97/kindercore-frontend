import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { hasCulture } from '../../utils/companyProfile';

// Staff app → Home → Around school → Our culture (UI-CONVENTIONS §5 "Our culture"; user, 2026-12-30): the school's vision,
// missions and core values from Settings → Company, read-only, in English — or in Chinese with the page's own EN | 中文
// switch, remembered on the device. Each item falls back to its English where it has no Chinese; with no Chinese anywhere
// 中文 can't be picked. Only the settings call is faked.

const api = vi.hoisted(() => ({ fetchSettings: vi.fn(async (): Promise<Record<string, unknown>> => ({})), isAdmin: false }));
vi.mock('../../api/settings.js', () => ({ fetchSettings: api.fetchSettings }));
vi.mock('../../hooks/usePermissions.js', () => ({ usePermissions: () => ({ isAdmin: api.isAdmin }) }));
vi.mock('../../hooks/useIsMobile.js', () => ({ useIsMobile: () => ({ isMobile: true }) }));
vi.mock('../../components/common/VisionBannerPhoto.js', () => ({
  useVisionBannerPhoto: (id: string | null) => ({ url: id ? 'blob:banner' : null, failed: false }),
  VisionBannerImg: ({ url }: { url: string }) => <img alt="" data-testid="banner" src={url} />,
}));

const { default: OurCulturePage } = await import('../../pages/culture/OurCulturePage.js');

const VALUES = [
  { id: 'v1', name: 'Kindness', nameZh: '仁爱', icon: 'heart' },
  { id: 'v2', name: 'Curiosity', nameZh: null, icon: 'lightbulb' },
];
const FULL = {
  company_vision: { text: 'Every child loved, every day.', zh: '爱每一个孩子，每一天。' },
  company_missions: [
    { text: 'Grow as teachers together.', zh: '一起成长。', title: 'Teachers', icon: 'users' },
    { text: 'Welcome every family.', zh: null, title: 'Families', icon: null },
  ],
  company_core_values: VALUES,
};

function show(settings: Record<string, unknown>) {
  api.fetchSettings.mockImplementation(async () => settings);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}><MemoryRouter><OurCulturePage /></MemoryRouter></QueryClientProvider>);
}
const lang = (name: string) => screen.getByRole('radio', { name });

beforeEach(() => {
  localStorage.clear();
  api.isAdmin = false;
});

describe('Our culture — what staff read', () => {
  it('shows the vision, the missions with their titles and the core values, in English by default', async () => {
    show(FULL);
    expect(await screen.findByText('Every child loved, every day.')).toBeTruthy();
    expect(screen.getByRole('heading', { level: 1, name: 'Our culture' })).toBeTruthy();
    expect(screen.getByText('Teachers')).toBeTruthy();
    expect(screen.getByText('Grow as teachers together.')).toBeTruthy();
    expect(screen.getByText('Welcome every family.')).toBeTruthy();
    expect(screen.getByText('Kindness')).toBeTruthy();
    expect(screen.getByText('Curiosity')).toBeTruthy();
    expect(screen.queryByText('仁爱')).toBeNull();
    expect(lang('English').getAttribute('aria-checked')).toBe('true');
  });

  it('shows a mission with no icon as its place in the whole list — 1, 3 and 4 around mission 2’s heart — the same numerals in 中文, hidden from screen readers (the list already says “1 of 4”)', async () => {
    show({
      company_missions: [
        { text: 'Safe days.', zh: '安全。', title: null, icon: null },
        { text: 'Happy days.', zh: null, title: 'Joy', icon: 'heart' },
        { text: 'Kind days.', zh: null, title: null, icon: null },
        { text: 'Brave days.', zh: null, title: 'Courage', icon: null },
      ],
    });
    await screen.findByText('Safe days.');
    const missions = () => within(screen.getByRole('heading', { name: /^(Our mission|我们的使命)$/ }).closest('section')!).getAllByRole('listitem');
    /** Each mission's tile (the aria-hidden span that holds a number or an icon — not the hairline). */
    const tiles = () => missions().map(li => [...li.querySelectorAll<HTMLElement>('span[aria-hidden]')].find(s => s.textContent || s.querySelector('svg'))!);
    expect(tiles().map(t => t.textContent)).toEqual(['1', '', '3', '4']);
    expect(tiles().map(t => t.querySelector('svg')?.getAttribute('data-icon') ?? null)).toEqual([null, 'heart', null, null]);
    expect(document.querySelector('svg[data-icon="bullseye"]')).toBeNull();
    for (const t of tiles()) expect(t.getAttribute('aria-hidden')).toBe('true');
    fireEvent.click(screen.getByRole('radio', { name: '中文 Chinese' }));
    expect(screen.getByText('安全。')).toBeTruthy();
    expect(tiles().map(t => t.textContent)).toEqual(['1', '', '3', '4']);
  });

  it('in 中文 shows each item’s Chinese, falling back to the English where there is none — mission titles stay English — and remembers the choice on the device', async () => {
    const { unmount } = show(FULL);
    fireEvent.click(await screen.findByRole('radio', { name: '中文 Chinese' }));
    expect(screen.getByText('我们的文化')).toBeTruthy();
    expect(screen.getByText('爱每一个孩子，每一天。')).toBeTruthy();
    expect(screen.getByText('一起成长。')).toBeTruthy();
    expect(screen.getByText('Welcome every family.')).toBeTruthy();
    expect(screen.getByText('Teachers')).toBeTruthy();
    expect(screen.getByText('仁爱')).toBeTruthy();
    expect(screen.queryByText('Kindness')).toBeNull();
    expect(screen.getByText('Curiosity')).toBeTruthy();
    expect(localStorage.getItem('kc.culture.lang')).toBe('zh');
    unmount();
    // Opened again on this device: still Chinese.
    show(FULL);
    expect(await screen.findByText('仁爱')).toBeTruthy();
    expect(lang('中文 Chinese').getAttribute('aria-checked')).toBe('true');
  });

  // The user, 2026-12-31: "if no chinese verions, no need show the toggle butotn" — this overrides "never hide controls".
  it('with no Chinese anywhere, shows no language switch and no “No Chinese version yet.” — English, even if 中文 was chosen before, and that choice is kept', async () => {
    localStorage.setItem('kc.culture.lang', 'zh');
    show({ company_vision: { text: 'Every child loved.', zh: null }, company_core_values: [{ id: 'v1', name: 'Kindness', nameZh: null, icon: 'heart' }] });
    expect(await screen.findByText('Every child loved.')).toBeTruthy();
    expect(screen.getByText('Kindness')).toBeTruthy();
    expect(screen.queryByRole('radiogroup', { name: 'Language' })).toBeNull();
    expect(screen.queryByRole('radio')).toBeNull();
    expect(screen.queryByText('No Chinese version yet.')).toBeNull();
    // The earlier choice is kept for when there is Chinese.
    expect(localStorage.getItem('kc.culture.lang')).toBe('zh');
  });

  it('leaves out a section with nothing in it, heading too', async () => {
    show({ company_core_values: VALUES });
    expect(await screen.findByText('Kindness')).toBeTruthy();
    expect(screen.queryByText('Our vision')).toBeNull();
    expect(screen.queryByText('Our mission')).toBeNull();
    expect(screen.getByText('Our core values')).toBeTruthy();
  });

  it('shows the banner photo above the vision when one is set, and the drawn banner without', async () => {
    const { unmount } = show({ ...FULL, company_vision_banner: 'img-1' });
    const vision = await screen.findByRole('region', { name: 'Our vision' });
    expect(within(vision).getByTestId('banner')).toBeTruthy();
    unmount();
    show(FULL);
    expect(within(await screen.findByRole('region', { name: 'Our vision' })).queryByTestId('banner')).toBeNull();
  });

  it('says “Nothing here yet.” when the school has added nothing — pointing an admin to Settings → Company, nobody else', async () => {
    const { unmount } = show({});
    expect(await screen.findByText('Nothing here yet.')).toBeTruthy();
    expect(screen.queryByRole('link', { name: /Settings → Company/ })).toBeNull();
    unmount();
    api.isAdmin = true;
    show({ company_vision: { text: '  ', zh: null } });
    expect(await screen.findByText('Nothing here yet.')).toBeTruthy();
    expect(screen.getByRole('link', { name: /Settings → Company/ }).getAttribute('href')).toBe('/settings/company');
  });
});

describe('Our culture — whether Home shows its tile', () => {
  it('counts a vision, a mission or a readable core value — not a blank vision, an empty list or nothing saved', () => {
    expect(hasCulture({})).toBe(false);
    expect(hasCulture({ company_vision: { text: '   ', zh: '爱' }, company_missions: [], company_core_values: [] })).toBe(false);
    expect(hasCulture({ company_vision: 'Every child loved.' })).toBe(true);
    expect(hasCulture({ company_vision: { text: 'Every child loved.', zh: null } })).toBe(true);
    expect(hasCulture({ company_missions: ['Welcome every family.'] })).toBe(true);
    expect(hasCulture({ company_core_values: VALUES })).toBe(true);
  });
});
