import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';

// The "request an item" form's shop link — the teacher app's Request an Item page and the supervisor's Add item pop-up
// (both draw PurchaseRequestFields). Only an https link is kept: anything else is said under the field as it's typed,
// in the server's own words (purchase-requests.controller, validators/webLink.ts), and Send / Add stays off until it's
// fixed or cleared (house rule: disabled until valid). The supervisor's list never draws a non-https link either
// (shoppingListRowLink.test).

// A first render of the pop-up can pass vitest's 5 s default when the machine is busy (TESTING.md).
vi.setConfig({ testTimeout: 30_000 });
const fake = vi.hoisted(() => ({ isMobile: true, sent: [] as unknown[], toasts: [] as string[] }));
vi.mock('../../hooks/useIsMobile.js', () => ({ useIsMobile: () => ({ isMobile: fake.isMobile, isTablet: false, width: fake.isMobile ? 390 : 1280 }) }));
vi.mock('../../components/common/Toast.js', () => ({ useToast: () => ({ showToast: (m: string) => { fake.toasts.push(m); } }) }));
vi.mock('../../api/purchaseRequests.js', async orig => ({
  ...(await orig<typeof import('../../api/purchaseRequests.js')>()),
  fetchMyPurchaseRequests: async () => [],
  requestPurchase: async (input: unknown) => { fake.sent.push(input); return { id: 'pr-new' }; },
  refreshPurchaseLists: () => {},
  fetchPurchasePhoto: async () => new Blob(),
}));

const { default: PurchaseRequestFields, TEACHER_PURCHASE_THEME } = await import('../../pages/purchases/PurchaseRequestFields.js');
const { default: TeacherRequestItemPage } = await import('../../pages/purchases/TeacherRequestItemPage.js');
const { default: AddItemModal } = await import('../../pages/purchases/AddItemModal.js');
const { emptyPurchaseDraft } = await import('../../pages/purchases/purchaseDisplay.js');

const SHOP_LINK_PROBLEM = 'Paste the full shop link, starting with https://';
const wrap = (ui: ReactNode, at = '/') => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter initialEntries={[at]}>
      <Routes>
        <Route path="/teachers/:id/purchases/new" element={ui} />
        <Route path="*" element={ui} />
      </Routes>
    </MemoryRouter>
  </QueryClientProvider>,
);
const type = (label: RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const fillRequired = () => {
  type(/What needs to be bought/, 'Glue sticks');
  type(/How many/, '2 boxes');
  type(/For which class/, 'Sunflower class');
};

beforeEach(() => {
  fake.sent = []; fake.toasts = []; fake.isMobile = true;
  localStorage.setItem('user', JSON.stringify({ id: 'u-mei', email: 'mei@kindertech.test', name: 'Mei', role: 'USER', teacherId: 't-mei' }));
});
afterEach(() => { cleanup(); localStorage.clear(); });

describe('The shop link on the request form', () => {
  it('says “Paste the full shop link, starting with https://” under the field for an http link — or a script or bare address — and marks the field wrong', () => {
    for (const link of ['http://shop.example/glue', 'javascript:alert(1)', 'shopee.com.my/glue']) {
      const { unmount } = render(<PurchaseRequestFields value={{ ...emptyPurchaseDraft(), link }} onChange={() => {}} theme={TEACHER_PURCHASE_THEME} />);
      expect(screen.getByRole('alert').textContent, link).toBe(SHOP_LINK_PROBLEM);
      const field = screen.getByLabelText(/Shop link/);
      expect(field.getAttribute('aria-invalid'), link).toBe('true');
      expect(field.getAttribute('aria-describedby'), link).toBe('pr-link-error');
      expect((field as HTMLInputElement).value, link).toBe(link); // kept as typed, never changed
      unmount();
    }
  });

  it('says nothing for an https link or no link at all', () => {
    for (const link of ['https://shopee.com.my/glue', '', '   ']) {
      const { unmount } = render(<PurchaseRequestFields value={{ ...emptyPurchaseDraft(), link }} onChange={() => {}} theme={TEACHER_PURCHASE_THEME} />);
      expect(screen.queryByRole('alert'), JSON.stringify(link)).toBeNull();
      expect(screen.getByLabelText(/Shop link/).getAttribute('aria-invalid'), JSON.stringify(link)).toBe('false');
      unmount();
    }
  });

  it('keeps Send Request off in the staff app while the shop link is http, and sends the https one once it’s fixed', async () => {
    wrap(<TeacherRequestItemPage />, '/teachers/t-mei/purchases/new');
    fillRequired();
    type(/Shop link/, 'http://shop.example/glue');
    const send = screen.getByRole('button', { name: 'Send Request' }) as HTMLButtonElement;
    expect(screen.getByRole('alert').textContent).toBe(SHOP_LINK_PROBLEM);
    expect(send.disabled).toBe(true);
    fireEvent.click(send);
    expect(fake.sent).toEqual([]);
    type(/Shop link/, 'https://shop.example/glue');
    expect(screen.queryByRole('alert')).toBeNull();
    expect(send.disabled).toBe(false);
    fireEvent.click(send);
    await waitFor(() => expect(fake.sent).toEqual([expect.objectContaining({ item: 'Glue sticks', link: 'https://shop.example/glue' })]));
  });
});

describe('Shopping list — Add item', () => {
  beforeEach(() => { fake.isMobile = false; });

  it('keeps Add off until what, how many and what for are filled — saying which one is next — and never sends a half-filled request', () => {
    wrap(<AddItemModal onClose={() => {}} />);
    const add = screen.getByRole('button', { name: 'Add' }) as HTMLButtonElement;
    expect(add.disabled).toBe(true);
    expect(screen.getByText('Say what needs to be bought.')).toBeTruthy();
    type(/What needs to be bought/, 'Glue sticks');
    expect(add.disabled).toBe(true);
    expect(screen.getByText('Say how many (e.g. “2 boxes”).')).toBeTruthy();
    type(/How many/, '2 boxes');
    expect(screen.getByText('Say which class, or what it’s for.')).toBeTruthy();
    fireEvent.click(add);
    expect(fake.sent).toEqual([]);
  });

  it('keeps Add off for an http shop link, saying why under the field, and adds the request once the link is https', async () => {
    const closed = vi.fn();
    wrap(<AddItemModal onClose={closed} />);
    fillRequired();
    const add = screen.getByRole('button', { name: 'Add' }) as HTMLButtonElement;
    expect(add.disabled).toBe(false);
    type(/Shop link/, 'http://shop.example/glue');
    expect(add.disabled).toBe(true);
    expect(add.getAttribute('title')).toBe(SHOP_LINK_PROBLEM); // the reason on the button too
    expect(screen.getAllByText(SHOP_LINK_PROBLEM)).toHaveLength(1); // said once, under the field
    fireEvent.click(add);
    expect(fake.sent).toEqual([]);
    type(/Shop link/, 'https://shop.example/glue');
    expect(add.disabled).toBe(false);
    fireEvent.click(add);
    await waitFor(() => expect(fake.sent).toEqual([expect.objectContaining({ item: 'Glue sticks', link: 'https://shop.example/glue' })]));
    await waitFor(() => expect(closed).toHaveBeenCalled());
  });
});
