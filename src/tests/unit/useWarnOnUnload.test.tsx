import { describe, it, expect } from 'vitest';
import type { MouseEvent } from 'react';
import { renderHook } from '@testing-library/react';
import { isPlainClick, useWarnOnUnload } from '../../hooks/useWarnOnUnload.js';

// hooks/useWarnOnUnload.ts (appraisal-analysis.md BR-AA-64; UI-CONVENTIONS §5): the browser's own "leave this page?" while
// something is unsaved, and telling a plain click on a link (which may be asked about) from one that opens a new tab.

/** Whether closing or reloading the tab now would make the browser ask. */
const tabAsks = () => !window.dispatchEvent(new Event('beforeunload', { cancelable: true }));
const click = (over: Partial<MouseEvent> = {}) => ({ button: 0, metaKey: false, ctrlKey: false, shiftKey: false, altKey: false, ...over }) as MouseEvent;

describe('Unsaved changes — closing or reloading the tab', () => {
  it('makes the browser ask only while something is unsaved, and stops once the page is left', () => {
    const hook = renderHook(({ unsaved }) => useWarnOnUnload(unsaved), { initialProps: { unsaved: false } });
    expect(tabAsks()).toBe(false);
    hook.rerender({ unsaved: true });
    expect(tabAsks()).toBe(true);
    hook.rerender({ unsaved: false });
    expect(tabAsks()).toBe(false);
    hook.rerender({ unsaved: true });
    hook.unmount();
    expect(tabAsks()).toBe(false);
  });
});

describe('Unsaved changes — which clicks on a link are asked about', () => {
  it('counts only an ordinary left click; Ctrl, Cmd, Shift, Alt and the middle or right button are left to the browser', () => {
    expect(isPlainClick(click())).toBe(true);
    for (const other of [{ ctrlKey: true }, { metaKey: true }, { shiftKey: true }, { altKey: true }, { button: 1 }, { button: 2 }]) {
      expect(isPlainClick(click(other)), JSON.stringify(other)).toBe(false);
    }
  });
});
