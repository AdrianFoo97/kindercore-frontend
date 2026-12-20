import { apiFetch } from './client.js';
import type { CoreValue, Settings } from '../types/index.js';

export function fetchSettings() {
  return apiFetch<Settings>('/api/settings');
}

export function patchSetting(key: string, value: string | number | boolean | null | string[] | Record<string, unknown>[]) {
  return apiFetch<{ key: string; value: unknown }>(`/api/settings/${key}`, {
    method: 'PATCH',
    body: JSON.stringify({ value }),
  });
}

/** Save the company's core values as one list. `before`: the list as it was loaded — refused (409) if it changed since. */
export function saveCoreValues(values: { id?: string; name: string }[], before: CoreValue[]) {
  return apiFetch<{ key: string; value: CoreValue[] }>('/api/settings/company_core_values', {
    method: 'PUT',
    body: JSON.stringify({ values, before }),
  });
}
