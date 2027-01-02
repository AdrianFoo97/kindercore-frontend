// Initials avatar colours for the onboarding cards (students and staff).

const AVATAR_COLORS = [
  { bg: '#dbeafe', color: '#1e40af' },
  { bg: '#fce7f3', color: '#9d174d' },
  { bg: '#d1fae5', color: '#065f46' },
  { bg: '#ede9fe', color: '#5b21b6' },
  { bg: '#fef3c7', color: '#92400e' },
  { bg: '#ffedd5', color: '#9a3412' },
];

export function getAvatarColor(name: string) {
  const idx = name.charCodeAt(0) % AVATAR_COLORS.length;
  return AVATAR_COLORS[idx];
}

const BRACKETED = /\([^)]*\)|\[[^\]]*\]/g;
const STARTS_WITH_LETTER = /^\p{L}/u;
/** Malaysian name connectors — "son / daughter of" and "alias" — which aren't part of the person's own names. */
const CONNECTOR = /^(bin|binti|bte|bt|b\.|a\/l|a\/p|s\/o|d\/o|@)$/i;

/** A person's initials: the first letters of their first two names, in capitals. Skipped: words in brackets
 *  ("(demo)"), name connectors ("binti", "a/l", "@"), and any other word that doesn't start with a letter.
 *  "Aisyah binti Rahman" is AR, "Raj a/l Kumar" is RK. Falls back to the name's first character. */
export function getInitials(name: string) {
  const words = name.replace(BRACKETED, ' ').trim().split(/\s+/)
    .filter(w => !CONNECTOR.test(w) && STARTS_WITH_LETTER.test(w));
  const letters = words.slice(0, 2).map(w => w[0]).join('') || name.trim().charAt(0);
  return letters.toUpperCase();
}
