import { describe, it, expect } from 'vitest';
import { isOwnRewardsView, isPreview, oldViewPath } from '../../pages/rewards/rewardsViewer';

// Whose points pages these are (points-rewards.md BR-PTS-33, 34; ADR 0037): the one rule the Rewards pages, the Leaderboard,
// the Ranking tab and the back chevron share. Your own pages are yours to act on and light the Ranking tab; anyone else's
// — and the Settings preview (?preview=1) — are view-only, light no tab and have a back chevron.

describe('Points pages — the Settings preview', () => {
  it('is the preview only when the address says preview=1', () => {
    expect(isPreview('?preview=1')).toBe(true);
    expect(isPreview('?from=settings&preview=1')).toBe(true);
    expect(isPreview('')).toBe(false);
    expect(isPreview('?preview=0')).toBe(false);
    expect(isPreview('?preview=true')).toBe(false);
    expect(isPreview('?preview')).toBe(false);
  });
});

describe('Points pages — whose they are', () => {
  it('counts the pages as your own when they are for the signed-in staff member and not the preview', () => {
    expect(isOwnRewardsView('t-me', 't-me', '')).toBe(true);
    expect(isOwnRewardsView('t-me', 't-me', '?preview=0')).toBe(true);
  });

  it('counts a colleague’s pages, and the preview of your own, as someone else’s', () => {
    expect(isOwnRewardsView('t-other', 't-me', '')).toBe(false);
    expect(isOwnRewardsView('t-me', 't-me', '?preview=1')).toBe(false);
  });

  it('never counts the pages as your own when it isn’t known whose they are or who is signed in — even when both are missing', () => {
    expect(isOwnRewardsView(undefined, 't-me', '')).toBe(false);
    expect(isOwnRewardsView('t-me', null, '')).toBe(false);
    expect(isOwnRewardsView('t-me', undefined, '')).toBe(false);
    expect(isOwnRewardsView(undefined, undefined, '')).toBe(false);
    expect(isOwnRewardsView('', '', '')).toBe(false);
  });
});

describe('Rewards — old links to a former tab (BR-PTS-136)', () => {
  it('sends an old ?view=past link to the Past rewards screen and an old ?view=history link to the Point history screen', () => {
    expect(oldViewPath('past')).toBe('past');
    expect(oldViewPath('history')).toBe('history');
  });

  it('keeps Rewards itself for no view in the address, an empty one, or anything it doesn’t know — the case must match too', () => {
    for (const raw of [null, '', 'all', 'catalog', 'Past', 'HISTORY', ' past', 'history ']) expect(oldViewPath(raw), String(raw)).toBeNull();
  });
});
