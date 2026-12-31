import type { KeyboardEvent } from 'react';

/**
 * A menu's arrow keys (RowMenu, ViewSwitch): ↑ / ↓ move between its items and wrap, Home / End go to the first / last.
 * Returns whether it handled the key (it then stops the page scrolling).
 */
export function moveMenuFocus(e: KeyboardEvent, menu: HTMLElement | null, itemSelector: string): boolean {
  if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return false;
  e.preventDefault();
  const all = [...(menu?.querySelectorAll<HTMLElement>(itemSelector) ?? [])];
  if (all.length === 0) return true;
  const at = all.indexOf(document.activeElement as HTMLElement);
  const next = e.key === 'Home' ? 0
    : e.key === 'End' ? all.length - 1
      : (at + (e.key === 'ArrowDown' ? 1 : all.length - 1)) % all.length;
  all[next]?.focus();
  return true;
}
