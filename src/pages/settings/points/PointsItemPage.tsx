import { useRef, type ReactNode } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faChevronLeft } from '@fortawesome/free-solid-svg-icons';
import { fetchAllEarningRules, fetchAllRewards, type ManagedRewardItem, type PointsEarningRule } from '../../../api/points.js';
import LoadingSpinner from '../../../components/common/LoadingSpinner.js';
import { useDelayedFlag } from '../../../hooks/useDelayedFlag.js';
import { useGoBack } from '../../../hooks/useGoBack.js';
import { useIsMobile } from '../../../hooks/useIsMobile.js';
import { listCard, listLinkBtn } from '../orderedList/orderedListStyles.js';
import PointsItemForm from './PointsItemForm.js';
import { C, LIST_PATH, LIST_TITLE, isFromOldAddress, type PointsItemKind } from './pointsSettings.js';

const THING: Record<PointsItemKind, string> = { rule: 'earning rule', reward: 'reward' };
const FORM_WIDTH = 680;

/** Settings → Earning rules / Rewards → one item: `…/new` adds it, `…/:id/edit` changes it. */
export default function PointsItemPage({ kind }: { kind: PointsItemKind }) {
  const { id } = useParams();
  const { isMobile } = useIsMobile();
  const navigate = useNavigate();
  const { state } = useLocation();
  const back = useGoBack(LIST_PATH[kind]);
  const goBack = isFromOldAddress(state) ? () => navigate(LIST_PATH[kind], { replace: true }) : back;
  return (
    <div className="m-pad">
      {isMobile ? (
        <button type="button" onClick={goBack} style={phoneBack}>
          <FontAwesomeIcon icon={faChevronLeft} style={{ fontSize: 13 }} /> {LIST_TITLE[kind]}
        </button>
      ) : (
        <div style={{ marginBottom: 8 }}><Link to={LIST_PATH[kind]} style={{ fontSize: 13, color: C.muted, textDecoration: 'none' }}>{LIST_TITLE[kind]}</Link></div>
      )}
      {id === undefined
        ? <><Title>Add {THING[kind]}</Title><Body><PointsItemForm key={kind} kind={kind} item={null} onDone={goBack} /></Body></>
        // One item's typing never carries over to another's page.
        : <EditItem key={`${kind}/${id}`} kind={kind} id={id} onDone={goBack} />}
    </div>
  );
}

/** The form, only once the item is in — never a blank one that could save over it. */
function EditItem({ kind, id, onDone }: { kind: PointsItemKind; id: string; onDone: () => void }) {
  const { isMobile } = useIsMobile();
  // No request for one item: the list's own query (and cache) holds them all.
  const query = useQuery<(PointsEarningRule | ManagedRewardItem)[]>({
    queryKey: [kind === 'rule' ? 'points-rules' : 'points-rewards', 'all'], queryFn: kind === 'rule' ? fetchAllEarningRules : fetchAllRewards,
  });
  const found = query.data?.find(i => i.id === id);
  // Kept from when it opened, so a refresh behind the form never takes away what's being typed.
  const opened = useRef(found);
  opened.current ??= found;
  // Not in an older copy of the list: wait for the fresh one before calling it deleted.
  const waiting = !opened.current && query.isFetching;
  const showSpinner = useDelayedFlag(waiting);

  if (opened.current) {
    return <><Title>Edit {THING[kind]}</Title><Body><PointsItemForm kind={kind} item={opened.current} onDone={onDone} /></Body></>;
  }
  if (waiting) {
    return <Body><div aria-busy style={{ ...listCard, height: 200, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{showSpinner && <LoadingSpinner inline />}</div></Body>;
  }
  const line: React.CSSProperties = { ...listCard, padding: 16, display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', fontSize: 13, color: C.text };
  // A failed refresh keeps the older copy, which can't say whether the item is gone.
  if (!query.data || query.isError) {
    return (
      <Body>
        <div style={line}>
          <span role="alert">Couldn’t load this {THING[kind]}.</span>
          <button type="button" onClick={() => void query.refetch()} style={listLinkBtn(isMobile)}>Retry</button>
        </div>
      </Body>
    );
  }
  return (
    <Body>
      <div style={line}>
        This {THING[kind]} was deleted.
        <Link to={LIST_PATH[kind]} replace style={{ ...listLinkBtn(isMobile), display: 'inline-flex', alignItems: 'center', textDecoration: 'none' }}>Back to {LIST_TITLE[kind]}</Link>
      </div>
    </Body>
  );
}

const Title = ({ children }: { children: ReactNode }) => <div><h1 style={{ marginBottom: 24 }}>{children}</h1></div>;
/** Lined up with the title: the settings frame centres the outer box, the inner one keeps the form narrow. */
const Body = ({ children }: { children: ReactNode }) => <div><div style={{ maxWidth: FORM_WIDTH }}>{children}</div></div>;

const phoneBack: React.CSSProperties = {
  display: 'inline-flex', alignItems: 'center', gap: 8, minHeight: 44, padding: '0 8px 0 0', marginBottom: 4, border: 'none', background: 'none',
  color: C.body, fontSize: 15, fontWeight: 600, fontFamily: 'inherit', cursor: 'pointer',
};
