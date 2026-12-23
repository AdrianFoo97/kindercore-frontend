import { describe, it, expect, afterEach, vi } from 'vitest';
import { byMonth, levelsLine, momentDay, momentLine, momentTime, momentWhen, momentWho, monthLabel, type StrengthMoment } from '../../api/strengths.js';

// How My strengths, the Moments timeline and the staff record word a moment (ADR 0052 C; UI-CONVENTIONS §5 "My strengths";
// points-rewards.md BR-PTS-189, 193, 254): the day and the Malaysian time it was given, who nominated it, the key to the
// levels, and the months the Moments page groups by. Malaysia is UTC+8 with no summer time, whatever the phone's clock says.

const moment = (over: Partial<StrengthMoment> = {}): StrengthMoment => ({
  id: 'g-1', date: '2026-12-21', at: '2026-12-21T07:45:00.000Z', rule: 'Helped a colleague',
  values: [{ name: 'Kindness', icon: 'hand-heart' }, { name: 'Teamwork', icon: 'people' }], suggestedByName: 'Mei', ...over,
});

afterEach(() => { vi.useRealTimers(); });

describe('Moments — the day and the time', () => {
  it('reads a day as “21 Dec”, kept together, with the year only when asked and it isn’t this Malaysian year', () => {
    expect(momentDay('2026-12-21', true, '2026-12-23')).toBe('21\u00a0Dec');
    expect(momentDay('2025-12-21', true, '2026-01-02')).toBe('21\u00a0Dec 2025');
    expect(momentDay('2025-12-21', false, '2026-01-02')).toBe('21\u00a0Dec');
    expect(momentDay('2026-01-01T00:00:00', true, '2026-06-01')).toBe('1\u00a0Jan');
  });

  it('gives the time in Malaysia from the UTC moment it was given — the afternoon, midnight, and a moment that is already the next day there', () => {
    expect(momentTime('2026-12-21T07:45:00.000Z')).toBe('3:45 PM');
    expect(momentTime('2026-12-21T16:00:00.000Z')).toBe('12:00 AM');
    expect(momentTime('2026-12-31T16:30:00.000Z')).toBe('12:30 AM');
    expect(momentTime('2026-12-21T04:05:00Z')).toBe('12:05 PM');
  });

  it('gives no time when the reply has none or it can’t be read', () => {
    for (const at of [undefined, null, '', 'not a date']) expect(momentTime(at), String(at)).toBeNull();
  });

  it('uses Malaysian time whatever the browser’s own clock and zone', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-06-15T23:00:00Z'));
    expect(momentTime('2026-12-21T07:45:00.000Z')).toBe('3:45 PM');
  });

  it('puts the day and the time together, or the day alone with no time', () => {
    expect(momentWhen(moment(), '2026-12-23')).toBe('21\u00a0Dec, 3:45 PM');
    expect(momentWhen(moment({ date: '2025-12-21', at: '2025-12-21T07:45:00.000Z' }), '2026-01-02')).toBe('21\u00a0Dec 2025, 3:45 PM');
    expect(momentWhen(moment({ date: '2025-12-21', at: '2025-12-21T07:45:00.000Z' }), '2026-01-02', false)).toBe('21\u00a0Dec, 3:45 PM');
    expect(momentWhen(moment({ at: '' }), '2026-12-23')).toBe('21\u00a0Dec');
  });
});

describe('Moments — who nominated it (BR-PTS-254)', () => {
  it('says who nominated it, “Your nomination” to the owner for their own, “Self-nominated” to anyone else, and nothing for a direct grant', () => {
    expect(momentWho(moment(), true)).toBe('Nominated by Mei');
    expect(momentWho(moment({ selfRequested: true, suggestedByName: null }), true)).toBe('Your nomination');
    expect(momentWho(moment({ selfRequested: true, suggestedByName: null }), false)).toBe('Self-nominated');
    expect(momentWho(moment({ suggestedByName: null }), false)).toBeNull();
  });

  it('reads the staff record’s phone row as values, day and who — names only', () => {
    expect(momentLine(moment(), '21 Dec')).toBe('Kindness, Teamwork · 21 Dec · Nominated by Mei');
    expect(momentLine(moment({ suggestedByName: null }), '21 Dec')).toBe('Kindness, Teamwork · 21 Dec');
    expect(momentLine(moment({ selfRequested: true, suggestedByName: null }), '21 Dec')).toBe('Kindness, Teamwork · 21 Dec · Self-nominated');
  });
});

describe('My strengths — the key to the levels, and the months', () => {
  it('lists each level and where it starts, kept together so a narrow screen breaks only between them — never how many more', () => {
    expect(levelsLine([{ name: 'Starter', from: 3 }, { name: 'Role Model', from: 8 }, { name: 'Champion', from: 15 }]))
      .toBe('Levels: Starter\u00a0at\u00a03\u00a0times · Role\u00a0Model\u00a0at\u00a08 · Champion\u00a0at\u00a015.');
    expect(levelsLine([{ name: 'Starter', from: 1 }])).toBe('Levels: Starter\u00a0at\u00a01\u00a0time.');
    expect(levelsLine([])).toBe('');
  });

  it('names a month alone this year, and with its year before', () => {
    expect(monthLabel('2026-12-21', 2026)).toBe('December');
    expect(monthLabel('2025-01', 2026)).toBe('January 2025');
  });

  it('groups moments of the same month in a row, in the order given, a month carrying on as more load', () => {
    const list = [moment({ id: 'a', date: '2026-12-21' }), moment({ id: 'b', date: '2026-12-01' }), moment({ id: 'c', date: '2026-11-30' }), moment({ id: 'd', date: '2025-12-31' })];
    expect(byMonth(list).map(g => [g.month, g.items.map(m => m.id)])).toEqual([
      ['2026-12', ['a', 'b']], ['2026-11', ['c']], ['2025-12', ['d']],
    ]);
    expect(byMonth([])).toEqual([]);
  });
});
