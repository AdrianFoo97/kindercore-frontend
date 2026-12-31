import { useEffect, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { faLock } from '@fortawesome/free-solid-svg-icons';
import {
  fetchMyPurchaseRequests, requestPurchase, updatePurchaseRequest, refreshPurchaseLists, type PurchaseRequest,
} from '../../api/purchaseRequests.js';
import { wasRefused } from '../../api/client.js';
import { useToast } from '../../components/common/Toast.js';
import { OptionalMark, SEND_FAILED, StaffSendArea, useStaffFormLook } from '../../components/common/staffForm.js';
import { StaffStateCard, StaffStatePill } from '../../components/common/StaffStateCard.js';
import { STAFF } from '../../components/common/staffTheme.js';
import StaffNoteBand from '../../components/common/StaffNoteBand.js';
import { useIsWide } from '../../hooks/useIsWide.js';
import { useFailedLoad } from '../../hooks/useFailedLoad.js';
import { useWarnOnUnload } from '../../hooks/useWarnOnUnload.js';
import { DRAFT_CHANGED, useKeptDraft } from '../../hooks/useKeptDraft.js';
import { dropDraft, keptValue, myDraftKey, readDraft } from '../../utils/formDrafts.js';
import PurchaseRequestFields, { TEACHER_PURCHASE_THEME } from './PurchaseRequestFields.js';
import { emptyPurchaseDraft, purchaseDraftProblem, purchaseDraftToInput, purchasePhotoProblem, shopLinkProblem, type PurchaseDraft } from './purchaseDisplay.js';
import RequestPhotosField from './RequestPhotosField.js';
import LoadingSpinner from '../../components/common/LoadingSpinner.js';
import { RewardsFrame } from '../rewards/rewardsUi.js';
import { OwnAppOnly } from '../staffApp/OthersAppOnly.js';

// Teacher app → Request an item (/teachers/:id/purchases/new), or edit one still waiting for approval
// (/teachers/:id/purchases/:requestId/edit) — SPEC-forms §3. New requests go onto the supervisor's shopping list;
// "Requested by" and the submit time are recorded by the server. Photos (e.g. the exact product) can be added, and
// changed while the request waits for approval. Send stays off until the request is complete, saying what's next above
// it; a failed send says why there, keeping everything.

/** The reason above Send when only the shop link stops it (the link's own words are already under the field). */
const FIX_LINK = 'Fix the shop link, or clear it.';
const PHOTOS_LABEL = 'request-photos-label';

/** Only in the person's own app — anyone else's (View Staff App) shows a view-only note instead: nothing is filed as the viewer. */
export default function TeacherRequestItemPage() {
  return <OwnAppOnly title="Request an item" action="request or change items"><TeacherRequestItemPageOwn /></OwnAppOnly>;
}

const draftOf = (r: PurchaseRequest): PurchaseDraft =>
  ({ buyer: r.buyer, item: r.item, quantity: r.quantity, purpose: r.purpose, note: r.note ?? '', link: r.link ?? '' });

const sameDraft = (a: PurchaseDraft, b: PurchaseDraft) =>
  a.buyer === b.buyer && a.item === b.item && a.quantity === b.quantity && a.purpose === b.purpose && a.note === b.note && a.link === b.link;

/** What a half-written request keeps in memory until a reload (ADR 0091): the words, the photos picked and, editing, the photos kept. */
interface KeptRequest { draft: PurchaseDraft; photos: File[]; keptIds: string[] }

const LOCKED = 'This request has been approved, so it can’t be changed. Ask your supervisor if something needs to change.';
const LOCKED_DRAFT_DROPPED = 'This request has been approved, so it can’t be changed and your changes weren’t kept. Ask your supervisor if something needs to change.';

function TeacherRequestItemPageOwn() {
  const { id, requestId } = useParams<{ id: string; requestId?: string }>();
  const editing = !!requestId;
  const navigate = useNavigate();
  const location = useLocation();
  const qc = useQueryClient();
  const wide = useIsWide();
  const look = useStaffFormLook();
  const { showToast } = useToast();
  const draftKey = myDraftKey(id!, 'purchase', requestId ?? 'new');
  // A new request comes back as it was left; an edit reads its draft when it copies the request in (below).
  const [restored] = useState(() => (editing ? undefined : keptValue(readDraft<KeptRequest>(draftKey, null))));
  const [draft, setDraft] = useState<PurchaseDraft>(() => restored?.draft ?? emptyPurchaseDraft());
  const [photos, setPhotos] = useState<File[]>(() => restored?.photos ?? []);
  /** Editing: ids of the photos already on the request that are kept. */
  const [keptIds, setKeptIds] = useState<string[]>([]);
  /** Editing: a kept draft was dropped because the request changed meanwhile (BR-DRAFT-7, 11) — said once, on this opening. */
  const [draftDropped, setDraftDropped] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);

  // Editing: start from the request as it stands now — always read afresh on opening (same query as the Requests list),
  // since a kept draft is checked against it: a cached copy could be older than a change made meanwhile.
  const mineQuery = useQuery({ queryKey: ['my-purchase-requests'], queryFn: fetchMyPurchaseRequests, enabled: editing, refetchOnMount: 'always' });
  const { data: mine } = mineQuery;
  const load = useFailedLoad(mineQuery);
  const original = mine?.find(r => r.id === requestId);
  const [openedAt] = useState(() => Date.now());
  // Read afresh since opening — or that read failed: then it opens from the copy already here (as the notice and guide
  // forms do), never a spinner that doesn't end.
  const fresh = mineQuery.dataUpdatedAt >= openedAt || mineQuery.isError;
  const [loaded, setLoaded] = useState(false);
  /** Editing: the request's version the form copied in — what its draft is kept against. */
  const [loadedVersion, setLoadedVersion] = useState<string | null>(null);
  useEffect(() => {
    if (!original || loaded || !fresh) return;
    const read = readDraft<KeptRequest>(draftKey, original.updatedAt);
    // A request no longer waiting for approval can't be edited: its draft is dropped, and the lock band says so.
    const back = original.status === 'REQUESTED' ? keptValue(read) : undefined;
    if (read && !back) dropDraft(draftKey);
    setDraftDropped(!!read && !back);
    setKeptIds(back?.keptIds ?? (original.photos ?? []).map(p => p.id));
    setPhotos(back?.photos ?? []);
    setDraft(back?.draft ?? draftOf(original));
    setLoadedVersion(original.updatedAt);
    setLoaded(true);
  }, [original, loaded, fresh, draftKey]);
  const locked = editing && !!original && original.status !== 'REQUESTED';

  // Anything typed, picked or attached — while editing, anything changed from the request as it stands.
  const changed = editing
    ? loaded && !!original && (!sameDraft(draft, draftOf(original)) || photos.length > 0 || keptIds.length !== (original.photos?.length ?? 0))
    : !sameDraft(draft, emptyPurchaseDraft()) || photos.length > 0;
  // Kept while sending too: closing the tab mid-upload still asks. A saved request navigates away, which removes it.
  useWarnOnUnload(changed && !locked);
  const { settled } = useKeptDraft(draftKey, { draft, photos, keptIds } satisfies KeptRequest, changed && !locked, loadedVersion);

  const problem = purchaseDraftProblem(draft) ?? purchasePhotoProblem(photos);
  const linkWrong = shopLinkProblem(draft.link);
  const why = problem && problem === linkWrong ? FIX_LINK : problem;

  const goBack = () => {
    // Opened from the Requests list — go back to it; a cold deep link lands on the list.
    if (location.key !== 'default') navigate(-1);
    else navigate(`/teachers/${id}/purchases`, { replace: true });
  };
  const edit = <T,>(apply: (v: T) => void) => (v: T) => { apply(v); setFailed(null); };

  const submit = async () => {
    if (problem || submitting || locked) return;
    setSubmitting(true);
    setFailed(null);
    try {
      if (editing) {
        const photosChanged = photos.length > 0 || keptIds.length !== (original?.photos?.length ?? 0);
        await updatePurchaseRequest(requestId!, purchaseDraftToInput(draft), photosChanged ? { keep: keptIds, add: photos } : undefined);
      }
      else await requestPurchase(purchaseDraftToInput(draft), photos);
      settled();
      refreshPurchaseLists(qc);
      showToast(editing ? 'Changes saved' : 'Request sent', 'success');
      goBack();
    } catch (e) {
      setFailed(wasRefused(e) ? e.message : SEND_FAILED);
      setSubmitting(false);
    }
  };

  const title = editing ? 'Edit request' : 'Request an item';
  if (editing && (!original || !loaded)) {
    return (
      <RewardsFrame title={title}>
        {load.failed ? (
          <StaffStateCard tone="error" title="Couldn’t load your request.">
            <StaffStatePill busy={load.retrying} onClick={load.retry}>Retry</StaffStatePill>
          </StaffStateCard>
        ) : mine && fresh && !original ? (
          <StaffStateCard title="This request isn’t available any more.">
            <StaffStatePill onClick={goBack}>Back to requests</StaffStatePill>
          </StaffStateCard>
        ) : <LoadingSpinner delay={250} />}
      </RewardsFrame>
    );
  }
  if (locked) {
    return (
      <RewardsFrame title={title}>
        <StaffNoteBand icon={faLock} onPage>{draftDropped ? LOCKED_DRAFT_DROPPED : LOCKED}</StaffNoteBand>
        <StaffStatePill onClick={goBack}>Back to requests</StaffStatePill>
      </RewardsFrame>
    );
  }

  const photosField = (
    <div role="group" aria-labelledby={PHOTOS_LABEL}>
      <span id={PHOTOS_LABEL} style={look.label}>Photos<OptionalMark /></span>
      <RequestPhotosField requestId={editing ? original?.id : undefined}
        kept={(original?.photos ?? []).filter(p => keptIds.includes(p.id))}
        onRemoveKept={edit((photoId: string) => setKeptIds(ids => ids.filter(x => x !== photoId)))}
        added={photos} onAdded={edit(setPhotos)} disabled={submitting}
        theme={{ accent: STAFF.violet, muted: STAFF.dusk, border: STAFF.chevron }} />
    </div>
  );

  return (
    <RewardsFrame title={title} maxWidth={wide ? 960 : 640}>
      {draftDropped && <div style={{ marginBottom: 16 }}><StaffNoteBand onPage>{DRAFT_CHANGED}</StaffNoteBand></div>}
      <PurchaseRequestFields value={draft} onChange={edit(setDraft)}
        theme={TEACHER_PURCHASE_THEME} disabled={submitting} split={wide} photos={photosField} />
      <StaffSendArea why={why} failed={failed} sending={submitting}
        label={submitting ? (editing ? 'Saving…' : 'Sending…') : editing ? 'Save changes' : 'Send request'} onSend={submit} />
    </RewardsFrame>
  );
}
