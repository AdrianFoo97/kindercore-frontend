import type { ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faChevronLeft } from '@fortawesome/free-solid-svg-icons';
import { useGoBack } from '../../../hooks/useGoBack.js';
import { useIsMobile } from '../../../hooks/useIsMobile.js';
import { useOwnBackRow } from '../settingsBackRow.js';
import { C, LIST_PATH, LIST_TITLE, isFromOldAddress, type PointsItemKind } from './pointsSettings.js';

// A page under Settings → Earning rules or Rewards: the way back to the list, then a title and one narrow card.

/** Wide enough for two columns, so a whole form fits a 13-inch laptop (UI-CONVENTIONS §3). */
const FORM_WIDTH = 960;

/** Back to where they came from — or the list, when it was opened directly or from an old address. */
export function useBackToList(kind: PointsItemKind): () => void {
  const navigate = useNavigate();
  const { state } = useLocation();
  const back = useGoBack(LIST_PATH[kind]);
  return isFromOldAddress(state) ? () => navigate(LIST_PATH[kind], { replace: true }) : back;
}

export default function PointsFormFrame({ kind, goBack, children }: { kind: PointsItemKind; goBack: () => void; children: ReactNode }) {
  // Below 1024 the settings sidebar is gone: "‹ Earning rules" is this page's one way back, and the settings bar goes.
  const { isTablet } = useIsMobile();
  useOwnBackRow(isTablet);
  return (
    <div className="m-pad">
      {isTablet ? (
        <button type="button" onClick={goBack} style={phoneBack}>
          <FontAwesomeIcon icon={faChevronLeft} style={{ fontSize: 13 }} /> {LIST_TITLE[kind]}
        </button>
      ) : (
        <div style={{ marginBottom: 8 }}><Link to={LIST_PATH[kind]} style={{ fontSize: 13, color: C.muted, textDecoration: 'none' }}>{LIST_TITLE[kind]}</Link></div>
      )}
      {children}
    </div>
  );
}

export const Title = ({ children }: { children: ReactNode }) => <div><h1 style={{ marginBottom: 24 }}>{children}</h1></div>;
/** Lined up with the title: the settings frame centres the outer box, the inner one keeps the form narrow. */
export const Body = ({ children, width = FORM_WIDTH }: { children: ReactNode; width?: number }) => <div><div style={{ maxWidth: width }}>{children}</div></div>;

const phoneBack: React.CSSProperties = {
  display: 'inline-flex', alignItems: 'center', gap: 8, minHeight: 44, padding: '0 8px 0 0', marginBottom: 4, border: 'none', background: 'none',
  color: C.body, fontSize: 15, fontWeight: 600, fontFamily: 'inherit', cursor: 'pointer',
};
