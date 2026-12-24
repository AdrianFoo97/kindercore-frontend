import type { ReactNode } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import type { IconDefinition } from '@fortawesome/fontawesome-svg-core';
import { faCircleExclamation } from '@fortawesome/free-solid-svg-icons';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import { usePermissions } from '../../hooks/usePermissions.js';

// The centred card about the signed-in person's access: "nothing's assigned yet" (/no-access) and "Couldn't check your
// access" — the second drawn in place by every access gate, so the address stays and Retry opens the page asked for.

const C = {
  bg: '#f8fafc', card: '#ffffff', cardBorder: '#eef0f4', text: '#0f172a', primary: '#5a67d8', primarySoft: '#eef2ff',
};

export function AccessCard({ icon, title, children }: { icon: IconDefinition; title: string; children: ReactNode }) {
  return (
    <div style={{
      minHeight: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center',
      background: C.bg, fontFamily: 'system-ui, -apple-system, "Segoe UI", sans-serif', padding: 24,
    }}>
      <div style={{
        background: C.card, border: `1px solid ${C.cardBorder}`, borderRadius: 14,
        padding: '36px 40px', maxWidth: 440, textAlign: 'center',
        boxShadow: '0 1px 2px rgba(15, 23, 42, 0.04), 0 4px 16px rgba(15, 23, 42, 0.06)',
      }}>
        <div style={{
          width: 52, height: 52, borderRadius: '50%', background: C.primarySoft, color: C.primary,
          display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 20, margin: '0 auto 16px',
        }}>
          <FontAwesomeIcon icon={icon} />
        </div>
        <h1 style={{ margin: '0 0 8px', fontSize: 18, fontWeight: 700, color: C.text }}>{title}</h1>
        {children}
      </div>
    </div>
  );
}

/** The permissions read failed (nothing cached): unknown, not "no access" — Retry reads them again. */
export function AccessCheckFailed() {
  const { retry, retrying } = usePermissions();
  const { isMobile } = useIsMobile();
  return (
    <AccessCard icon={faCircleExclamation} title="Couldn’t check your access">
      <button type="button" onClick={retry} disabled={retrying} style={{
        // 16 below the title: the title's own 8, plus 8.
        marginTop: 8, minHeight: isMobile ? 44 : 36, padding: '0 16px', border: 'none', borderRadius: 8, background: C.primary,
        color: '#fff', fontSize: 14, fontWeight: 600, fontFamily: 'inherit', cursor: retrying ? 'default' : 'pointer',
        opacity: retrying ? 0.7 : 1,
      }}>{retrying ? 'Trying again…' : 'Retry'}</button>
    </AccessCard>
  );
}
