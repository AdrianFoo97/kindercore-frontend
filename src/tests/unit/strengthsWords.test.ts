import { describe, it, expect, afterEach, vi } from 'vitest';
import { byMonth, momentDay, momentFilesWords, momentLine, momentOpenLabel, momentTime, momentWhen, momentWho, monthLabel, type StrengthMoment } from '../../api/strengths.js';

// How My strengths, the Moments timeline and the staff record word a moment (ADR 0052 C; UI-CONVENTIONS §5 "My strengths";
// points-rewards.md BR-PTS-189, 193, 254): the day and the Malaysian time it was given, who nominated it, and the months the Moments page groups by. Malaysia is UTC+8 with no summer time, whatever the phone's clock says.

const moment = (over: Partial<StrengthMoment> = {}): StrengthMoment => ({
  id: 'g-1', date: '2026-12-21', at: '2026-12-21T07:45:00.000Z', rule: 'Helped a colleague',
  values: [{ name: 'Kindness', icon: 'hand-heart' }, { name: 'Teamwork', icon: 'people' }], suggestedByName: 'Mei',
  nominated: true, fileCount: 0, onlyPdf: false, canOpen: true, ...over,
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
  it('says who nominated it — “a colleague” when the name is unknown — “Your nomination” to the owner for their own, “Self-nominated” to anyone else, and nothing for a direct grant', () => {
    expect(momentWho(moment(), true)).toBe('Nominated by Mei');
    expect(momentWho(moment({ selfRequested: true, suggestedByName: null }), true)).toBe('Your nomination');
    expect(momentWho(moment({ selfRequested: true, suggestedByName: null }), false)).toBe('Self-nominated');
    expect(momentWho(moment({ suggestedByName: null }), false)).toBe('Nominated by a colleague');
    expect(momentWho(moment({ nominated: false, suggestedByName: null }), true)).toBeNull();
    expect(momentWho(moment({ nominated: false, suggestedByName: 'Siti' }), false)).toBeNull();
  });

  it('reads the staff record’s phone row as values, day and who — names only', () => {
    expect(momentLine(moment(), '21 Dec')).toBe('Kindness, Teamwork · 21 Dec · Nominated by Mei');
    expect(momentLine(moment({ suggestedByName: null }), '21 Dec')).toBe('Kindness, Teamwork · 21 Dec · Nominated by a colleague');
    expect(momentLine(moment({ nominated: false, suggestedByName: null }), '21 Dec')).toBe('Kindness, Teamwork · 21 Dec');
    expect(momentLine(moment({ selfRequested: true, suggestedByName: null }), '21 Dec')).toBe('Kindness, Teamwork · 21 Dec · Self-nominated');
  });
});

describe('My strengths — the months', () => {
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

describe('A moment that opens: the button’s words (UI-CONVENTIONS §5 “A moment opens”; ADR 0080)', () => {
  it('names the files from the list’s count alone: documents when every one is a PDF, else files; nothing with none', () => {
    expect(momentFilesWords(moment({ fileCount: 0 }))).toBeNull();
    expect(momentFilesWords(moment({ fileCount: 1, onlyPdf: true }))).toBe('1 document');
    expect(momentFilesWords(moment({ fileCount: 2, onlyPdf: true }))).toBe('2 documents');
    expect(momentFilesWords(moment({ fileCount: 1 }))).toBe('1 file');
    expect(momentFilesWords(moment({ fileCount: 3 }))).toBe('3 files');
  });

  it('reads the rule, the day, who nominated and the files, leaving out what isn’t there', () => {
    expect(momentOpenLabel(moment({ fileCount: 2 }), '21 Dec', false)).toBe('Helped a colleague, 21 Dec, nominated by Mei, 2 files');
    expect(momentOpenLabel(moment(), '21 Dec', false)).toBe('Helped a colleague, 21 Dec, nominated by Mei');
    expect(momentOpenLabel(moment({ selfRequested: true, suggestedByName: null }), '21 Dec', true)).toBe('Helped a colleague, 21 Dec, your nomination');
  });
});
