import { apiFetch } from './client.js';

export interface SopCategory {
  id: string;
  name: string;
  color: string;
  displayOrder: number;
  /** Guide managers and admins only (ADR 0076): open to every position, now and later. */
  allPositions?: boolean;
  /** Guide managers and admins only: the positions that may see it, in the Settings → Positions order. */
  positionIds?: string[];
  deletedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

/** A position for the "Who can see it" picker — names and department only, never pay. */
export interface CategoryPosition { positionId: string; name: string; departmentId: string | null; departmentName: string | null }

export const SOP_CATEGORIES_KEY = ['sop-categories'] as const;
export const SOP_CATEGORY_POSITIONS_KEY = ['sop-category-positions'] as const;

// Swatch choices offered when creating/editing a category, mirroring the
// backend's default cycle (kept in sync manually — small, stable list).
export const CATEGORY_COLOR_PALETTE = ['#5a67d8', '#0d9488', '#b45309', '#be185d', '#0369a1', '#7c3aed', '#059669', '#dc2626'];

/** The categories the reader may see; a guide manager gets every one, with who sees it. */
export function fetchCategories() {
  return apiFetch<SopCategory[]>('/api/sop-categories');
}

export function fetchCategoryPositions() {
  return apiFetch<CategoryPosition[]>('/api/sop-categories/positions');
}

/** What the category pop-up saves. */
export interface SopCategoryDraft { name: string; color: string; allPositions: boolean; positionIds: string[] }

export function createCategory(draft: SopCategoryDraft) {
  return apiFetch<SopCategory>('/api/sop-categories', { method: 'POST', body: JSON.stringify(draft) });
}

export function updateCategory(id: string, payload: Partial<SopCategoryDraft>) {
  return apiFetch<SopCategory>(`/api/sop-categories/${id}`, { method: 'PATCH', body: JSON.stringify(payload) });
}

export function deleteCategory(id: string) {
  return apiFetch<{ ok: true }>(`/api/sop-categories/${id}`, { method: 'DELETE' });
}

export function reorderCategories(orderedIds: string[]) {
  return apiFetch<{ ok: true }>('/api/sop-categories/reorder', {
    method: 'POST',
    body: JSON.stringify({ orderedIds }),
  });
}
