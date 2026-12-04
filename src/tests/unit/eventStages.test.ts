import { describe, it, expect } from 'vitest';
import { COMPLETED_STAGE, STAGE_NAME_MAX, eventCountText, moveToDefault, stageFormProblem } from '../../pages/settings/eventStages.js';

// Settings → Event stages — the page's own rules, with no screen (school-events.md BR-EV-39, AC-EV-35). The name rule says
// what the server's stageNameRefusal says (kindercore-backend schoolEventStages.logic, pinned by its tests), in the same
// words and order, so the reason shown before saving is the one the server would give.

const STAGES = [
  { id: 'initial', name: 'Initial planning' }, { id: 'program', name: 'Program design' },
  { id: 'students', name: 'Student preparation & material readiness' }, { id: 'venue', name: 'Venue preparation' },
];

describe('Event stages — what a stage may be called', () => {
  it('asks for a name, refuses “Completed” in any capitals or with spaces, and one over 60 characters — saying how long it is now (AC-EV-35)', () => {
    expect(stageFormProblem('', STAGES, null)).toBe('Give the stage a name.');
    expect(stageFormProblem('   ', STAGES, null)).toBe('Give the stage a name.');
    for (const name of ['Completed', ' completed ', 'COMPLETED']) {
      expect(stageFormProblem(name, STAGES, null), name).toBe('“Completed” is shown on its own once an event has ended — pick another name.');
    }
    expect(COMPLETED_STAGE).toBe('Completed');
    expect(STAGE_NAME_MAX).toBe(60);
    expect(stageFormProblem(` ${'x'.repeat(60)} `, STAGES, null)).toBeNull();
    expect(stageFormProblem('x'.repeat(61), STAGES, null)).toBe('Keep the name to 60 characters (now 61).');
  });

  it('refuses a name another stage has — capitals and spaces at either end ignored — but lets a stage keep its own (AC-EV-35)', () => {
    expect(stageFormProblem(' venue preparation ', STAGES, null)).toBe("There's already a stage called “venue preparation”.");
    expect(stageFormProblem('Venue Preparation', STAGES, 'program')).toBe("There's already a stage called “Venue Preparation”.");
    expect(stageFormProblem('venue preparation', STAGES, 'venue')).toBeNull();
    expect(stageFormProblem('Rehearsals', STAGES, null)).toBeNull();
  });
});

describe('Event stages — counts and where a deleted stage’s events go', () => {
  it('says how many live events are on a stage: “No events”, “1 event”, “3 events”', () => {
    expect([eventCountText(0), eventCountText(1), eventCountText(3)]).toEqual(['No events', '1 event', '3 events']);
  });

  it('moves a deleted stage’s events to the stage just before it — for the first stage, the next one; nothing when it’s the only one or unknown', () => {
    expect(moveToDefault(STAGES, 'students')?.id).toBe('program');
    expect(moveToDefault(STAGES, 'venue')?.id).toBe('students');
    expect(moveToDefault(STAGES, 'initial')?.id).toBe('program');
    expect(moveToDefault([STAGES[0]], 'initial')).toBeNull();
    expect(moveToDefault(STAGES, 'gone')).toBeNull();
  });
});
