import { useQueryClient } from '@tanstack/react-query';
import { deleteReward, deleteRule } from '../../../api/points.js';
import { useDeleteDialog } from '../../../components/common/DeleteDialog.js';
import { useToast } from '../../../components/common/Toast.js';
import type { PointsItemKind } from './pointsSettings.js';

const ABOUT = {
  rule: { entityType: 'Earning rule', consequence: 'Points already granted for it stay.', remove: deleteRule, queryKey: ['points-rules'], done: 'Rule deleted', failed: 'Couldn’t delete the rule.' },
  reward: { entityType: 'Reward', consequence: 'Rewards already redeemed keep their name, cost and value.', remove: deleteReward, queryKey: ['points-rewards'], done: 'Reward deleted', failed: 'Couldn’t delete the reward.' },
};

/** Asks, then deletes an earning rule or a reward. If it fails the dialog stays open, to try again. */
export function useDeletePointsItem(kind: PointsItemKind): (item: { id: string; label: string }) => void {
  const qc = useQueryClient();
  const { confirm } = useDeleteDialog();
  const { showToast } = useToast();
  const { entityType, consequence, remove, queryKey, done, failed } = ABOUT[kind];
  return item => void confirm({
    entityType, entityName: item.label, consequence,
    onConfirm: async () => {
      try {
        await remove(item.id);
      } catch (e) {
        showToast(failed, 'error');
        throw e;
      }
      void qc.invalidateQueries({ queryKey });
      showToast(done);
    },
  });
}
