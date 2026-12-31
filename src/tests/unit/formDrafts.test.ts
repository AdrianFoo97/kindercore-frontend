import { describe, it, expect, vi, afterEach } from 'vitest';
import { draftKey, dropDraft, keepDraft, readDraft } from '../../utils/formDrafts.js';

// The one store of half-written staff forms (ADR 0091; staff-form-drafts.md BR-DRAFT-3, 4, 9, 11): in the app's memory
// only, one draft per person, staff page, form and record, and an edit's draft tied to the record as it was. Pure
// functions, so no React here; the pages' use of it is in staffReportForms.test and personalTasksPage.test.

const mei = { userId: 'u-mei', staffId: 't-mei', form: 'purchase', recordId: 'pr-1' };
const keys: string[] = [];
const key = (k: typeof mei) => { const made = draftKey(k); keys.push(made); return made; };
afterEach(() => { for (const k of keys.splice(0)) dropDraft(k); vi.restoreAllMocks(); });

describe('Half-written staff forms — the draft store (ADR 0091)', () => {
  it('keeps one draft per person, staff page, form and record — another signed-in user, staff page, form or record never finds it (BR-DRAFT-3, 9)', () => {
    keepDraft(key(mei), { quantity: '3 boxes' }, 'v1');
    expect(readDraft(key(mei), 'v1')).toEqual({ value: { quantity: '3 boxes' } });
    const others = [
      { ...mei, userId: 'u-admin' }, // an admin signed in on this device, or in View Staff App
      { ...mei, staffId: 't-ali' },
      { ...mei, form: 'incident' },
      { ...mei, recordId: 'pr-2' },
      { ...mei, recordId: 'new' },
    ];
    for (const other of others) expect(readDraft(key(other), 'v1'), JSON.stringify(other)).toBeNull();
    dropDraft(key(mei));
    expect(readDraft(key(mei), 'v1')).toBeNull();
  });

  it('drops a draft whose record has moved on, saying it changed once — then nothing — and gives back one whose record is as it was (BR-DRAFT-11)', () => {
    keepDraft(key(mei), { quantity: '3 boxes' }, '2026-12-29T02:00:00.000Z');
    expect(readDraft(key(mei), '2026-12-29T02:00:00.000Z')).toEqual({ value: { quantity: '3 boxes' } });
    expect(readDraft(key(mei), '2026-12-30T09:00:00.000Z')).toEqual({ changed: true });
    expect(readDraft(key(mei), '2026-12-30T09:00:00.000Z'), 'said once: the draft is gone').toBeNull();
    expect(readDraft(key(mei), '2026-12-29T02:00:00.000Z'), 'not even under the old version').toBeNull();
  });

  it('keeps a picked photo as the very file picked, and never writes anything to the phone’s storage (BR-DRAFT-4)', () => {
    const local = vi.spyOn(Storage.prototype, 'setItem');
    const photo = new File(['x'], 'glue.jpg', { type: 'image/jpeg' });
    keepDraft(key({ ...mei, recordId: 'new' }), { item: 'Aisyah’s glue', photos: [photo] }, null);
    const back = readDraft<{ photos: File[] }>(key({ ...mei, recordId: 'new' }), null);
    expect(back && 'value' in back ? back.value.photos[0] : null).toBe(photo);
    expect(local).not.toHaveBeenCalled(); // neither localStorage nor sessionStorage
  });
});
