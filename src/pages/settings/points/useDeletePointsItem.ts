import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { deleteReward, deleteRule } from '../../../api/points.js';
import { useDeleteDialog } from '../../../components/common/DeleteDialog.js';
import { useToast } from '../../../components/common/Toast.js';
import { useOnScreen } from '../../../hooks/useOnScreen.js';
import { NOUN, deleteConsequence, itemsQuery, type PointsItemKind } from './pointsSettings.js';

const ABOUT = {
  rule: { entityType: 'Earning rule', remove: deleteRule, done: 'Rule deleted' },
  reward: { entityType: 'Reward', remove: deleteReward, done: 'Reward deleted' },
};

/**
 * Asks, then deletes an earning rule or a reward. The question says how often it was used and what stays (BR-PTS-215), so
 * the numbers are fetched first (`checking` is that item's id; one at a time); if they can't be, or the list was left
 * meanwhile, it isn't asked. If the delete fails the dialog stays open, to try again.
 */
export function useDeletePointsItem(kind: PointsItemKind): { checking: string | null; askDelete: (item: { id: string }) => Promise<void> } {
  const qc = useQueryClient();
  const { confirm } = useDeleteDialog();
  const { showToast } = useToast();
  const { entityType, remove, done } = ABOUT[kind];
  const noun = NOUN[kind].one;
  const [checking, setChecking] = useState<string | null>(null);
  const onScreen = useOnScreen();
  const refresh = () => void qc.invalidateQueries({ queryKey: [itemsQuery(kind).queryKey[0]] });
  const askDelete = async ({ id }: { id: string }) => {
    if (checking) return;
    setChecking(id);
    // Not through the list's query: a switch pressed meanwhile stops that one, which then answers with the older numbers.
    const items = await itemsQuery(kind).queryFn().catch(() => null);
    if (!onScreen.current) return;
    setChecking(null);
    if (!items) { showToast(`Couldn’t check the ${noun}. Try again.`, 'error'); return; }
    const item = items.find(i => i.id === id);
    if (!item) { refresh(); showToast(`This ${noun} was deleted.`, 'error'); return; }
    await confirm({
      entityType, entityName: item.label, consequence: deleteConsequence(item),
      onConfirm: async () => {
        try {
          await remove(id);
        } catch (e) {
          showToast(`Couldn’t delete the ${noun}.`, 'error');
          throw e;
        }
        refresh();
        showToast(done);
      },
    });
  };
  return { checking, askDelete };
}
