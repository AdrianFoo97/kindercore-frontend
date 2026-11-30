import { describe, it, expect, beforeEach } from 'vitest';
import { LOADED_MARK_MS, inSyncWith, markLoaded, peekLoaded, readOpenTimetable, readSynced, takeLoaded, workingCopyIs, writeOpenTimetable, writeSynced } from '../../pages/planner/openTimetable';

// Planner → what this browser remembers about the working copy: which timetable is
// open, whether the working copy is exactly what was saved into / loaded from it, and
// "just loaded" (so the editor accepts the timetable it was sent to).

beforeEach(() => localStorage.clear());

describe('Planner — what the browser remembers about the working copy', () => {
  it('a timetable just loaded can be checked any number of times, and is used up only once taken', () => {
    expect(peekLoaded('a')).toBeNull();
    markLoaded('a', 'd1');
    expect(peekLoaded('a')).toBe('d1');
    expect(peekLoaded('a')).toBe('d1'); // looking doesn't use it up
    expect(peekLoaded('b')).toBeNull(); // per branch
    expect(takeLoaded('a')).toBe('d1');
    expect([peekLoaded('a'), takeLoaded('a')]).toEqual([null, null]);
    expect([peekLoaded(null), takeLoaded(null)]).toEqual([null, null]);
  });

  it('in step only when the record is for that timetable AND the working copy is exactly what was recorded', () => {
    writeSynced('a', { id: 'd1', key: 'K1' });
    expect(inSyncWith('a', 'd1', 'K1')).toBe(true);
    expect(inSyncWith('a', 'd1', 'K2')).toBe(false); // the working copy changed since (here or in another browser)
    expect(inSyncWith('a', 'd2', 'K1')).toBe(false); // another timetable
    expect(inSyncWith('a', undefined, 'K1')).toBe(false); // nothing open
    expect(inSyncWith('b', 'd1', 'K1')).toBe(false); // another branch
    writeSynced('a', null);
    expect(inSyncWith('a', 'd1', 'K1')).toBe(false);
  });

  it('loading a timetable forgets the old in-step record until the editor records the new one', () => {
    writeSynced('a', { id: 'd1', key: 'K1' });
    markLoaded('a', 'd2');
    expect(readSynced('a')).toBeNull();
  });

  it('a just-loaded mark counts for 2 minutes only — an older one (e.g. a tab closed before the editor opened), one from the future or a damaged one counts as none', () => {
    const at = 1_000_000;
    markLoaded('a', 'd1', at);
    expect(JSON.parse(localStorage.getItem('kc-planner-loaded:a')!)).toEqual({ id: 'd1', at });
    expect(peekLoaded('a', at + LOADED_MARK_MS)).toBe('d1'); // still fresh at exactly 2 minutes
    expect(peekLoaded('a', at + LOADED_MARK_MS + 1)).toBeNull(); // stale
    expect(peekLoaded('a', at - 1)).toBeNull(); // from the future (clock changed)
    // Taking a stale mark gives nothing — and still clears it
    expect(takeLoaded('a', at + LOADED_MARK_MS + 1)).toBeNull();
    expect(localStorage.getItem('kc-planner-loaded:a')).toBeNull();
    // The old bare-id format, or anything damaged, counts as none and is cleared when taken
    for (const raw of ['d1', '{"id":"d1"}', '{"id":7,"at":1}', '{oops']) {
      localStorage.setItem('kc-planner-loaded:a', raw);
      expect(peekLoaded('a', at), raw).toBeNull();
      expect(takeLoaded('a', at), raw).toBeNull();
      expect(localStorage.getItem('kc-planner-loaded:a'), raw).toBeNull();
    }
  });

  it('the editor treats the working copy as a timetable only right after it was opened, or when it’s exactly as saved to it', () => {
    const at = 1_000_000;
    // A fresh mark for that timetable
    markLoaded('a', 'd1', at);
    expect(workingCopyIs('a', 'd1', 'ANY', at + 1000)).toBe(true);
    expect(workingCopyIs('a', 'd2', 'ANY', at + 1000)).toBe(false); // marked for another timetable
    // A stale mark doesn't count
    expect(workingCopyIs('a', 'd1', 'ANY', at + LOADED_MARK_MS + 1)).toBe(false);
    // In step with it (no mark needed)
    localStorage.clear();
    writeSynced('a', { id: 'd1', key: 'K1' });
    expect(workingCopyIs('a', 'd1', 'K1', at)).toBe(true);
    // Neither: the working copy changed since, or another branch
    expect(workingCopyIs('a', 'd1', 'K2', at)).toBe(false);
    expect(workingCopyIs('b', 'd1', 'K1', at)).toBe(false);
    expect(workingCopyIs(null, 'd1', 'K1', at)).toBe(false);
  });

  it('ignores anything damaged or missing rather than trusting it', () => {
    localStorage.setItem('kc-planner-synced:a', '{not json');
    localStorage.setItem('kc-planner-open:a', JSON.stringify({ id: 7 }));
    expect([readSynced('a'), readOpenTimetable('a')]).toEqual([null, null]);
    writeOpenTimetable('a', { id: 'd1', name: 'Term 1' });
    expect(readOpenTimetable('a')).toEqual({ id: 'd1', name: 'Term 1' });
  });
});
