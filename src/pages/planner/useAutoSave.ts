import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ScheduleBlock } from '../../types/index.js';
import type { TimetableStatus } from '../../api/planner.js';
import { snapshotKey, snapshotOf } from './undoHistory.js';
import { takeLoaded, writeSynced } from './openTimetable.js';

// Operations Planner → auto-save. A moment after any change the week is saved
// as a DRAFT: over the open draft; as a new draft when nothing is open yet; and
// — so the live timetable never changes by itself — as a new "(draft)" copy
// when the open one is the published timetable. Publishing is a separate,
// deliberate step (the Publish button).

/** Wait this long after the last change before saving (changes in a burst save once). */
export const AUTOSAVE_DELAY_MS = 1500;

export type SaveState = 'idle' | 'saving' | 'saved' | 'error';

/** The name a draft gets when the first change creates it — rename it from File. */
export function draftName(now: Date = new Date()): string {
  return `Draft · ${now.toLocaleDateString('en-MY', { day: 'numeric', month: 'short' })}, ${now.toLocaleTimeString('en-MY', { hour: 'numeric', minute: '2-digit' })}`;
}

/** Where a change is saved: over the open draft, or as a new draft (nothing open / the open one is published). */
export function saveTarget(open: { id: string; name: string } | null, status: TimetableStatus | null, now: Date = new Date()): { name: string; id?: string } {
  if (!open) return { name: draftName(now) };
  // The live (or a past) timetable never changes by itself — changes become a new draft. A scheduled one isn't live yet: save over it.
  if (status === 'published' || status === 'past') return { name: `${open.name} (draft)` };
  return { name: open.name, id: open.id };
}

interface Options {
  branchId: string | null;
  /** True once the week and which timetable is open are known — before that nothing is saved. */
  ready: boolean;
  blocks: ScheduleBlock[];
  open: { id: string; name: string } | null;
  status: TimetableStatus | null;
  save: (name: string, id?: string) => Promise<{ id: string; name: string } | null>;
  /** A new draft was made (nothing was open, or the published one was being changed) — open it. */
  onNewDraft: (t: { id: string; name: string }, fromPublished: boolean) => void;
}

export function useAutoSave(o: Options) {
  const [state, setState] = useState<SaveState>('idle');
  const key = useMemo(() => snapshotKey(snapshotOf(o.blocks)), [o.blocks]);
  /** The week as last saved (null = take the next one we see as the starting point). */
  const baseline = useRef<string | null>(null);
  const latest = useRef(o);
  latest.current = o;
  const inFlight = useRef<Promise<boolean> | null>(null);

  const saveNow = useCallback(async (): Promise<boolean> => {
    if (inFlight.current) await inFlight.current; // one save at a time
    const run = (async () => {
      const { blocks, open, status, save, onNewDraft, branchId } = latest.current;
      const k = snapshotKey(snapshotOf(blocks));
      if (k === baseline.current) return true;
      if (!open && blocks.length === 0) { baseline.current = k; return true; } // nothing to keep yet
      setState('saving');
      const target = saveTarget(open, status);
      const r = await save(target.name, target.id);
      if (!r) { setState('error'); return false; }
      baseline.current = k;
      writeSynced(branchId, { id: r.id, key: k }); // the working copy is now exactly this saved timetable
      if (!target.id) onNewDraft({ id: r.id, name: r.name }, status === 'published' || status === 'past');
      setState('saved');
      return true;
    })();
    inFlight.current = run;
    try { return await run; } finally { if (inFlight.current === run) inFlight.current = null; }
  }, []);

  // Declared before the baseline effect, so on a branch change the reset runs first and the new branch's
  // week becomes the baseline (never the other way round).
  useEffect(() => { baseline.current = null; setState('idle'); }, [o.branchId]);
  useEffect(() => {
    if (!o.ready) return;
    if (baseline.current === null) {
      baseline.current = key;
      // Just loaded from a saved timetable → the working copy is exactly that timetable.
      const loaded = takeLoaded(o.branchId);
      if (loaded && loaded === o.open?.id) writeSynced(o.branchId, { id: loaded, key });
      return;
    }
    if (key === baseline.current) return;
    const t = setTimeout(() => { void saveNow(); }, AUTOSAVE_DELAY_MS);
    return () => clearTimeout(t);
  }, [key, o.ready, saveNow]);
  // Leaving the editor (or the page) never drops a change still waiting for its save — it's saved now, not cancelled.
  useEffect(() => {
    const flush = () => {
      const k = snapshotKey(snapshotOf(latest.current.blocks));
      if (baseline.current !== null && k !== baseline.current) void saveNow();
    };
    window.addEventListener('pagehide', flush);
    return () => { window.removeEventListener('pagehide', flush); flush(); };
  }, [saveNow]);

  return {
    state,
    /** Changes not saved yet. */
    dirty: baseline.current !== null && key !== baseline.current,
    /** Save any change right away (Ctrl+S, before publishing). */
    saveNow,
    /** A different timetable was just opened / started — its week is the new starting point, not a change. */
    rebaseline: () => { baseline.current = null; setState('idle'); },
    /** Start from exactly these blocks (just loaded / just cleared) — never "whatever changes next". Returns their key. */
    startFrom: (blocks: ScheduleBlock[]): string => { const k = snapshotKey(snapshotOf(blocks)); baseline.current = k; setState('idle'); return k; },
  };
}
