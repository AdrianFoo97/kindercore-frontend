import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { PurchaseRequest } from '../../api/purchaseRequests';

// The supervisor's shopping list draws a request's shop link only when it is an https link. An old or tampered value
// (javascript:, data:, http:) would run in the supervisor's browser, or open a page the link check never vetted, so it
// shows as no link at all (validators/webLink.ts on the server refuses them; this covers what was saved before).

vi.mock('../../api/purchaseRequests.js', async importOriginal => ({
  ...(await importOriginal<object>()), fetchPurchasePhoto: vi.fn(async () => new Blob()),
}));
const { ListRow } = await import('../../pages/purchases/ShoppingListRow.js');

const request = (o: Partial<PurchaseRequest> = {}): PurchaseRequest => ({
  id: 'pr-1', item: 'Glue sticks', quantity: '2 boxes', purpose: 'Sunflower class', note: null, link: null, status: 'APPROVED',
  buyer: 'SUPERVISOR', photos: null, declineReason: null, supervisorNote: null, supervisorNoteByName: null, history: [],
  requestedByUserId: 'u-1', requestedByName: 'Tina Teacher', handledByName: null, handledAt: null,
  createdAt: '2026-12-28T02:00:00.000Z', updatedAt: '2026-12-28T02:00:00.000Z', ...o,
} as PurchaseRequest);
const noop = () => {};
const show = (r: PurchaseRequest) => render(
  <QueryClientProvider client={new QueryClient()}>
    <ListRow request={r} busy={false} isMobile={false}
      actions={{ onApprove: noop, onToggle: noop, onNotBuying: noop, onDetails: noop, onNote: noop, onUndo: noop }} />
  </QueryClientProvider>,
);

describe('Shopping list — a request’s shop link', () => {
  it('opens an https shop link in a new tab, without telling the shop where it came from', () => {
    show(request({ link: 'https://shop.example/glue' }));
    const a = screen.getByRole('link', { name: /Shop link/ });
    expect(a.getAttribute('href')).toBe('https://shop.example/glue');
    expect(a.getAttribute('target')).toBe('_blank');
    expect(a.getAttribute('rel')).toBe('noopener noreferrer');
  });

  it('shows no “Shop link” for a link that isn’t https — javascript:, data:, http: or not a link at all', () => {
    for (const link of ['javascript:alert(1)', 'data:text/html,<script>alert(1)</script>', 'http://shop.example/glue', 'shop.example/glue']) {
      const { unmount } = show(request({ link }));
      expect(screen.queryByText(/Shop link/), link).toBeNull();
      expect(screen.queryByRole('link'), link).toBeNull();
      // The rest of the request still shows.
      expect(screen.getByText('Sunflower class')).toBeTruthy();
      unmount();
    }
  });
});
