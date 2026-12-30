import { useEffect, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCartShopping } from '@fortawesome/free-solid-svg-icons';
import { fetchMyPurchaseRequests, requestPurchase, updatePurchaseRequest, refreshPurchaseLists } from '../../api/purchaseRequests.js';
import { TEACHER_CONTENT_TOP } from '../../components/common/TeacherTopBar.js';
import { useToast } from '../../components/common/Toast.js';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import PurchaseRequestFields, { TEACHER_PURCHASE_THEME } from './PurchaseRequestFields.js';
import { emptyPurchaseDraft, purchaseDraftProblem, purchaseDraftToInput, purchasePhotoProblem, shopLinkProblem, type PurchaseDraft } from './purchaseDisplay.js';
import RequestPhotosField from './RequestPhotosField.js';
import LoadingSpinner from '../../components/common/LoadingSpinner.js';
import { OwnAppOnly } from '../staffApp/OthersAppOnly.js';

// Teacher app → Request an Item (/teachers/:id/purchases/new), or edit one
// still waiting for approval (/teachers/:id/purchases/:requestId/edit). New
// requests go onto the supervisor's shopping list; "Requested by" and the
// submit time are recorded by the server. Photos (e.g. the exact product)
// can be added, and changed while the request waits for approval.

const C = { bg: '#f8fafc', textStrong: '#334155', muted: '#64748b', pAccent: '#7c3aed', pSoft: '#f5f3ff', pBorder: '#ddd6fe' };

/** Only in the person's own app — anyone else's (View Staff App) shows a view-only note instead: nothing is filed as the viewer. */
export default function TeacherRequestItemPage() {
  return <OwnAppOnly title="Request an Item" action="request or change items"><TeacherRequestItemPageOwn /></OwnAppOnly>;
}

function TeacherRequestItemPageOwn() {
  const { id, requestId } = useParams<{ id: string; requestId?: string }>();
  const editing = !!requestId;
  const navigate = useNavigate();
  const location = useLocation();
  const qc = useQueryClient();
  const { isMobile } = useIsMobile();
  const { showToast } = useToast();
  const [draft, setDraft] = useState<PurchaseDraft>(emptyPurchaseDraft);
  const [photos, setPhotos] = useState<File[]>([]);
  /** Editing: ids of the photos already on the request that are kept. */
  const [keptIds, setKeptIds] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  // Editing: start from the request as it stands (same query as the Requests list, so usually already cached).
  const { data: mine } = useQuery({ queryKey: ['my-purchase-requests'], queryFn: fetchMyPurchaseRequests, enabled: editing });
  const original = mine?.find(r => r.id === requestId);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    if (!original || loaded) return;
    setKeptIds((original.photos ?? []).map(p => p.id));
    setDraft({ buyer: original.buyer, item: original.item, quantity: original.quantity, purpose: original.purpose, note: original.note ?? '', link: original.link ?? '' });
    setLoaded(true);
  }, [original, loaded]);
  const locked = editing && !!original && original.status !== 'REQUESTED';
  // A wrong shop link is said under the field as it's typed; Send waits until it's fixed (or cleared).
  const linkWrong = !!shopLinkProblem(draft.link);

  const goBack = () => {
    // Opened from the Requests list — go back to it; a cold deep link lands on the list.
    if (location.key !== 'default') navigate(-1);
    else navigate(`/teachers/${id}/purchases`, { replace: true });
  };

  const submit = async () => {
    const p = purchaseDraftProblem(draft) ?? purchasePhotoProblem(photos);
    setProblem(p);
    if (p || submitting || locked) return;
    setSubmitting(true);
    try {
      if (editing) {
        const photosChanged = photos.length > 0 || keptIds.length !== (original?.photos?.length ?? 0);
        await updatePurchaseRequest(requestId!, purchaseDraftToInput(draft), photosChanged ? { keep: keptIds, add: photos } : undefined);
      }
      else await requestPurchase(purchaseDraftToInput(draft), photos);
      refreshPurchaseLists(qc);
      showToast(editing ? 'Request updated' : 'Request sent', 'success');
      goBack();
    } catch (e: any) {
      showToast(e?.message ?? 'Could not send that — please try again.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div style={{
      paddingTop: isMobile ? TEACHER_CONTENT_TOP : 28, paddingRight: isMobile ? 16 : 32,
      paddingBottom: 40, paddingLeft: isMobile ? 16 : 32, minHeight: '100vh',
      fontFamily: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif', color: C.textStrong, background: C.bg,
    }}>
      <div style={{ maxWidth: isMobile ? 640 : 520, margin: '0 auto' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 6 }}>
          <div style={{
            width: 42, height: 42, borderRadius: 13, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center',
            background: C.pSoft, color: C.pAccent, fontSize: 17, border: `1px solid ${C.pBorder}`,
          }}>
            <FontAwesomeIcon icon={faCartShopping} />
          </div>
          <h1 style={{ margin: 0, fontSize: 19, fontWeight: 800, letterSpacing: '-0.01em' }}>{editing ? 'Edit Request' : 'Request an Item'}</h1>
        </div>
        <p style={{ margin: '0 0 20px', fontSize: 13.5, color: C.muted, lineHeight: 1.55 }}>
          {editing
            ? 'You can change it until your supervisor approves it.'
            : 'It goes on the shopping list for your supervisor to approve. You can still edit or withdraw it until it’s approved.'}
        </p>

        {editing && !original ? (
          <div style={{ fontSize: 13.5, color: C.muted }}>{mine ? 'This request isn’t available any more.' : <LoadingSpinner inline />}</div>
        ) : locked ? (
          <div role="alert" style={{ padding: 14, borderRadius: 12, background: '#eef2ff', color: '#4338ca', fontSize: 13.5, fontWeight: 600, lineHeight: 1.5 }}>
            It’s already been approved, so it can’t be changed. Ask your supervisor if something needs to change.
          </div>
        ) : (
          <>
            <PurchaseRequestFields value={draft} onChange={d => { setDraft(d); if (problem) setProblem(null); }}
              theme={TEACHER_PURCHASE_THEME} disabled={submitting} />

            <div style={{ marginTop: 16 }}>
              <span style={{ display: 'block', fontSize: 13, fontWeight: 700, color: C.textStrong, marginBottom: 6 }}>
                Photos <span style={{ fontWeight: 500, color: C.muted }}>(optional)</span>
              </span>
              <RequestPhotosField requestId={editing ? original?.id : undefined}
                kept={(original?.photos ?? []).filter(p => keptIds.includes(p.id))}
                onRemoveKept={id => setKeptIds(ids => ids.filter(x => x !== id))}
                added={photos} onAdded={setPhotos} disabled={submitting}
                theme={{ accent: C.pAccent, muted: C.muted, border: '#e2e8f0' }} />
            </div>

            {problem && <div role="alert" style={{ marginTop: 14, fontSize: 13, fontWeight: 700, color: '#b91c1c' }}>{problem}</div>}

            <button type="button" onClick={submit} disabled={submitting || linkWrong} style={{
              display: 'flex', alignItems: 'center', justifyContent: 'center', width: '100%', marginTop: 20, padding: 14,
              border: 'none', borderRadius: 12, background: C.pAccent, color: '#fff', fontSize: 15, fontWeight: 700,
              fontFamily: 'inherit', cursor: submitting || linkWrong ? 'default' : 'pointer', opacity: submitting ? 0.6 : linkWrong ? 0.5 : 1,
            }}>
              {submitting ? 'Saving…' : editing ? 'Save Changes' : 'Send Request'}
            </button>
          </>
        )}
      </div>
    </div>
  );
}
