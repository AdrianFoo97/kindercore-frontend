import { isCoreValueIcon } from '../constants/coreValueIcons.js';
import type { CoreValue } from '../types/index.js';
import { readCoreValues } from './coreValues.js';
import { nameKey } from './nameKey.js';

// The company's vision, missions and core values as Settings → Company reads and checks them (ADR 0070; UI-CONVENTIONS §5
// "Settings → Company"). The readers and limits mirror the server's companyProfile.logic.ts: old shapes (a plain vision
// string, a list of mission strings) read as the new. Over a limit is said in words, never cut to fit.

export const VISION_MAX = 1000;
export const MISSION_TEXT_MAX = 500;
export const MISSION_ZH_MAX = 500;
export const MISSION_TITLE_MAX = 40;
export const MISSIONS_MAX = 10;
export const CORE_VALUE_NAME_MAX = 191;

export interface Vision { text: string; zh: string | null }
export interface Mission { text: string; zh: string | null; title: string | null; icon: string | null }

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
/** Blank (or not text) is none. */
const textOrNull = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null);

/** The stored vision: an old plain string reads as `{ text, zh: null }`; anything unreadable as no vision. */
export function visionOf(raw: unknown): Vision {
  if (typeof raw === 'string') return { text: raw, zh: null };
  if (isObject(raw)) return { text: typeof raw.text === 'string' ? raw.text : '', zh: textOrNull(raw.zh) };
  return { text: '', zh: null };
}

/** One stored mission: an old plain string has no Chinese text, title or icon. Null when it can't be read. */
function missionOf(m: unknown): Mission | null {
  if (typeof m === 'string') return { text: m, zh: null, title: null, icon: null };
  if (!isObject(m) || typeof m.text !== 'string') return null;
  return { text: m.text, zh: textOrNull(m.zh), title: textOrNull(m.title), icon: isCoreValueIcon(m.icon) ? m.icon : null };
}

/** The stored missions in order; an item that can't be read is left out. */
export function missionsOf(raw: unknown): Mission[] {
  return Array.isArray(raw) ? raw.map(missionOf).filter((m): m is Mission => m !== null) : [];
}

/** Every mission's tile: one colour for all of them. */
export const MISSION_TILE = { background: '#eef2ff', color: '#5a67d8' } as const;
/** A mission with no icon shows its place, 1 to 10 (BR-CO-22), in a darker indigo: MISSION_TILE's is too light for a digit. */
export const MISSION_NUMBER_TILE = { background: MISSION_TILE.background, color: '#4c51bf' } as const;
/** The number a mission with no icon shows: its place among all the missions, from 1 (BR-CO-22). */
export const missionNumber = (index: number) => String(index + 1);

/** A core value's tile colours by its place in the list, cycling: nothing stored, so moving a value changes its colour. */
const VALUE_TILES = [
  { background: '#fdf2f8', color: '#be185d' }, // rose
  { background: '#eff6ff', color: '#1d4ed8' }, // sky
  { background: '#ecfdf5', color: '#047857' }, // emerald
  { background: '#f5f3ff', color: '#6d28d9' }, // violet
  { background: '#fffbeb', color: '#b45309' }, // amber
  { background: '#f0fdfa', color: '#0f766e' }, // teal
] as const;

export const valueTile = (index: number): { background: string; color: string } =>
  VALUE_TILES[((index % VALUE_TILES.length) + VALUE_TILES.length) % VALUE_TILES.length];

/** The grey of a value with no place: a removed value, or Other activities (as How to earn). */
const NO_PLACE_TILE = { background: '#f1f5f9', color: '#475569' } as const;

/** A value's tile colours: by its place in the company's list (valueTile), grey when it has none. */
export const valueColours = (v: { place?: number | null } | null): { background: string; color: string } =>
  (v?.place == null ? NO_PLACE_TILE : valueTile(v.place));

/** "Keep it to 191 characters. This has 204." — or null when it fits. Counted as the server counts: trimmed. */
export function lengthProblem(text: string, max: number): string | null {
  const n = text.trim().length;
  return n > max ? `Keep it to ${max.toLocaleString('en-MY')} characters. This has ${n.toLocaleString('en-MY')}.` : null;
}

/**
 * A core value's name already taken by another value, ignoring capitals and extra spaces — in English
 * ("“Kindness” is already a core value.") or in Chinese ("仁爱 is already a core value."). Null when it's free.
 */
export function takenNameProblem(name: string, others: CoreValue[], which: 'name' | 'nameZh'): string | null {
  const typed = name.trim();
  if (!typed) return null;
  // Said with the value's own spelling: typing "kindness" gives "“Kindness” is already a core value."
  const taken = others.find(v => nameKey(v[which] ?? '') === nameKey(typed))?.[which];
  if (!taken) return null;
  return which === 'name' ? `“${taken}” is already a core value.` : `${taken} is already a core value.`;
}

/** The list with one item moved from `from` to `to`. */
export function moved<T>(list: readonly T[], from: number, to: number): T[] {
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

/**
 * Whether the school has anything for staff to read on Our culture: a vision, a mission or a readable core value. Home's
 * Our culture tile is left out without (UI-CONVENTIONS §5 "Our culture").
 */
export function hasCulture(settings: Record<string, unknown>): boolean {
  return visionOf(settings.company_vision).text.trim() !== ''
    || missionsOf(settings.company_missions).length > 0
    || (readCoreValues(settings.company_core_values)?.length ?? 0) > 0;
}
