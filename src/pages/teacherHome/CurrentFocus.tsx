import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faBullseye, faChevronRight } from '@fortawesome/free-solid-svg-icons';

export interface FocusPalette { card: string; cardBorder: string; pSoft: string; pAccent: string; pBorder: string; textStrong: string; muted: string; mutedSoft: string }

interface FocusMission { id: string; title: string; required?: boolean | null }

/**
 * Home → Current focus: one card per pinned quest (up to three), each opening
 * that quest. With none pinned, a single card leads to the board to pick one.
 * The next role is said once, on the heading line (TeacherHomePage) — not under every quest (user, 2026-12-15).
 */
export default function CurrentFocus({ missions, hasOpenMissions, palette, onOpen }: {
  missions: FocusMission[];
  hasOpenMissions: boolean;
  palette: FocusPalette;
  /** A quest's id, or null for the board. */
  onOpen: (missionId: string | null) => void;
}) {
  if (missions.length === 0) {
    return (
      <FocusCard palette={palette} onClick={() => onOpen(null)}
        title={hasOpenMissions ? 'Pick your next focus' : "You're all caught up"}
        subtitle={hasOpenMissions ? 'Pin up to three quests from the board to focus on.' : 'Nice work — explore what\'s next below.'} />
    );
  }
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 8 }}>
      {missions.map(m => <FocusCard key={m.id} palette={palette} onClick={() => onOpen(m.id)} title={m.title} required={!!m.required} />)}
    </div>
  );
}

function FocusCard({ title, subtitle, required = false, palette: C, onClick }: {
  title: string; subtitle?: string; required?: boolean; palette: FocusPalette; onClick: () => void;
}) {
  return (
    <button type="button" onClick={onClick} aria-label={required ? `Open ${title}, required` : `Open ${title}`}
      style={{
        display: 'flex', alignItems: 'center', gap: 14, width: '100%',
        textAlign: 'left', font: 'inherit', cursor: 'pointer', color: 'inherit',
        background: C.card, border: `1px solid ${C.cardBorder}`, borderRadius: 16, padding: 16,
        boxShadow: '0 1px 3px rgba(15,23,42,0.05)', WebkitTapHighlightColor: 'transparent',
      }}>
      <div style={{
        width: 40, height: 40, borderRadius: 12, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center',
        background: C.pSoft, color: C.pAccent, fontSize: 16, border: `1px solid ${C.pBorder}`,
      }}>
        <FontAwesomeIcon icon={faBullseye} />
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
          <span style={{ minWidth: 0, fontSize: 15, fontWeight: 800, color: C.textStrong, letterSpacing: '-0.01em', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{title}</span>
          {/* A quiet tag, never a colour (same look as Settings' "Included"). */}
          {required && <span aria-hidden style={{ flex: 'none', padding: '2px 8px', borderRadius: 999, background: '#f1f5f9', color: '#475569', fontSize: 11, fontWeight: 700 }}>Required</span>}
        </div>
        {subtitle && <div style={{ marginTop: 2, fontSize: 12.5, fontWeight: 600, color: C.muted }}>{subtitle}</div>}
      </div>
      <FontAwesomeIcon icon={faChevronRight} style={{ fontSize: 13, color: C.mutedSoft, flexShrink: 0 }} />
    </button>
  );
}
