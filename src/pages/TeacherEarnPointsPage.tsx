import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useFailedLoad } from '../hooks/useFailedLoad.js';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCalendarCheck, faChevronDown, faChevronRight, faUserPlus, faUsers, faUserTie } from '@fortawesome/free-solid-svg-icons';
import type { IconDefinition } from '@fortawesome/fontawesome-svg-core';
import { fetchEarningRules, type PointsEarningRule } from '../api/points.js';
import { fetchSettings } from '../api/settings.js';
import CoreValuesLine, { CoreValueZh } from '../components/common/CoreValuesLine.js';
import { iconFor } from '../constants/coreValueIcons.js';
import { resolveRuleIcon } from '../constants/pointsMeta.js';
import { byMostPoints } from '../utils/pointsOrder.js';
import { readCoreValues } from '../utils/coreValues.js';
import { RC, RewardsFrame, LoadState, EmptyCard, SectionLabel, card, fmtPts } from './rewards/rewardsUi.js';
import StaffSearchField from '../components/common/StaffSearchField.js';
import { STAFF } from '../components/common/staffTheme.js';

// How to earn points (FB-102; UI-CONVENTIONS §5), opened from Rewards. Layout from the user's mock-up (2026-12-29):
// the core values as cards ("Collaborative · 7 activities"), each opening its activities as rows that expand to show
// what the rule asks for. A search finds any activity. The earning rules are what a manager may grant points for —
// points are never automatic (BR-PTS-1), so a rule is a reason, not a promise. Nominating lives on the Nominate page.

/** A soft tint per value, in the company's order (the mock-up's lilac, mint, sky, rose), repeating after four. */
const TINTS = [
  { bg: '#f3e8ff', fg: '#7c3aed' },
  { bg: '#dcfce7', fg: '#059669' },
  { bg: '#e0f2fe', fg: '#0284c7' },
  { bg: '#ffe4e6', fg: '#e11d48' },
] as const;
const tintAt = (i: number) => TINTS[i % TINTS.length];

/** Rules with no core value gather here, so nothing that earns points goes missing. */
const OTHER = 'Other activities';

interface ValueGroup { name: string; nameZh?: string | null; icon: IconDefinition; tint: (typeof TINTS)[number]; rules: PointsEarningRule[] }

const activities = (n: number) => `${n} ${n === 1 ? 'activity' : 'activities'}`;

export default function TeacherEarnPointsPage() {
  const q = useQuery({ queryKey: ['points-rules'], queryFn: fetchEarningRules });
  const load = useFailedLoad(q);
  const settings = useQuery({ queryKey: ['settings'], queryFn: fetchSettings });
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState('');
  const openValue = params.get('value');

  const groups = useMemo(() => {
    const rules = (q.data ?? []).filter(r => r.active).sort(byMostPoints);
    // The company's order where Settings has it, else the order the values first appear in.
    const order = (readCoreValues(settings.data?.company_core_values) ?? []).map(v => v.name);
    for (const r of rules) for (const v of r.coreValues ?? []) if (!order.includes(v.name)) order.push(v.name);
    const out: ValueGroup[] = [];
    order.forEach(name => {
      const of = rules.filter(r => (r.coreValues ?? []).some(v => v.name === name));
      if (of.length === 0) return;
      const value = of.flatMap(r => r.coreValues ?? []).find(v => v.name === name);
      out.push({ name, nameZh: value?.nameZh ?? null, icon: iconFor(value?.icon), tint: tintAt(out.length), rules: of });
    });
    const loose = rules.filter(r => (r.coreValues ?? []).length === 0);
    if (loose.length) out.push({ name: OTHER, icon: resolveRuleIcon('star'), tint: tintAt(out.length), rules: loose });
    return out;
  }, [q.data, settings.data]);

  const open = openValue ? groups.find(g => g.name === openValue) : undefined;
  const pick = (name: string) => setParams(p => { p.set('value', name); return p; });

  if (!q.data) {
    return (
      <RewardsFrame title="How to earn happiness points">
        <LoadState loading={q.isLoading} error={load.failed} busy={load.retrying} onRetry={load.retry} what="the ways to earn" />
      </RewardsFrame>
    );
  }
  if (open) return <ValuePage group={open} />;

  const term = search.trim().toLowerCase();
  const found = term
    ? (q.data ?? []).filter(r => r.active && `${r.label} ${r.description ?? ''}`.toLowerCase().includes(term)).sort(byMostPoints)
    : [];

  return (
    <RewardsFrame title="How to earn happiness points">
      {groups.length === 0 ? <EmptyCard>No ways to earn happiness points yet.</EmptyCard> : (
        <>
          <StaffSearchField value={search} onChange={setSearch} placeholder="Search activities" marginBottom={24} />
          {term ? (
            found.length === 0 ? <EmptyCard>No activities match “{search.trim()}”.</EmptyCard>
              : <RuleList rules={found} showValues />
          ) : (
            <>
              <SectionLabel>Core values</SectionLabel>
              <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 12 }}>
                {groups.map(g => (
                  <li key={g.name}>
                    <button type="button" className="kc-press-row" onClick={() => pick(g.name)} style={{
                      ...card, width: '100%', display: 'flex', alignItems: 'center', gap: 14, padding: 16, minHeight: 76,
                      border: 'none', color: 'inherit', textAlign: 'left', cursor: 'pointer', fontFamily: 'inherit', boxSizing: 'border-box',
                    }}>
                      <ValueTile group={g} size={48} />
                      <span style={{ flex: 1, minWidth: 0 }}>
                        <span style={{ display: 'block', fontSize: 16, fontWeight: 800, color: RC.heading, overflowWrap: 'anywhere' }}>{g.name}</span>
                        <CoreValueZh value={g} />
                        <span style={{ display: 'block', marginTop: 2, fontSize: 13, color: RC.muted }}>{activities(g.rules.length)}</span>
                      </span>
                      <FontAwesomeIcon icon={faChevronRight} aria-hidden style={{ fontSize: 13, color: RC.muted }} />
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </>
      )}
    </RewardsFrame>
  );
}

/**
 * A value's icon on its soft tint. Straight on the page's violet wash (the value page's title) a lilac tint vanishes, so
 * there the tile is white with the cards' hairline, the icon keeping the value's colour.
 */
function ValueTile({ group, size, onWash = false }: { group: ValueGroup; size: number; onWash?: boolean }) {
  return (
    <span aria-hidden style={{
      width: size, height: size, borderRadius: size >= 48 ? 14 : 12, flexShrink: 0, display: 'flex', alignItems: 'center',
      justifyContent: 'center', background: onWash ? '#fff' : group.tint.bg, color: group.tint.fg, fontSize: Math.round(size * 0.42),
      ...(onWash ? { border: `1px solid ${RC.border}`, boxSizing: 'border-box' as const } : {}),
    }}>
      <FontAwesomeIcon icon={group.icon} />
    </span>
  );
}

/** One value's activities: its name big beside its icon, then the rows (the top bar's back returns to the values). */
function ValuePage({ group }: { group: ValueGroup }) {
  return (
    <RewardsFrame>
      <div style={{ display: 'flex', alignItems: 'center', gap: 14, margin: '4px 2px 20px' }}>
        <ValueTile group={group} size={56} onWash />
        <div style={{ minWidth: 0 }}>
          <h1 style={{ margin: 0, fontSize: 28, fontWeight: 800, color: RC.heading, letterSpacing: '-0.02em', lineHeight: 1.15, overflowWrap: 'anywhere' }}>
            {group.name}
          </h1>
          <CoreValueZh value={group} />
          <div style={{ marginTop: 4, fontSize: 14, color: RC.muted }}>{activities(group.rules.length)}</div>
        </div>
      </div>
      <RuleList rules={group.rules} />
    </RewardsFrame>
  );
}

/** The activities as rows: name and points; tapping one opens what it asks for (one open at a time). */
function RuleList({ rules, showValues = false }: { rules: PointsEarningRule[]; showValues?: boolean }) {
  const [openId, setOpenId] = useState<string | null>(null);
  return (
    <ul style={{ ...card, listStyle: 'none', margin: 0, padding: 0, overflow: 'hidden' }}>
      {rules.map((rule, i) => {
        const isOpen = openId === rule.id;
        const panel = `earn-rule-${rule.id}`;
        return (
          <li key={rule.id}>
            {/* The line between rows starts where the text does, as elsewhere in the staff app; an open row stays white. */}
            {i > 0 && <div aria-hidden style={{ height: 1, marginLeft: 16, background: RC.hairline }} />}
            <button type="button" aria-expanded={isOpen} aria-controls={panel} onClick={() => setOpenId(isOpen ? null : rule.id)} style={{
              width: '100%', display: 'flex', alignItems: 'center', gap: 12, padding: '12px 16px', minHeight: 52,
              border: 'none', background: 'transparent', textAlign: 'left', cursor: 'pointer', fontFamily: 'inherit',
            }}>
              <span style={{ flex: 1, minWidth: 0 }}>
                <span style={{ display: 'block', fontSize: 15, fontWeight: 700, color: RC.heading, overflowWrap: 'anywhere' }}>{rule.label}</span>
                {showValues && <CoreValuesLine values={rule.coreValues ?? []} />}
              </span>
              <span style={{ fontSize: 15, fontWeight: 800, color: RC.accent, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
                +{fmtPts(rule.amount)} pts
              </span>
              <FontAwesomeIcon icon={faChevronDown} aria-hidden style={{
                fontSize: 11, color: STAFF.chevron, transition: 'transform 200ms ease', transform: isOpen ? 'rotate(180deg)' : undefined,
              }} />
            </button>
            {isOpen && <RuleDetail id={panel} rule={rule} />}
          </li>
        );
      })}
    </ul>
  );
}

/** How often one person may earn it each month, in words — nothing when there's no limit (ADR 0071). */
function monthlyLimit(limit: number | null | undefined): string | null {
  if (typeof limit !== 'number') return null;
  return limit === 1 ? 'Earn it once a month' : `Earn it up to ${limit} times a month`;
}

type DetailItem = { icon: IconDefinition; text: string };

/** Who puts it forward, always one line (UI-CONVENTIONS §5 "How to earn — an opened activity"; BR-PTS-281). */
function whoPutsItForward(rule: PointsEarningRule): DetailItem {
  if (rule.staffCanRequestSelf && rule.staffCanRequest) return { icon: faUsers, text: 'Nominated by you or a colleague' };
  if (rule.staffCanRequestSelf) return { icon: faUserPlus, text: 'Nominated by you' };
  if (rule.staffCanRequest) return { icon: faUsers, text: 'Nominated by a colleague' };
  return { icon: faUserTie, text: 'Given by your manager' };
}

/** What an open row shows: what it asks for (the rule's description) first, then who puts it forward and its monthly limit. */
function RuleDetail({ id, rule }: { id: string; rule: PointsEarningRule }) {
  const limit = monthlyLimit(rule.receiveLimit);
  const facts: DetailItem[] = [whoPutsItForward(rule), ...(limit ? [{ icon: faCalendarCheck, text: limit }] : [])];
  return (
    <div id={id} style={{ padding: '0 16px 16px', marginTop: -4 }}>
      {rule.description && (
        <p style={{ margin: 0, fontSize: 15, lineHeight: 1.5, color: STAFF.ink, whiteSpace: 'pre-wrap' }}>{rule.description}</p>
      )}
      <div style={{ marginTop: rule.description ? 12 : 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
        {facts.map(w => (
          <span key={w.text} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 500, color: STAFF.dusk }}>
            <FontAwesomeIcon icon={w.icon} aria-hidden style={{ fontSize: 14, width: 16, color: STAFF.violetText }} />
            {w.text}
          </span>
        ))}
      </div>
    </div>
  );
}
