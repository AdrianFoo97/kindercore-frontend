import type { CoreValue } from '../types/index.js';

/** "Kindness · Respect": a line never starts with the dot. */
export const joinNames = (names: string[]): string => names.join('\u00A0· ');

/**
 * The stored core values, or null when they can't be read (plain names from before they had ids): never shown as empty.
 * A blank or missing Chinese name reads as null (ADR 0070).
 */
export function readCoreValues(stored: unknown): CoreValue[] | null {
  if (stored === undefined || stored === null) return [];
  const readable = Array.isArray(stored) && stored.every(v => typeof v?.id === 'string' && typeof v?.name === 'string');
  if (!readable) return null;
  return (stored as CoreValue[]).map(v => ({ ...v, nameZh: typeof v.nameZh === 'string' && v.nameZh.trim() ? v.nameZh : null }));
}
