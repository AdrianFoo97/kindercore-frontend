import type { CoreValue } from '../types/index.js';

/** The stored core values, or null when they can't be read (plain names from before they had ids): never shown as empty. */
export function readCoreValues(stored: unknown): CoreValue[] | null {
  if (stored === undefined || stored === null) return [];
  const readable = Array.isArray(stored) && stored.every(v => typeof v?.id === 'string' && typeof v?.name === 'string');
  return readable ? stored as CoreValue[] : null;
}
