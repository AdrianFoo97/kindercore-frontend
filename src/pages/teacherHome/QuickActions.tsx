import { useId } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { fetchMyTraining, trainingKey } from '../../api/sop-observations.js';
import { usePermissions } from '../../hooks/usePermissions.js';
import { useOthersStaffApp } from '../../hooks/useOthersStaffApp.js';
import { MODULES } from '../../constants/authModules.js';
import { trainingToGive } from './myTraining.js';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import type { IconDefinition } from '@fortawesome/fontawesome-svg-core';
import { faBookMedical, faCartShopping, faChalkboardUser, faClipboardCheck, faGift, faHandHoldingHeart, faLightbulb, faRoute, faSackDollar, faWrench } from '@fortawesome/free-solid-svg-icons';
import { fetchEarningRules } from '../../api/points.js';
import { CALM } from '../../api/refresh.js';
import { HOME_CARD, SectionHeader, SectionLink } from './SectionHeader.js';

// Teacher Home → quick actions: one-tap shortcuts to the things a teacher does that aren't already on the bottom nav
// (Timetable / Notices / Ranking / Guides) — nothing is both a tab and a tile. Two sections, the school's daily work and
// the person's own pay and growth; each is ONE white card with its tiles in a row, split by hairlines (user's mock-up,
// 2026-12-24), at most four to a row. Around school's heading carries My guide ideas on its right.

const HAIRLINE = '#eef0f3';

interface QuickAction {
  label: string; icon: IconDefinition; to: string; color: string; bg: string;
  /** Things waiting for them here (a count badge). */ waiting?: number;
  /** When the short visible label needs more words to be clear when read aloud. */ ariaLabel?: string;
}
/** Home places each group on its own (one section each), so the order can change without touching the tiles. */
export type QuickActionGroupKey = 'operations' | 'hr';
interface QuickActionGroup {
  key: QuickActionGroupKey; title: string; actions: QuickAction[];
  /** The heading's right-hand link. */ link?: { to: string; label: string; icon?: IconDefinition; chevron?: boolean };
}

function actionGroups(teacherId: string, toTrain: number, canOpenGuides: boolean, canRequestPoints: boolean): QuickActionGroup[] {
  const groups: QuickActionGroup[] = [
    {
      key: 'operations', title: 'Around school', actions: [
        // One entry for incidents — the log lists your reports and has the "Report an Incident" button (same shape as Facilities).
        { label: 'Incident log', icon: faBookMedical, to: `/teachers/${teacherId}/incidents`, color: '#dc2626', bg: '#fef2f2' },
        // Named after the place it opens — "Report a problem" read as anything at all.
        { label: 'Facilities', icon: faWrench, to: `/teachers/${teacherId}/facilities`, color: '#0369a1', bg: '#f0f9ff' },
        { label: 'Request item', ariaLabel: 'Request an item', icon: faCartShopping, to: `/teachers/${teacherId}/purchases`, color: '#047857', bg: '#ecfdf5' },
        // Points for a colleague (user, 2026-12-23: "a button at the home is required"): about a colleague's day at school,
        // so it sits here though HRMS runs it. Hidden while no earning rule can be requested (UI-CONVENTIONS §6 exception) —
        // How to earn keeps the row, off, with the reason.
        ...(canRequestPoints ? [{
          label: 'Nominate', ariaLabel: 'Nominate someone for points', icon: faHandHoldingHeart,
          to: `/teachers/${teacherId}/rewards/requests/new`, color: '#be185d', bg: '#fdf2f8',
        }] : []),
      ],
      // Their How-To Guide suggestions (new guides + improvements) and where each stands. The page needs the Operation
      // module (like the Guides tab) — no access, no link. They're the signed-in person's ideas, so never in someone else's app.
      link: canOpenGuides ? { to: '/operations/sops/my-suggestions?app=teacher', label: 'My guide ideas', icon: faLightbulb } : undefined,
    },
    {
      key: 'hr', title: 'Pay & growth', actions: [
        // Where they're heading (ranks, steps to the next role) — first tile in the card (user, 2026-12-24).
        { label: 'My career', icon: faRoute, to: `/teachers/${teacherId}/my-career`, color: '#4f46e5', bg: '#eef2ff' },
        // Pay is looked at monthly, so it's a tile here rather than a tab.
        { label: 'My pay', icon: faSackDollar, to: `/teachers/${teacherId}/my-compensation`, color: '#a16207', bg: '#fefce8' },
        { label: 'My appraisal', icon: faClipboardCheck, to: `/teachers/${teacherId}/my-compensation/appraisal`, color: '#7c3aed', bg: '#f5f3ff' },
        // Points (FB-102): for every staff member, on the board or not (BR-PTS-28, 47) — no gate, no badge.
        { label: 'My rewards', icon: faGift, to: `/teachers/${teacherId}/rewards`, color: '#be185d', bg: '#fdf2f8' },
        // SOP training — as trainee (what they're learning) and as trainer (who they're training). Second row (user, 2026-12-24).
        { label: 'My training', icon: faChalkboardUser, to: `/teachers/${teacherId}/my-training${toTrain ? '?tab=trainer' : ''}`, color: '#0f766e', bg: '#f0fdfa', waiting: toTrain },
      ],
    },
  ];
  return groups.filter(g => g.actions.length > 0);
}

/** Tiles to a row; a fifth starts a second row. */
const PER_ROW = 4;

/** One group of tiles; renders nothing (heading too) when the group has no tiles for this person. */
export function QuickActions({ teacherId, group }: { teacherId: string; group: QuickActionGroupKey }) {
  const navigate = useNavigate();
  const id = useId();
  const { hasModule } = usePermissions();
  const own = !useOthersStaffApp(teacherId);
  // Training they've been asked to give shows as a count, so a trainer knows someone is waiting. Both groups share
  // this query by its key, so placing them apart doesn't fetch twice.
  const training = useQuery({ queryKey: trainingKey(teacherId), queryFn: () => fetchMyTraining(teacherId), retry: false, ...CALM });
  // Shown while the rules load or if they fail (the form has its own states); hidden once none can be requested.
  const rules = useQuery({ queryKey: ['points-rules'], queryFn: fetchEarningRules, enabled: group === 'operations' });
  const canRequestPoints = !rules.data || rules.data.some(r => r.active && (r.staffCanRequest || r.staffCanRequestSelf));
  const g = actionGroups(teacherId, training.data ? trainingToGive(training.data) : 0, own && hasModule(MODULES.OPERATION), canRequestPoints)
    .find(x => x.key === group);
  if (!g) return null;
  return (
    <section aria-labelledby={`${id}-${g.key}`} style={{ margin: '0 0 24px' }}>
      <SectionHeader id={`${id}-${g.key}`} title={g.title}
        right={g.link && <SectionLink to={g.link.to} icon={g.link.icon} chevron={g.link.chevron}>{g.link.label}</SectionLink>} />
      <div style={{ ...HOME_CARD, display: 'grid', gridTemplateColumns: `repeat(${Math.min(PER_ROW, g.actions.length)}, minmax(0, 1fr))`, rowGap: 16, padding: '12px 0' }}>
        {g.actions.map((a, i) => <ActionTile key={a.label} action={a} first={i % PER_ROW === 0} onOpen={() => navigate(a.to)} />)}
      </div>
    </section>
  );
}

function ActionTile({ action: a, first, onOpen }: { action: QuickAction; first: boolean; onOpen: () => void }) {
  const name = a.ariaLabel ?? a.label;
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={a.waiting ? `${name}, ${a.waiting} waiting for you` : a.ariaLabel}
      style={{
        display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'flex-start', gap: 8, minWidth: 0,
        padding: '4px 4px', cursor: 'pointer', font: 'inherit', background: 'none', border: 'none',
        borderLeft: first ? 'none' : `1px solid ${HAIRLINE}`, borderRadius: 0, WebkitTapHighlightColor: 'transparent',
      }}
    >
      <span style={{
        position: 'relative', width: 44, height: 44, borderRadius: 13, display: 'flex', alignItems: 'center', justifyContent: 'center',
        background: a.bg, color: a.color, fontSize: 18, flexShrink: 0,
      }}>
        <FontAwesomeIcon icon={a.icon} />
        {!!a.waiting && (
          <span aria-hidden style={{
            position: 'absolute', top: -6, right: -8, minWidth: 18, height: 18, padding: '0 5px', boxSizing: 'border-box', borderRadius: 999,
            background: '#dc2626', color: '#fff', fontSize: 11, fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center', border: '2px solid #fff',
          }}>{a.waiting}</span>
        )}
      </span>
      <span style={{ fontSize: 13, fontWeight: 700, color: '#1e293b', textAlign: 'center', lineHeight: 1.2, maxWidth: '100%', overflowWrap: 'break-word' }}>{a.label}</span>
    </button>
  );
}
