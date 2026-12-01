import { describe, it, expect, vi, beforeAll, afterAll } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

// Settings → the sidebar on a computer: when the open page's entry is out of the list's view (e.g. Task categories,
// far below the long HRMS panel), the list scrolls to put it in the middle; an entry already in view doesn't move the
// list. jsdom draws nothing, so the sidebar's sizes are given here: a 400 px tall list, the open entry 36 px tall at
// the position the test sets.

vi.mock('../../hooks/usePermissions.js', () => ({ usePermissions: () => ({ isAdmin: true, hasAnyModule: true, hasModule: () => true, hasView: () => true, loading: false }) }));
vi.mock('../../api/admin.js', () => ({ fetchTestRunner: async () => null }));
const { default: SettingsLayout } = await import('../../pages/settings/SettingsLayout.js');

const LIST_HEIGHT = 400, ENTRY_HEIGHT = 36;
let entryTop = 0;
const scrolled = new WeakMap<Element, number>();
const saved: [string, PropertyDescriptor | undefined][] = [];
const fake = (name: string, get: (this: HTMLElement) => number, set?: (this: HTMLElement, v: number) => void) => {
  saved.push([name, Object.getOwnPropertyDescriptor(HTMLElement.prototype, name) ?? Object.getOwnPropertyDescriptor(Element.prototype, name)]);
  Object.defineProperty(HTMLElement.prototype, name, { configurable: true, get, set });
};

beforeAll(() => {
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
  fake('offsetTop', function () { return this.getAttribute('aria-current') === 'page' ? entryTop : 0; });
  fake('offsetHeight', function () { return this.getAttribute('aria-current') === 'page' ? ENTRY_HEIGHT : 0; });
  fake('clientHeight', function () { return this.tagName === 'NAV' ? LIST_HEIGHT : 0; });
  fake('scrollTop', function () { return scrolled.get(this) ?? 0; }, function (v) { scrolled.set(this, v); });
});
afterAll(() => {
  for (const [name, d] of saved) { if (d) Object.defineProperty(HTMLElement.prototype, name, d); else delete (HTMLElement.prototype as unknown as Record<string, unknown>)[name]; }
});

function openSettingsAt(path: string) {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={[path]}>
        {/* The app's scrolling content area, which the sidebar pins itself to. */}
        <div style={{ overflowY: 'auto', height: 600 }}>
          <Routes><Route element={<SettingsLayout />}><Route path="/settings/*" element={<p>Page</p>} /></Route></Routes>
        </div>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return screen.getByRole('navigation', { name: 'Settings' });
}

describe('Settings — the sidebar keeps the open page in view', () => {
  it('scrolls the list so an entry far below the view sits in the middle of it', () => {
    entryTop = 1500;
    const nav = openSettingsAt('/settings/task-categories');
    expect(screen.getByRole('link', { name: 'Task categories' }).getAttribute('aria-current')).toBe('page');
    expect(nav.scrollTop).toBe(1500 - (LIST_HEIGHT - ENTRY_HEIGHT) / 2);
  });

  it('leaves the list where it is when the open entry is already in view', () => {
    entryTop = 300; // inside the 400 px list (centring it would scroll by 118)
    const nav = openSettingsAt('/settings/task-categories');
    expect(nav.scrollTop).toBe(0);
  });
});
