import { useRef, useState } from 'react';
import { useMutation, useQueryClient, type QueryKey } from '@tanstack/react-query';
import { useToast } from '../../../components/common/Toast.js';
import { dropped, moved } from '../../../utils/listOrder.js';

// Reordering an ordered settings list saved item by item (UI-CONVENTIONS §5) — drag a handle onto another row, the arrow
// keys on the handle, or ↑ / ↓ buttons on a phone. The new order shows at once (optimistic), is saved as the whole list,
// and goes back with a toast if the save fails (e.g. the list changed meanwhile). Screen readers hear where it went.

export function useListReorder<T extends { id: string; name: string }, D>({ queryKey, items, withOrder, save, refresh }: {
  queryKey: QueryKey;
  /** The list as shown, in order. */
  items: T[];
  /** The cached data with the list in this order (the cache may hold more than the list). */
  withOrder: (data: D, next: T[]) => D;
  /** Saves the order (ids, first to last). */
  save: (orderedIds: string[]) => Promise<unknown>;
  /** Refreshes from the server afterwards, either way. */
  refresh: () => Promise<unknown>;
}) {
  const qc = useQueryClient();
  const { showToast } = useToast();
  const [announce, setAnnounce] = useState('');
  const dragId = useRef<string | null>(null);

  const reorder = useMutation({
    mutationFn: (next: T[]) => save(next.map(i => i.id)),
    onMutate: async next => {
      await qc.cancelQueries({ queryKey });
      const before = qc.getQueryData<D>(queryKey);
      if (before !== undefined) qc.setQueryData(queryKey, withOrder(before, next));
      return { before };
    },
    onError: (_e, _next, ctx) => {
      if (ctx?.before !== undefined) qc.setQueryData(queryKey, ctx.before);
      showToast('Couldn’t save the order.', 'error');
    },
    onSettled: () => refresh(),
  });

  const moveTo = (next: T[] | null, id: string) => {
    if (!next) return;
    reorder.mutate(next);
    const at = next.findIndex(i => i.id === id);
    setAnnounce(`${next[at].name} moved to ${at + 1} of ${next.length}`);
  };

  return {
    /** For the live region (SR only). */
    announce,
    /** Up (-1) or down (1) one place. */
    moveBy: (id: string, by: -1 | 1) => moveTo(moved(items, id, by), id),
    /** On the drag handle. */
    startDrag: (id: string) => { dragId.current = id; },
    /** On each row: a dragged handle dropped here takes this row's place. */
    dropTarget: (id: string) => ({
      onDragOver: (e: React.DragEvent) => { if (dragId.current) e.preventDefault(); },
      onDrop: () => {
        if (dragId.current) moveTo(dropped(items, dragId.current, id), dragId.current);
        dragId.current = null;
      },
    }),
  };
}
