import { describe, it, expect, afterEach } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useNavigate } from 'react-router-dom';
import { useStaffFocusColour } from '../../teacherSurface.js';

// The staff app's violet focus ring (main.tsx `.kc-staff`) sits on <body> while a staff page is open — by the same rule
// that gives a page the staff app's bars (isTeacherSurface) — so pop-ups and menus drawn in portals and the top bar get
// it too; it comes off on leaving (App.tsx's ProtectedLayout calls useStaffFocusColour).

function Shell() {
  useStaffFocusColour();
  const navigate = useNavigate();
  return <nav>
    {[['Admin staff list', '/hr/staff'], ['Staff Timetable', '/teachers/t-1/timetable'], ['Guides, admin', '/operations/sops'],
      ['Guides, staff app', '/operations/sops?app=teacher'], ['Missions, HR view', '/teachers/t-1/career/missions?view=hr']]
      .map(([name, to]) => <button key={name} type="button" onClick={() => navigate(to)}>{name}</button>)}
  </nav>;
}
const show = (at: string) => render(
  <MemoryRouter initialEntries={[at]}><Routes><Route path="*" element={<Shell />} /></Routes></MemoryRouter>,
);
const go = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const staff = () => document.body.classList.contains('kc-staff');

afterEach(() => { cleanup(); document.body.className = ''; });

describe('The staff app’s focus colour follows the page', () => {
  it('puts kc-staff on <body> on a staff page, takes it off on an admin page, back on returning — and off when the app closes', () => {
    const { unmount } = show('/teachers/t-1/timetable');
    expect(staff()).toBe(true);
    go('Admin staff list');
    expect(staff()).toBe(false);
    go('Staff Timetable');
    expect(staff()).toBe(true);
    unmount();
    expect(staff()).toBe(false);
  });

  it('follows the staff app’s own rule on shared pages: Guides only from the staff app (?app=teacher), Missions not in HR’s view', () => {
    show('/hr/staff');
    expect(staff()).toBe(false);
    go('Guides, admin');
    expect(staff()).toBe(false);
    go('Guides, staff app');
    expect(staff()).toBe(true);
    go('Missions, HR view');
    expect(staff()).toBe(false);
  });
});
