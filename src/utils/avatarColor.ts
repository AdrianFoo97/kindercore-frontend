// A person's avatar colour, the same wherever their initial appears (Home, the Leaderboard).

const AVATAR_PALETTE = [
  '#7c3aed', '#f59e0b', '#10b981', '#3b82f6', '#ec4899', '#6366f1',
  '#f43f5e', '#14b8a6', '#0ea5e9', '#f97316', '#06b6d4', '#d946ef',
];

/** The colour a staff record gets when nobody picked one — not a real choice, so it's replaced by the hashed one. */
const DEFAULT_STAFF_COLOR = '#94a3b8';

/** A stable palette colour from an id (a cheap string hash). */
function hashAvatarColor(id: string): string {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return AVATAR_PALETTE[h % AVATAR_PALETTE.length];
}

/** The person's own colour, or their hashed one when theirs is the unpicked default. */
export function staffAvatarColor(teacherId: string, color: string | null | undefined): string {
  return !color || color.toLowerCase() === DEFAULT_STAFF_COLOR ? hashAvatarColor(teacherId) : color;
}
