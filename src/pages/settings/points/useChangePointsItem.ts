import { useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { updateReward, updateRule, type PointsRewardItem } from '../../../api/points.js';
import { ApiError } from '../../../api/client.js';
import { useToast } from '../../../components/common/Toast.js';
import { NOUN, itemsQuery, type PointsItem, type PointsItemKind } from './pointsSettings.js';

/** The one thing a row changes by itself. */
export type RowChange = { active: boolean } | { stock: PointsRewardItem['stock'] };

/**
 * Change one thing about a rule or a reward from its row (BR-PTS-210, 212): shown at once, only that field sent, and put
 * back if it can't be saved. One change at a time for each row: `busy` ones take no more until the reply.
 */
export function useChangePointsItem(kind: PointsItemKind) {
  const qc = useQueryClient();
  const { showToast } = useToast();
  const { queryKey } = itemsQuery(kind);
  const running = useRef(new Set<string>());
  const [busy, setBusy] = useState<ReadonlySet<string>>(new Set());
  const setRunning = (id: string, on: boolean) => {
    if (on) running.current.add(id); else running.current.delete(id);
    setBusy(new Set(running.current));
  };
  const put = (id: string, patch: Partial<PointsItem>) => qc.setQueryData<PointsItem[]>(queryKey, list =>
    list?.map(i => (i.id === id ? { ...i, ...patch } as PointsItem : i)));

  const change = async (item: PointsItem, patch: RowChange, words: { done?: string; failed: string }): Promise<void> => {
    if (running.current.has(item.id)) return;
    setRunning(item.id, true);
    // A refresh already on its way holds the old value and would undo this on screen.
    await qc.cancelQueries({ queryKey, exact: true });
    put(item.id, patch);
    try {
      put(item.id, await (kind === 'rule' ? updateRule(item.id, patch as { active: boolean }) : updateReward(item.id, patch)));
      if (words.done) showToast(words.done);
    } catch (e) {
      const before = Object.fromEntries(Object.keys(patch).map(key => [key, item[key as keyof PointsItem]]));
      put(item.id, before);
      const gone = e instanceof ApiError && e.status === 404;
      showToast(gone ? `This ${NOUN[kind].one} was deleted.` : words.failed, 'error');
    } finally {
      setRunning(item.id, false);
      // This list and the one staff see. Saved or not: a refresh was stopped above, and a save that timed out may have
      // worked. Only after the last change, as a refresh would undo another that's still being saved.
      if (running.current.size === 0) void qc.invalidateQueries({ queryKey: [queryKey[0]] });
    }
  };
  return { busy, change };
}
