import { describe, it, expect } from 'vitest';
import { draftName, saveTarget } from '../../pages/planner/useAutoSave';

// Planner → every change is saved as a draft; the published timetable only changes by Publish.

describe('Planner — auto-save as a draft', () => {
  const now = new Date('2026-11-27T07:15:00Z');

  it('saves over the open draft, starts a new draft when nothing is open, and never changes the published one', () => {
    expect(saveTarget({ id: 'd1', name: 'Term 1' }, 'draft', now)).toEqual({ name: 'Term 1', id: 'd1' });
    expect(saveTarget(null, null, now)).toEqual({ name: draftName(now) });
    expect(saveTarget({ id: 'p1', name: 'Term 1' }, 'published', now)).toEqual({ name: 'Term 1 (draft)' });
  });

  it('names a new draft by when it was started', () => {
    expect(draftName(now)).toMatch(/^Draft · 27 Nov, /);
  });
});
