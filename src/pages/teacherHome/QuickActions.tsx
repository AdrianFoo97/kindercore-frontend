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
import { faBookMedical, faCartShopping, faChalkboardUser, faClipboardCheck, faCompass, faGift, faHandHoldingHeart, faLightbulb, faRoute, faSackDollar, faShieldHeart, faWrench } from '@fortawesome/free-solid-svg-icons';
import { fetchEarningRules } from '../../api/points.js';
import { fetchSettings } from '../../api/settings.js';
import { hasCulture } from '../../utils/companyProfile.js';
import { CALM } from '../../api/refresh.js';
import { STAFF, STAFF_CARD } from '../../components/common/staffTheme.js';
import { SectionHeader } from './SectionHeader.js';

// Teacher Home → quick actions: one-tap shortcuts to the things a teacher does that aren't already on the bottom nav
// (Timetable / Notices / Ranking / Guides) — nothing is both a tab and a tile. Two sections, the school's daily work and
// the person's own pay and growth; each heading has one white card of tiles in row groups, at most four to a row, with no
// lines between tiles (user, 2026-12-30). My guide ideas is a tile too (user, 2026-12-30), not a heading link. The warm
// Home (2026-12-30): each icon on a 52 px pastel circle, the labels in Plum.


interface QuickAction {
  label: string; icon: IconDefinition; to: string; color: string; bg: string;
  /** Things waiting for them here (a count badge). */ waiting?: number;
  /** When the short visible label needs more words to be clear when read aloud. */ ariaLabel?: string;
}
/** Home places each group on its own (one section each), so the order can change without touching the tiles. */
export type QuickActionGroupKey = 'operations' | 'hr';
interface QuickActionGroup {
  key: QuickActionGroupKey; title: string;
  /** The card's row groups: each starts a new row (and wraps after PER_ROW tiles). */ rowGroups: QuickAction[][];
}

function actionGroups(teacherId: string, toTrain: number, canOpenGuides: boolean, canRequestPoints: boolean, showCulture: boolean): QuickActionGroup[] {
  const groups: QuickActionGroup[] = [
    {
      key: 'operations', title: 'Around school', rowGroups: [[
        // One entry for incidents — the log lists your reports and has the "Report an Incident" button (same shape as Facilities).
        { label: 'Incident log', icon: faBookMedical, to: `/teachers/${teacherId}/incidents`, color: '#dc2626', bg: '#fee2e2' },
        // Named after the place it opens — "Report a problem" read as anything at all.
        { label: 'Facilities', icon: faWrench, to: `/teachers/${teacherId}/facilities`, color: '#0369a1', bg: '#e0f2fe' },
        { label: 'Request item', ariaLabel: 'Request an item', icon: faCartShopping, to: `/teachers/${teacherId}/purchases`, color: '#047857', bg: '#d1fae5' },
        // Points for a colleague (user, 2026-12-23: "a button at the home is required"): about a colleague's day at school,
        // so it sits here though HRMS runs it. Hidden while no earning rule can be requested (UI-CONVENTIONS §6 exception) —
        // How to earn keeps the row, off, with the reason.
        ...(canRequestPoints ? [{
          label: 'Nominate', ariaLabel: 'Nominate someone for happiness points', icon: faHandHoldingHeart,
          to: `/teachers/${teacherId}/rewards/requests/new`, color: '#be185d', bg: '#fce7f3',
        }] : []),
        // The school's vision, missions and core values, read-only (user, 2026-12-30) — last; left out when the school has
        // none of them yet (a shortcut to an empty page).
        ...(showCulture ? [{
          label: 'Our culture', ariaLabel: 'Our culture: vision, mission and values', icon: faCompass,
          to: `/teachers/${teacherId}/culture`, color: '#c2410c', bg: '#ffedd5',
        }] : []),
        // Their How-To Guide suggestions (new guides + improvements) and where each stands. Left out without access to
        // the page; they're the signed-in person's ideas, so never in someone else's app.
        ...(canOpenGuides ? [{
          label: 'Guide ideas', ariaLabel: 'My guide ideas', icon: faLightbulb,
          to: '/operations/sops/my-suggestions?app=teacher', color: '#a16207', bg: '#fef3c7',
        }] : []),
      ]],
    },
    {
      // One card, two row groups: career, pay, benefits, rewards; then appraisal and training (user, 2026-12-30).
      key: 'hr', title: 'Pay & growth', rowGroups: [[
        // Where they're heading (ranks, steps to the next role) — first tile in the card (user, 2026-12-24).
        { label: 'My career', icon: faRoute, to: `/teachers/${teacherId}/my-career`, color: '#4f46e5', bg: '#e0e7ff' },
        // Pay is looked at monthly, so it's a tile here rather than a tab.
        { label: 'My pay', icon: faSackDollar, to: `/teachers/${teacherId}/my-compensation`, color: '#b45309', bg: '#fef3c7' },
        // Benefits & Perks gets its own tile beside pay (user, 2026-12-30).
        { label: 'My benefits', ariaLabel: 'My benefits and perks', icon: faShieldHeart, to: `/teachers/${teacherId}/my-compensation/benefits`, color: '#15803d', bg: '#dcfce7' },
        // Points (FB-102): for every staff member, on the board or not (BR-PTS-28, 47) — no gate, no badge.
        { label: 'My rewards', icon: faGift, to: `/teachers/${teacherId}/rewards`, color: '#be185d', bg: '#fce7f3' },
      ], [
        { label: 'My appraisal', icon: faClipboardCheck, to: `/teachers/${teacherId}/my-compensation/appraisal`, color: '#7c3aed', bg: '#ede9fe' },
        // SOP training — as trainee (what they're learning) and as trainer (who they're training). Beside appraisal.
        { label: 'My training', icon: faChalkboardUser, to: `/teachers/${teacherId}/my-training${toTrain ? '?tab=trainer' : ''}`, color: '#0f766e', bg: '#ccfbf1', waiting: toTrain },
      ]],
    },
  ];
  return groups;
}

/** Tiles to a row; a fifth starts a second row. */
const PER_ROW = 4;

/** Each row group's tiles in rows of PER_ROW: a group starts a new row, so the groups stay as rows. */
const tileRows = (rowGroups: QuickAction[][]): QuickAction[][] =>
  rowGroups.flatMap(group => Array.from({ length: Math.ceil(group.length / PER_ROW) }, (_, i) => group.slice(i * PER_ROW, (i + 1) * PER_ROW)));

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
  // The same: shown while the settings load or if they fail; hidden once loaded with nothing to show.
  const settings = useQuery({ queryKey: ['settings'], queryFn: fetchSettings, enabled: group === 'operations' });
  const showCulture = !settings.data || hasCulture(settings.data);
  const g = actionGroups(teacherId, training.data ? trainingToGive(training.data) : 0, own && hasModule(MODULES.OPERATION), canRequestPoints, showCulture)
    .find(x => x.key === group);
  if (!g) return null;
  return (
    <section aria-labelledby={`${id}-${g.key}`} style={{ margin: '0 0 28px' }}>
      <SectionHeader id={`${id}-${g.key}`} title={g.title} />
      {/* One card per group, rows of tiles with no lines between them (user, 2026-12-30). */}
      <div style={{ ...STAFF_CARD, padding: '16px 4px 12px', display: 'grid', rowGap: 16 }}>
        {tileRows(g.rowGroups).map(row => (
          <div key={row.map(a => a.label).join('|')} style={{ display: 'grid', gridTemplateColumns: `repeat(${PER_ROW}, minmax(0, 1fr))` }}>
            {row.map(a => <ActionTile key={a.label} action={a} onOpen={() => navigate(a.to)} />)}
          </div>
        ))}
      </div>
    </section>
  );
}

// No lines between tiles (user, 2026-12-30): the spacing alone groups them. Press, hover and focus: the shared kit in
// main.tsx's global styles (one stylesheet for every tile).
function ActionTile({ action: a, onOpen }: { action: QuickAction; onOpen: () => void }) {
  const name = a.ariaLabel ?? a.label;
  return (
    <button
      type="button"
      className="kc-press kc-hover-tint kc-focus-in"
      onClick={onOpen}
      aria-label={a.waiting ? `${name}, ${a.waiting} waiting for you` : a.ariaLabel}
      style={{
        display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'flex-start', gap: 8, minWidth: 0,
        padding: '4px 2px', cursor: 'pointer', font: 'inherit', background: 'none',
        border: 'none', borderRadius: 16,
      }}
    >
      <span className="kc-press-icon" style={{
        position: 'relative', width: 52, height: 52, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center',
        background: a.bg, color: a.color, fontSize: 22, flexShrink: 0,
      }}>
        <FontAwesomeIcon icon={a.icon} />
        {!!a.waiting && (
          <span aria-hidden style={{
            position: 'absolute', top: -4, right: -6, minWidth: 18, height: 18, padding: '0 5px', boxSizing: 'border-box', borderRadius: 999,
            background: '#dc2626', color: '#fff', fontSize: 11, fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center', border: '2px solid #fff',
          }}>{a.waiting}</span>
        )}
      </span>
      <span style={{ fontSize: 13, fontWeight: 700, color: STAFF.plum, textAlign: 'center', lineHeight: 1.25, maxWidth: '100%', overflowWrap: 'break-word' }}>{a.label}</span>
    </button>
  );
}
