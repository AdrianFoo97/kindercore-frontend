import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { requestPurchase, refreshPurchaseLists } from '../../api/purchaseRequests.js';
import FormModal from '../../components/common/FormModal.js';
import { useToast } from '../../components/common/Toast.js';
import PurchaseRequestFields, { ADMIN_PURCHASE_THEME } from './PurchaseRequestFields.js';
import { emptyPurchaseDraft, purchaseDraftProblem, purchaseDraftToInput, type PurchaseDraft } from './purchaseDisplay.js';

// Shopping List → "Add item": the supervisor (or office) putting something on
// the list themselves. Same request as a teacher's, in their own name.

export default function AddItemModal({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient();
  const { showToast } = useToast();
  const [draft, setDraft] = useState<PurchaseDraft>(emptyPurchaseDraft);
  const [busy, setBusy] = useState(false);
  // Add stays off until the form is valid (app rule: never press-then-error); the reason shows in words. A field still
  // to fill in is the next step (grey); a wrong shop link is a mistake (red).
  const problem = purchaseDraftProblem(draft);
  const stillToFill = !draft.item.trim() || !draft.quantity.trim() || !draft.purpose.trim();

  const save = async () => {
    if (problem || busy) return;
    setBusy(true);
    try {
      await requestPurchase(purchaseDraftToInput(draft));
      refreshPurchaseLists(qc);
      showToast('Added to the list');
      onClose();
    } catch (e: any) {
      showToast(e?.message ?? 'Could not add that', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <FormModal title="Add to the shopping list" onClose={onClose}
      primary={{ label: busy ? 'Adding…' : 'Add', onClick: save, busy, disabled: !!problem, hint: problem ?? undefined }}
      problemText={stillToFill ? problem : null} problemTone={stillToFill ? 'info' : 'error'}>
      <PurchaseRequestFields value={draft} onChange={setDraft} theme={ADMIN_PURCHASE_THEME} disabled={busy} />
    </FormModal>
  );
}
