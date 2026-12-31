import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useFailedLoad } from '../../hooks/useFailedLoad.js';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faChevronRight, faListCheck, faMagnifyingGlass, faPaperclip, faXmark } from '@fortawesome/free-solid-svg-icons';
import { fetchMyPointsRequests, fetchRequestOptions, fetchTeacherPoints, type MyPointsRequest, type RequestColleague, type RequestOptions, type RequestableRule } from '../../api/points.js';
import { fetchSettings } from '../../api/settings.js';
import { MODULES } from '../../constants/authModules.js';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import { usePermissions } from '../../hooks/usePermissions.js';
import { ON_RETURN } from '../../api/refresh.js';
import { readCoreValues } from '../../utils/coreValues.js';
import { byMostPoints } from '../../utils/pointsOrder.js';
import {
  allowsWho, clearJustSent, colleagueLabel, colleagueSlots, isJustSent, isPickable, loadDraft, recentColleagueIds, ruleBlockedWhy, saveDraft, valueFilters,
  whoReasons, type ValueFilter, type Who,
} from './requestForm.js';
import FindColleagueSheet from './FindColleagueSheet.js';
import { CanGrantLine, NomineeAvatar, PICKED_RING, PickedBadge, sectionLabelStyle, valueColours, valueIcon, type Nominee } from './nominateUi.js';
import { RC, RewardsFrame, LoadState, EmptyCard, card, fmtPts, onlyOwnerCanUse, useRewardsViewer } from './rewardsUi.js';
import { STAFF, STAFF_RADIUS } from '../../components/common/staffTheme.js';

// Nominate, step 1 of 2 — who and what ("Request points" in code; ADR 0045, 0055; UI-CONVENTIONS §5 "The form in two
// steps", "Step 1, the top"). My nominations beside the title. Who (Myself, up to 3 recent colleagues, then Find, in one
// card), the core values, then — once a value is picked — its
// activities: a tap opens Nomination details (step 2) with that rule. With fewer than two values there's nothing to pick,
// so the activities show at once. Picks are kept in the in-memory draft (requestForm.ts) and the picked value in the
// address (?value=), so Back and Change bring them back. Sent from step 2: this page, under it in
// history, replaces itself with My nominations.

const WHO_LINE = 'nominate-who-line';
const ACTIVITIES_LINE = 'nominate-activities-line';

export default function RequestPointsPage() {
  const { id = '' } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { isOwner } = useRewardsViewer(id);
  const owner = useQuery({ queryKey: ['points-teacher', id], queryFn: () => fetchTeacherPoints(id), enabled: !!id && !isOwner });
  const options = useQuery({ queryKey: ['points-request-options', id], queryFn: () => fetchRequestOptions(id), enabled: !!id && isOwner, ...ON_RETURN });
  const optionsLoad = useFailedLoad(options);
  // Their nominations, fetched once here: the count beside the title and the recent colleagues in Who.
  const mine = useQuery({ queryKey: ['points-requests', id], queryFn: () => fetchMyPointsRequests(id), enabled: !!id && isOwner, ...ON_RETURN });
  // Back from a sent nomination's details: this step gives way to My nominations (Back from there goes where Nominate was opened from).
  const sent = isOwner && isJustSent(id);
  useEffect(() => {
    if (!sent) return;
    clearJustSent(id);
    navigate(`/teachers/${id}/rewards/requests`, { replace: true, state: { sent: true } });
  }, [sent, id, navigate]);
  if (sent) return null;

  return (
    <RewardsFrame title="Nominate" action={isOwner && <MyNominationsButton teacherId={id} mine={mine.data} />}>
      {!isOwner ? <EmptyCard>{onlyOwnerCanUse(owner.data?.name)}</EmptyCard>
        : !options.data ? <LoadState loading={options.isLoading} error={optionsLoad.failed} busy={optionsLoad.retrying} onRetry={optionsLoad.retry} what="the colleagues and rules" />
        : <StepOne teacherId={id} options={options.data} mine={mine.data} />}
    </RewardsFrame>
  );
}

/** Beside the title: the way to their own nominations, with how many still wait as an amber count. */
function MyNominationsButton({ teacherId, mine }: { teacherId: string; mine: MyPointsRequest[] | undefined }) {
  const waiting = (mine ?? []).filter(r => r.status === 'WAITING').length;
  return (
    <Link to={`/teachers/${teacherId}/rewards/requests`} aria-label={waiting ? `My nominations, ${fmtPts(waiting)} waiting` : undefined} style={{
      display: 'inline-flex', alignItems: 'center', gap: 8, minHeight: 44, padding: '0 8px', marginRight: -8,
      color: RC.accent, fontSize: 15, fontWeight: 700, textDecoration: 'none', whiteSpace: 'nowrap',
    }}>
      <FontAwesomeIcon icon={faListCheck} aria-hidden style={{ fontSize: 15 }} />
      My nominations
      {waiting > 0 && (
        <span aria-hidden style={{
          minWidth: 20, height: 20, padding: '0 6px', marginLeft: -2, boxSizing: 'border-box', borderRadius: 999, display: 'inline-flex',
          alignItems: 'center', justifyContent: 'center', background: '#fffbeb', color: '#b45309', fontSize: 12, fontWeight: 700,
          fontVariantNumeric: 'tabular-nums',
        }}>
          {fmtPts(waiting)}
        </span>
      )}
    </Link>
  );
}

function StepOne({ teacherId, options, mine }: { teacherId: string; options: RequestOptions; mine: MyPointsRequest[] | undefined }) {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const { hasModule, hasView } = usePermissions();
  const canOpenStaffPoints = hasModule(MODULES.HR) && (hasView('HR_POINTS_GRANT') || hasView('HR_SEE_ALL_STAFF'));
  // The recent colleagues and the company's order of values don't hold the page up.
  const settings = useQuery({ queryKey: ['settings'], queryFn: fetchSettings });
  const recentIds = recentColleagueIds(mine ?? []);

  const [start] = useState(() => loadDraft(teacherId, options));
  const [who, setWho] = useState<Who>(start.who);
  const [colleague, setColleague] = useState(start.colleague);
  const [ruleId, setRuleId] = useState(start.ruleId);
  // A colleague picked from Find who isn't among the recent ones: takes the first colleague slot.
  const [extra, setExtra] = useState<string | null>(start.colleague || null);
  const [finding, setFinding] = useState(false);
  // A picked colleague a reload took away (no one can approve for them now, or gone): the pick clears, with why.
  const [lost, setLost] = useState<string | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [term, setTerm] = useState('');
  const focusAfter = useRef<string | null>(null);
  const radios = useRef(new Map<string, HTMLElement>());
  useEffect(() => { saveDraft(teacherId, { ...start, who, colleague, ruleId }); }, [teacherId, start, who, colleague, ruleId]);
  // After Find closes: the focus goes to the picked avatar, once it's drawn.
  useEffect(() => {
    if (!focusAfter.current) return;
    radios.current.get(focusAfter.current)?.focus();
    focusAfter.current = null;
  });

  const whoWhy = whoReasons(options);
  const recentShown = colleagueSlots(options.colleagues, recentIds, null);
  const slots = extra && !recentShown.some(c => c.teacherId === extra) ? colleagueSlots(options.colleagues, recentIds, extra) : recentShown;
  const self = who === 'self';
  const picked: RequestColleague | null = !self && colleague ? options.colleagues.find(c => c.teacherId === colleague && isPickable(c)) ?? null : null;
  useEffect(() => {
    if (self || !colleague || picked) return;
    const was = options.colleagues.find(c => c.teacherId === colleague);
    setLost(was ? `No one can approve happiness points for ${was.name} now. Choose someone else.` : 'That colleague can’t be nominated now. Choose someone else.');
    setColleague('');
  }, [self, colleague, picked, options.colleagues]);
  const chosen = self || !!picked;
  const canGrant = picked?.blocked === 'canGrant';
  const personId = self ? teacherId : picked?.teacherId ?? '';

  // Rules open to this Who and the values over them. Values always show; activities only once a value is picked.
  const rulesForWho = options.rules.filter(r => allowsWho(r, who));
  const companyOrder = (readCoreValues(settings.data?.company_core_values) ?? []).map(v => v.name);
  const filters = valueFilters(rulesForWho, companyOrder);
  const showFilters = filters.length >= 1;
  const valueParam = params.get('value');
  const active = showFilters ? filters.find(f => f.name === valueParam) ?? null : null;
  const setValue = (name: string | null) => setParams(p => {
    const next = new URLSearchParams(p);
    if (name) next.set('value', name); else next.delete('value');
    return next;
  }, { replace: true });
  // Changing Who can take the picked value's tile away: the value clears.
  useEffect(() => { if (valueParam && !active) setValue(null); });
  // A draft with an activity but no ?value= (e.g. step 2 opened on its own): opens on that activity's value, once the
  // company's order of values is known.
  const seeded = useRef(false);
  useEffect(() => {
    if (seeded.current || settings.isPending) return;
    seeded.current = true;
    const rule = options.rules.find(r => r.id === ruleId);
    if (valueParam || !rule || !showFilters) return;
    const first = valueFilters([rule], companyOrder)[0];
    if (first && filters.some(f => f.name === first.name)) setValue(first.name);
  });
  const showActivities = rulesForWho.length === 0 || !!active;
  const pickValue = (f: ValueFilter) => {
    const next = active?.name === f.name ? null : f;
    if (ruleId && !next?.ruleIds.includes(ruleId)) setRuleId('');
    if (!next) { setTerm(''); setSearchOpen(false); }
    setValue(next?.name ?? null);
  };

  const typed = term.trim().toLowerCase();
  const list = rulesForWho
    .filter(r => !active || active.ruleIds.includes(r.id))
    .filter(r => !typed || r.label.toLowerCase().includes(typed))
    .sort(byMostPoints);

  const pickSelf = () => { if (whoWhy.self) return; setLost(null); setWho('self'); };
  const pickColleague = (id: string) => { if (whoWhy.colleague) return; setLost(null); setWho('colleague'); setColleague(id); };
  const found = (id: string) => {
    setFinding(false);
    if (!recentShown.some(c => c.teacherId === id)) setExtra(id);
    pickColleague(id);
    focusAfter.current = id;
  };
  const clearSearch = () => { setTerm(''); setSearchOpen(false); };
  const open = (rule: RequestableRule) => {
    setRuleId(rule.id);
    saveDraft(teacherId, { ...start, who, colleague, ruleId: rule.id });
    navigate(`/teachers/${teacherId}/rewards/requests/new/details`, { state: { fromStep1: true, value: active?.name ?? null } });
  };

  // A pick just lost says why first: it is about what they chose, the others are standing reasons.
  const whoReason = lost ?? whoWhy.colleague ?? whoWhy.self;
  const rowsOff = !chosen || canGrant;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      <WhoSection options={options} slots={slots} self={self} colleague={colleague} whoWhy={whoWhy} radios={radios.current}
        onSelf={pickSelf} onColleague={pickColleague} onFind={() => setFinding(true)} describedBy={whoReason || canGrant ? WHO_LINE : undefined}
        below={(whoReason || canGrant) && (
          <div id={WHO_LINE}>
            {whoReason && <span style={{ display: 'block', marginTop: 8, fontSize: 13, color: RC.muted }}>{whoReason}</span>}
            {canGrant && picked && <CanGrantLine name={picked.name} teacherId={picked.teacherId} canOpenStaffPoints={canOpenStaffPoints} />}
          </div>
        )} />

      {showFilters && (
        <section aria-labelledby="nominate-values">
          <h2 id="nominate-values" style={sectionLabelStyle}>Core values</h2>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 12 }}>
            {filters.map(f => <ValueTileButton key={f.name} filter={f} on={active?.name === f.name} onClick={() => pickValue(f)} />)}
          </div>
        </section>
      )}

      {showActivities && <section aria-labelledby="nominate-activities">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, height: 44, margin: '-12px 0 -4px' }}>
          <h2 id="nominate-activities" style={{ ...sectionLabelStyle, margin: 0 }}>Activities</h2>
          <span style={{ minWidth: 24, height: 24, padding: '0 8px', boxSizing: 'border-box', borderRadius: 999, background: STAFF.lilac, color: STAFF.violetText, fontSize: 13, fontWeight: 700, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontVariantNumeric: 'tabular-nums' }}>
            {list.length}
          </span>
          <span style={{ flex: 1 }} />
          <button type="button" aria-label="Search activities" aria-expanded={searchOpen} onClick={() => { if (searchOpen) { setTerm(''); setSearchOpen(false); } else setSearchOpen(true); }}
            style={{ width: 44, height: 44, marginRight: -10, border: 'none', background: 'none', color: RC.accent, fontSize: 17, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <FontAwesomeIcon icon={faMagnifyingGlass} />
          </button>
        </div>
        {searchOpen && <ActivitySearch term={term} onChange={setTerm} onClose={() => { setTerm(''); setSearchOpen(false); }} />}
        {!chosen && rulesForWho.length > 0 && <p id={ACTIVITIES_LINE} style={{ margin: '0 0 12px', fontSize: 13, color: RC.muted }}>Choose who first.</p>}
        {rulesForWho.length === 0 ? <EmptyCard>No activities yet.</EmptyCard>
          : list.length === 0 ? (
            <div style={{ ...card, padding: 20 }}>
              <p style={{ margin: 0, fontSize: 15, color: RC.body }}>No activities match “{term.trim()}”.</p>
              <button type="button" onClick={clearSearch} style={{ ...smallTextButton, marginTop: 4, marginLeft: -8 }}>Clear search</button>
            </div>
          ) : (
            <ul style={{ ...card, listStyle: 'none', margin: 0, padding: '0 16px' }}>
              {list.map((r, i) => {
                const why = rowsOff ? null : ruleBlockedWhy(options, personId, r, who, picked?.name);
                return <ActivityRow key={r.id} rule={r} first={i === 0} off={rowsOff || !!why} why={why}
                  describedBy={!chosen ? ACTIVITIES_LINE : undefined} onOpen={() => open(r)} />;
              })}
            </ul>
          )}
      </section>}

      {finding && <FindColleagueSheet colleagues={options.colleagues} recentIds={recentIds} onPick={found} onClose={() => setFinding(false)} />}
    </div>
  );
}

const smallTextButton: CSSProperties = {
  minHeight: 44, padding: '0 8px', border: 'none', background: 'none', color: RC.accent, fontSize: 13, fontWeight: 700, fontFamily: 'inherit', cursor: 'pointer',
};

/** Who — one card: a radio group of avatars (arrow keys move and pick), then Find, the only way to the others. */
function WhoSection({ options, slots, self, colleague, whoWhy, radios, onSelf, onColleague, onFind, describedBy, below }: {
  options: RequestOptions; slots: RequestColleague[]; self: boolean; colleague: string; whoWhy: Record<Who, string | null>;
  radios: Map<string, HTMLElement>; onSelf: () => void; onColleague: (id: string) => void; onFind: () => void;
  describedBy?: string; below: ReactNode;
}) {
  const { isMobile } = useIsMobile();
  const size = isMobile ? 52 : 56;
  const colleaguesOff = !!whoWhy.colleague || !options.colleagues.length;
  const shortNames = shownNames(slots);
  const items: { key: string; nominee: Nominee; name: string; shown: string; off: boolean; on: boolean; pick: () => void }[] = [
    { key: 'self', nominee: { kind: 'self' }, name: 'Myself', shown: 'Myself', off: !!whoWhy.self, on: self, pick: onSelf },
    ...slots.map((c, i) => ({
      key: c.teacherId, nominee: { kind: 'colleague' as const, colleague: c }, name: colleagueLabel(c), shown: shortNames[i], off: colleaguesOff,
      on: !self && colleague === c.teacherId, pick: () => onColleague(c.teacherId),
    })),
  ];
  const focusable = items.find(x => x.on && !x.off) ?? items.find(x => !x.off);
  const move = (e: KeyboardEvent, from: number) => {
    const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    for (let i = 1; i <= items.length; i++) {
      const next = items[(from + step * i + items.length * i) % items.length];
      if (!next.off) { next.pick(); radios.get(next.key)?.focus(); return; }
    }
  };
  const nameStyle = (on: boolean, off: boolean): CSSProperties => ({
    maxWidth: '100%', fontSize: 12, lineHeight: '16px', fontWeight: on ? 700 : 400, color: off ? RC.muted : on ? RC.heading : RC.sub,
    whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
  });
  const slot: CSSProperties = { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, minWidth: 0, WebkitTapHighlightColor: 'transparent' };
  return (
    <section aria-labelledby="nominate-who">
      <h2 id="nominate-who" style={sectionLabelStyle}>Who</h2>
      <div style={{ ...card, padding: '12px 16px' }}>
        {/* Five equal columns: the radio group takes the first ones, Find (a button, not a choice) the next. */}
        <div style={{
          display: 'grid', gridTemplateColumns: isMobile ? 'repeat(5, minmax(0, 1fr))' : 'repeat(5, minmax(0, 96px))',
          justifyContent: 'start', height: size + 6 + 16,
        }}>
          <div role="radiogroup" aria-labelledby="nominate-who" aria-describedby={describedBy} style={{
            gridColumn: `1 / span ${items.length}`, minWidth: 0, display: 'grid', gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))`,
          }}>
            {items.map((x, i) => (
              <div key={x.key} ref={el => { if (el) radios.set(x.key, el); else radios.delete(x.key); }}
                role="radio" aria-checked={x.on} aria-disabled={x.off || undefined} aria-label={x.name}
                tabIndex={focusable?.key === x.key ? 0 : -1}
                onClick={() => { if (!x.off) x.pick(); }} onKeyDown={e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); if (!x.off) x.pick(); } else move(e, i); }}
                style={{ ...slot, borderRadius: 12, cursor: x.off ? 'default' : 'pointer', outlineOffset: 2 }}>
                <span style={{ position: 'relative', borderRadius: 999, boxShadow: x.on ? PICKED_RING : undefined }}>
                  <NomineeAvatar nominee={x.nominee} size={size} off={x.off} />
                  {x.on && <PickedBadge color={RC.accent} size={18} style={{ right: -3, bottom: -3 }} />}
                </span>
                <span style={nameStyle(x.on, x.off)}>{x.shown}</span>
              </div>
            ))}
          </div>
          <button type="button" onClick={onFind} disabled={colleaguesOff} aria-label="Find a colleague" style={{
            ...slot, padding: 0, border: 'none', background: 'none', fontFamily: 'inherit', cursor: colleaguesOff ? 'default' : 'pointer',
          }}>
            <span aria-hidden style={{
              width: size, height: size, boxSizing: 'border-box', borderRadius: 999, border: `1.5px dashed ${STAFF.chevron}`,
              background: colleaguesOff ? STAFF.tileFill : STAFF.card,
              display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18, color: colleaguesOff ? STAFF.dusk : RC.accent,
            }}>
              <FontAwesomeIcon icon={faMagnifyingGlass} />
            </span>
            <span aria-hidden style={nameStyle(false, colleaguesOff)}>Find</span>
          </button>
        </div>
      </div>
      {below}
    </section>
  );
}

/** Each shown colleague's first name ("Jasmine (demo)" → "Jasmine"); the full name where two would share one. */
function shownNames(colleagues: RequestColleague[]): string[] {
  const first = colleagues.map(c => c.name.trim().split(/\s+/)[0] ?? c.name);
  return colleagues.map((c, i) => (first.filter(f => f.toLowerCase() === first[i].toLowerCase()).length > 1 ? c.name : first[i]));
}

/** A core value as a filter: white with the hairline (the page wash would swallow a tint), its colour on the icon tile. */
function ValueTileButton({ filter, on, onClick }: { filter: ValueFilter; on: boolean; onClick: () => void }) {
  const c = valueColours(filter);
  return (
    <button type="button" aria-pressed={on} onClick={onClick} style={{
      position: 'relative', display: 'flex', alignItems: 'center', gap: 10, minHeight: 72, padding: on ? '11px' : '12px',
      background: '#fff', border: on ? `2px solid ${c.color}` : `1px solid ${RC.border}`, borderRadius: 14, textAlign: 'left',
      fontFamily: 'inherit', cursor: 'pointer', boxSizing: 'border-box', minWidth: 0,
    }}>
      <span aria-hidden style={{ width: 36, height: 36, borderRadius: STAFF_RADIUS.pill, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', background: c.background, color: c.color, fontSize: 16 }}>
        <FontAwesomeIcon icon={valueIcon(filter)} />
      </span>
      <span lang="en" style={{ minWidth: 0, fontSize: 14, fontWeight: 700, color: RC.heading, lineHeight: 1.25, overflow: 'hidden', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflowWrap: 'break-word', hyphens: 'auto' }}>
        {filter.name}
      </span>
      {on && <PickedBadge color={c.color} style={{ top: -8, right: -8 }} />}
    </button>
  );
}

function ActivitySearch({ term, onChange, onClose }: { term: string; onChange: (t: string) => void; onClose: () => void }) {
  const box = useRef<HTMLInputElement>(null);
  useEffect(() => { box.current?.focus(); }, []);
  return (
    <div style={{ position: 'relative', marginBottom: 12 }}>
      <FontAwesomeIcon icon={faMagnifyingGlass} aria-hidden style={{ position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)', fontSize: 15, color: RC.muted, pointerEvents: 'none' }} />
      <input ref={box} type="text" value={term} onChange={e => onChange(e.target.value)} onKeyDown={e => { if (e.key === 'Escape') onClose(); }}
        // The edge's colour comes from main.tsx's staff field rules.
        placeholder="Search activities" aria-label="Search activities" style={{
          width: '100%', height: 44, padding: '0 44px 0 40px', fontSize: 16, fontFamily: 'inherit', boxSizing: 'border-box',
          border: `1px solid ${STAFF.chevron}`, borderRadius: STAFF_RADIUS.pill, outline: 'none', color: RC.heading, background: '#fff',
        }} />
      <button type="button" aria-label="Clear and close the search" onClick={onClose} style={{
        position: 'absolute', right: 0, top: 0, width: 44, height: 44, border: 'none', background: 'none', color: RC.muted, cursor: 'pointer',
        display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 15,
      }}>
        <FontAwesomeIcon icon={faXmark} />
      </button>
    </div>
  );
}

/**
 * One activity: its name, its points, ›. Off until someone is picked, or at a limit for them (the reason under it). An
 * activity that requires evidence says so in the same slot while it can be picked (ADR 0081).
 */
function ActivityRow({ rule, first, off, why, describedBy, onOpen }: {
  rule: RequestableRule; first: boolean; off: boolean; why: string | null; describedBy?: string; onOpen: () => void;
}) {
  const whyId = `nominate-why-${rule.id}`;
  return (
    <li style={{ borderTop: first ? 'none' : `1px solid ${RC.hairline}` }}>
      <button type="button" className="kc-press-row kc-hover-tint" aria-disabled={off || undefined} aria-describedby={why ? whyId : describedBy}
        onClick={() => { if (!off) onOpen(); }} style={{
          width: 'calc(100% + 32px)', display: 'flex', alignItems: 'center', gap: 12, minHeight: 52, padding: '10px 16px', margin: '0 -16px', boxSizing: 'border-box',
          border: 'none', background: 'none', textAlign: 'left', fontFamily: 'inherit', cursor: off ? 'default' : 'pointer',
        }}>
        <span style={{ flex: 1, minWidth: 0 }}>
          <span style={{ display: 'block', fontSize: 15, fontWeight: 600, color: off ? RC.muted : STAFF.ink, overflowWrap: 'anywhere' }}>{rule.label}</span>
          {why ? <span id={whyId} style={{ display: 'block', marginTop: 2, fontSize: 13, color: RC.muted }}>{why}</span>
            : rule.evidenceRequired && !off && (
              <span style={{ display: 'flex', alignItems: 'center', gap: 4, marginTop: 2, fontSize: 13, color: RC.muted }}>
                <FontAwesomeIcon icon={faPaperclip} aria-hidden style={{ fontSize: 11 }} /> Evidence needed
              </span>
            )}
        </span>
        <span style={{ fontSize: 15, fontWeight: 800, color: off ? RC.muted : RC.accent, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>+{fmtPts(rule.amount)} pts</span>
        {!off && <FontAwesomeIcon icon={faChevronRight} aria-hidden style={{ fontSize: 12, color: RC.muted }} />}
      </button>
    </li>
  );
}
