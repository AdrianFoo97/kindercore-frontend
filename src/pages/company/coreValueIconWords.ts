// The icon picker's caption when other values already have the icon (UI-CONVENTIONS §5 "Core value icons"). Allowed,
// never blocked (BR-PTS-274): this only says so.

/** "Integrity has this icon too." · "Integrity and Care have this icon too." · "Integrity and 2 others have this icon too." */
export function sharedIconLine(names: string[]): string | null {
  if (names.length === 0) return null;
  if (names.length === 1) return `${names[0]} has this icon too.`;
  if (names.length === 2) return `${names[0]} and ${names[1]} have this icon too.`;
  return `${names[0]} and ${names.length - 1} others have this icon too.`;
}
