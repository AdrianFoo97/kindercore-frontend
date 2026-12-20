import { useRef } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import LoadingSpinner from '../../../components/common/LoadingSpinner.js';
import { useDelayedFlag } from '../../../hooks/useDelayedFlag.js';
import { useIsMobile } from '../../../hooks/useIsMobile.js';
import { listCard, listLinkBtn } from '../orderedList/orderedListStyles.js';
import PointsFormFrame, { Body, Title, useBackToList } from './PointsFormFrame.js';
import PointsItemForm from './PointsItemForm.js';
import { C, LIST_PATH, LIST_TITLE, itemsQuery, type PointsItemKind } from './pointsSettings.js';

const THING: Record<PointsItemKind, string> = { rule: 'earning rule', reward: 'reward' };

/** Settings → Earning rules / Rewards → one item: `…/new` adds it, `…/:id/edit` changes it. */
export default function PointsItemPage({ kind }: { kind: PointsItemKind }) {
  const { id } = useParams();
  const goBack = useBackToList(kind);
  return (
    <PointsFormFrame kind={kind} goBack={goBack}>
      {id === undefined
        ? <><Title>Add {THING[kind]}</Title><Body><PointsItemForm key={kind} kind={kind} item={null} onDone={goBack} /></Body></>
        // One item's typing never carries over to another's page.
        : <EditItem key={`${kind}/${id}`} kind={kind} id={id} onDone={goBack} />}
    </PointsFormFrame>
  );
}

/** The form, only once the item is in — never a blank one that could save over it. */
function EditItem({ kind, id, onDone }: { kind: PointsItemKind; id: string; onDone: () => void }) {
  const { isMobile } = useIsMobile();
  const query = useQuery(itemsQuery(kind));
  const found = query.data?.find(i => i.id === id);
  // The last copy seen: deleted by someone else meanwhile, the form stays, with what's been typed in it.
  const opened = useRef(found);
  opened.current = found ?? opened.current;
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
