import { apiFetch } from './client.js';
import type { CoreValue, Settings } from '../types/index.js';

export function fetchSettings() {
  return apiFetch<Settings>('/api/settings');
}

export function patchSetting(key: string, value: string | number | boolean | null | string[] | Record<string, unknown>[] | Record<string, unknown>) {
  return apiFetch<{ key: string; value: unknown }>(`/api/settings/${key}`, {
    method: 'PATCH',
    body: JSON.stringify({ value }),
  });
}

/** A removed core value that earning rules still use, and how many (the 409 CORE_VALUES_IN_USE reply's `inUse`). */
export type CoreValueInUse = CoreValue & { rules: number };

/**
 * Save the company's core values as one list. A value's `icon` left out keeps its own (a new value: the heart); one outside
 * the set is refused (400). `before`: the list as it was loaded, icons included — refused (409) if it changed since.
 * `takeOffRules`: removed values the admin agreed to take off the rules that use them — refused (409) without it.
 */
export function saveCoreValues(values: { id?: string; name: string; icon?: string; nameZh?: string | null }[], before: CoreValue[], takeOffRules: string[]) {
  return apiFetch<{ key: string; value: CoreValue[] }>('/api/settings/company_core_values', {
    method: 'PUT',
    body: JSON.stringify({ values, before, takeOffRules }),
  });
}
