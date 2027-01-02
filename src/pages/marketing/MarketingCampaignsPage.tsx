import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faPlus, faTrash, faPen, faBullhorn, faUsers } from '@fortawesome/free-solid-svg-icons';
import {
  fetchMarketingCampaigns, createMarketingCampaign, updateMarketingCampaign, deleteMarketingCampaign,
  MarketingCampaignRecord,
} from '../../api/marketing-campaigns.js';
import { useToast } from '../../components/common/Toast.js';
import { useDeleteDialog } from '../../components/common/DeleteDialog.js';
import LoadingSpinner from '../../components/common/LoadingSpinner.js';
import FormModal from '../../components/common/FormModal.js';
import RowMenu from '../../components/common/RowMenu.js';
import { PillSelect } from '../../components/common/FilterPill.js';
import { useIsMobile } from '../../hooks/useIsMobile.js';

// Marketing campaigns — each has a promo code parents can enter on the
// public enquiry form, valid only while today falls within
// [startDate, endDate]. Same list+modal shape as the Settings catalog
// pages (e.g. MissionCategoriesPage.tsx), just living under the Marketing
// nav module instead of Settings since campaigns get created/retired as
// day-to-day marketing work, not config set once and left alone.

const C = {
  bg: '#f8fafc',
  card: '#ffffff',
  cardBorder: '#eef0f4',
  hairline: '#e2e8f0',
  text: '#0f172a',
  textSub: '#475569',
  muted: '#64748b',
  mutedSoft: '#64748b',
  primary: '#5a67d8',
  primarySoft: '#eef2ff',
  danger: '#dc2626',
};
const RADIUS = 14;
const RADIUS_SM = 8;
const SHADOW = '0 1px 2px rgba(15, 23, 42, 0.04), 0 4px 16px rgba(15, 23, 42, 0.06)';

type Status = 'upcoming' | 'active' | 'ended';

// Calendar-date string ("YYYY-MM-DD"), anchored to Malaysia time rather
// than whatever timezone the browser/server happens to be in — this app
// has exactly one school, in one timezone, so "today" should mean Malaysia's
// today regardless of who's viewing the page from where. Comparing these
// as plain strings (not JS Date instants) sidesteps a real bug: comparing
// `new Date()` (local midnight) against `new Date(c.startDate)` (UTC
// midnight, since that's how the API serializes it) put the two several
// hours apart depending on timezone offset, which made a campaign starting
// "today" show as "Upcoming" for its entire first calendar day in MYT
// (UTC+8 pushes the stored UTC-midnight instant 8h past local midnight).
function todayStr() {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kuala_Lumpur' });
}

function statusOf(c: MarketingCampaignRecord): Status {
  const today = todayStr();
  const start = c.startDate.slice(0, 10);
  const end = c.endDate.slice(0, 10);
  if (today < start) return 'upcoming';
  if (today > end) return 'ended';
  return 'active';
}

const STATUS_STYLE: Record<Status, { label: string; section: string; bg: string; color: string; tileBg: string; tileFg: string }> = {
  active:   { label: 'Active',   section: 'Active now', bg: '#dcfce7', color: '#166534', tileBg: '#dcfce7', tileFg: '#16a34a' },
  upcoming: { label: 'Upcoming', section: 'Upcoming',   bg: '#fef9c3', color: '#854d0e', tileBg: '#fef9c3', tileFg: '#ca8a04' },
  ended:    { label: 'Ended',    section: 'Ended',      bg: '#f1f5f9', color: '#64748b', tileBg: '#f1f5f9', tileFg: '#94a3b8' },
};
const STATUS_ORDER: Status[] = ['active', 'upcoming', 'ended'];

// Whole calendar days from a to b ("YYYY-MM-DD" strings) — UTC maths on
// date-only values, so no DST/timezone drift creeps into the count.
function dayDiff(a: string, b: string) {
  const ms = (s: string) => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10));
  return Math.round((ms(b) - ms(a)) / 86_400_000);
}
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;

// "Ends in 3 days" / "Starts tomorrow" / "Ended 4 days ago" — the one
// piece of timing the list is scanned for.
function timingOf(c: MarketingCampaignRecord, status: Status) {
  const today = todayStr();
  const start = c.startDate.slice(0, 10);
  const end = c.endDate.slice(0, 10);
  if (status === 'upcoming') {
    const d = dayDiff(today, start);
    return d === 1 ? 'Starts tomorrow' : `Starts in ${plural(d, 'day')}`;
  }
  if (status === 'ended') {
    const d = dayDiff(end, today);
    return d === 1 ? 'Ended yesterday' : `Ended ${plural(d, 'day')} ago`;
  }
  const left = dayDiff(today, end);
  return left === 0 ? 'Ends today' : left === 1 ? 'Ends tomorrow' : `Ends in ${plural(left, 'day')}`;
}

// Share of the campaign's date range already elapsed (inclusive days), 0–1.
function progressOf(c: MarketingCampaignRecord) {
  const start = c.startDate.slice(0, 10);
  const total = dayDiff(start, c.endDate.slice(0, 10)) + 1;
  const done = dayDiff(start, todayStr()) + 1;
  return Math.min(1, Math.max(0, done / total));
}

// Within each status, the order that answers "what needs my attention":
// active ending soonest, upcoming starting soonest, ended most recent.
function sortForStatus(list: MarketingCampaignRecord[], status: Status) {
  const key = (c: MarketingCampaignRecord) => (status === 'upcoming' ? c.startDate : c.endDate).slice(0, 10);
  return [...list].sort((a, b) => status === 'ended' ? key(b).localeCompare(key(a)) : key(a).localeCompare(key(b)));
}

type Filter = 'all' | Status;

function fmtDate(d: string) {
  return new Date(d).toLocaleDateString('en-MY', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kuala_Lumpur' });
}

export default function MarketingCampaignsPage() {
  const qc = useQueryClient();
  const { showToast } = useToast();
  const { confirm } = useDeleteDialog();
  const { isMobile } = useIsMobile();

  const { data: campaigns = [], isLoading } = useQuery({
    queryKey: ['marketing-campaigns'],
    queryFn: fetchMarketingCampaigns,
  });

  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<MarketingCampaignRecord | null>(null);
  // Opens on what's live right now — the question this page is usually
  // visited to answer. The other tabs are one click away.
  const [filter, setFilter] = useState<Filter>('active');

  const byStatus: Record<Status, MarketingCampaignRecord[]> = { active: [], upcoming: [], ended: [] };
  for (const c of campaigns) byStatus[statusOf(c)].push(c);
  const shownStatuses = filter === 'all' ? STATUS_ORDER : [filter];
  const shownCount = shownStatuses.reduce((n, st) => n + byStatus[st].length, 0);

  const invalidate = () => qc.invalidateQueries({ queryKey: ['marketing-campaigns'] });

  const onSave = async (payload: { name: string; code: string; startDate: string; endDate: string }, isEdit: boolean) => {
    try {
      if (isEdit) {
        await updateMarketingCampaign(editing!.id, { name: payload.name, startDate: payload.startDate, endDate: payload.endDate });
        showToast('Campaign updated');
      } else {
        await createMarketingCampaign(payload);
        showToast('Campaign added');
      }
      invalidate();
      setEditorOpen(false); setEditing(null);
    } catch (e: any) {
      const msg = (() => { try { return JSON.parse(e?.message)?.message ?? e.message; } catch { return e?.message ?? 'Save failed'; } })();
      showToast(msg, 'error');
      throw e;
    }
  };

  const onDelete = async (c: MarketingCampaignRecord) => {
    await confirm({
      entityType: 'campaign',
      entityName: c.name,
      consequence: 'Its promo code will stop working on the enquiry form. Leads that already used it keep their record.',
      onConfirm: async () => {
        try {
          await deleteMarketingCampaign(c.id);
          invalidate();
          showToast('Campaign deleted');
        } catch (e: any) {
          const msg = (() => { try { return JSON.parse(e?.message)?.message ?? e.message; } catch { return e?.message ?? 'Delete failed'; } })();
          showToast(msg, 'error');
          throw e;
        }
      },
    });
  };

  const filters = ['all', ...STATUS_ORDER] as Filter[];
  const countOf = (f: Filter) => f === 'all' ? campaigns.length : byStatus[f].length;
  const labelOf = (f: Filter) => f === 'all' ? 'All' : STATUS_STYLE[f].label;

  return (
    <div className="m-pad" style={s.page}>
      <div style={s.inner}>
        <div style={s.titleRow}>
          <h1 style={s.heading}>Campaigns</h1>
          <button onClick={() => { setEditing(null); setEditorOpen(true); }} style={{ ...s.primaryBtn, ...(isMobile ? { minHeight: 44 } : {}) }}>
            <FontAwesomeIcon icon={faPlus} style={{ marginRight: 6 }} />
            Add campaign
          </button>
        </div>

        {isMobile && campaigns.length > 0 && (
          <div style={{ display: 'flex', width: '100%', margin: '0 0 16px' }}>
            <PillSelect prefix="Show" grow value={filter} onChange={v => setFilter(v as Filter)}
              options={filters.map(f => ({ value: f, label: `${labelOf(f)} · ${countOf(f)}` }))} />
          </div>
        )}

        <div style={isMobile ? { ...s.card, padding: 0, overflow: 'hidden' } : s.card}>
          {campaigns.length > 0 && !isMobile && (
            <div style={s.filterBar} role="tablist" aria-label="Filter campaigns by status">
              {filters.map(f => {
                const on = filter === f;
                return (
                  <button key={f} role="tab" aria-selected={on} onClick={() => setFilter(f)} style={filterBtnStyle(on)}>
                    {f !== 'all' && <span style={{ ...s.dot, background: STATUS_STYLE[f].tileFg }} />}
                    {labelOf(f)}
                    <span style={filterCountStyle(on)}>{countOf(f)}</span>
                  </button>
                );
              })}
            </div>
          )}

          {isLoading ? (
            <p style={{ padding: 24, color: C.mutedSoft, fontSize: 13 }}><LoadingSpinner /></p>
          ) : campaigns.length === 0 ? (
            <p style={{ padding: 24, textAlign: 'center', color: C.muted, fontSize: 13 }}>
              No campaigns configured yet.
            </p>
          ) : shownCount === 0 ? (
            <p style={{ padding: 24, textAlign: 'center', color: C.muted, fontSize: 13 }}>
              No {filter === 'all' ? '' : STATUS_STYLE[filter].label.toLowerCase() + ' '}campaigns.
            </p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: isMobile ? 0 : 18 }}>
              {shownStatuses.filter(st => byStatus[st].length > 0).map((st, sectionIndex) => (
                // Phone: hairline rows in the one card — a hairline above each section after the first.
                <section key={st} style={isMobile && sectionIndex > 0 ? { borderTop: `1px solid ${C.hairline}` } : undefined}>
                  {/* Section headers only in the All view — a filtered view
                      is already one status, so a header would just repeat
                      the selected tab. */}
                  {filter === 'all' && (
                    <div style={isMobile ? { ...s.sectionLabel, margin: 0, padding: '12px 16px 4px' } : s.sectionLabel}>
                      {STATUS_STYLE[st].section}
                      <span style={{ color: C.mutedSoft, fontWeight: 600 }}>{byStatus[st].length}</span>
                    </div>
                  )}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: isMobile ? 0 : 10 }}>
                    {sortForStatus(byStatus[st], st).map((c, rowIndex) => {
                      const onEdit = () => { setEditing(c); setEditorOpen(true); };
                      return isMobile
                        ? <CampaignPhoneRow key={c.id} campaign={c} status={st} first={rowIndex === 0} onEdit={onEdit} onDelete={() => onDelete(c)} />
                        : <CampaignRow key={c.id} campaign={c} status={st} onEdit={onEdit} onDelete={() => onDelete(c)} />;
                    })}
                  </div>
                </section>
              ))}
            </div>
          )}
        </div>
      </div>

      {editorOpen && (
        <CampaignEditorModal
          campaign={editing}
          onCancel={() => { setEditorOpen(false); setEditing(null); }}
          onSave={onSave}
        />
      )}
    </div>
  );
}

function CampaignRow({ campaign: c, status, onEdit, onDelete }: {
  campaign: MarketingCampaignRecord;
  status: Status;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const st = STATUS_STYLE[status];
  const ended = status === 'ended';
  return (
    <div style={{ ...s.row, background: ended ? '#fcfcfd' : '#fff' }}>
      <div style={{
        width: 40, height: 40, borderRadius: 12, flexShrink: 0,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        background: st.tileBg, color: st.tileFg, fontSize: 16,
      }}>
        <FontAwesomeIcon icon={faBullhorn} />
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <span style={{ fontSize: 14, fontWeight: 700, color: ended ? C.textSub : C.text }}>{c.name}</span>
          <span style={s.codeChip}>{c.code}</span>
          <span style={{ ...s.statusPill, background: st.bg, color: st.color }}>{st.label}</span>
        </div>
        <div style={{ fontSize: 12, color: C.mutedSoft, marginTop: 4, display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          <span>{fmtDate(c.startDate)} – {fmtDate(c.endDate)}</span>
          <span>·</span>
          <span style={{ color: ended ? C.mutedSoft : st.color, fontWeight: ended ? 500 : 600 }}>
            {timingOf(c, status)}
          </span>
        </div>
        {/* How far through its date range a live campaign is. */}
        {status === 'active' && (
          <div style={s.progressTrack} aria-hidden>
            <div style={{ ...s.progressFill, width: `${Math.round(progressOf(c) * 100)}%` }} />
          </div>
        )}
      </div>
      <div style={s.leadStat} title={`${c.leadCount} lead${c.leadCount === 1 ? '' : 's'} used this code`}>
        <span style={{ fontSize: 16, fontWeight: 700, color: c.leadCount > 0 ? C.text : C.mutedSoft }}>{c.leadCount}</span>
        <span style={{ fontSize: 11, color: C.mutedSoft, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
          <FontAwesomeIcon icon={faUsers} style={{ fontSize: 10 }} />
          {c.leadCount === 1 ? 'lead' : 'leads'}
        </span>
      </div>
      <div style={{ display: 'flex', gap: 4 }}>
        <button onClick={onEdit} style={s.iconBtn} aria-label="Edit" title="Edit">
          <FontAwesomeIcon icon={faPen} />
        </button>
        <button onClick={onDelete} style={{ ...s.iconBtn, color: C.danger }} aria-label="Delete" title="Delete">
          <FontAwesomeIcon icon={faTrash} />
        </button>
      </div>
    </div>
  );
}

/** Phone: a hairline row in the one card — no tile, no lead column; Edit / Delete behind a ⋯. The row itself opens nothing. */
function CampaignPhoneRow({ campaign: c, status, first, onEdit, onDelete }: {
  campaign: MarketingCampaignRecord;
  status: Status;
  first: boolean;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const st = STATUS_STYLE[status];
  const ended = status === 'ended';
  return (
    <div style={{ minHeight: 64, padding: '12px 16px', boxSizing: 'border-box', borderTop: first ? 'none' : `1px solid ${C.hairline}` }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <span style={{ flex: 1, minWidth: 0, overflowWrap: 'anywhere', fontSize: 15, fontWeight: 600, color: ended ? C.textSub : C.text }}>{c.name}</span>
        <RowMenu label={`Actions for ${c.name}`} title={c.name} items={[
          { icon: faPen, label: 'Edit…', onClick: onEdit },
          'separator',
          { icon: faTrash, label: 'Delete…', danger: true, onClick: onDelete },
        ]} />
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginTop: 4 }}>
        <span style={s.codeChip}>{c.code}</span>
        <span style={{ ...s.statusPill, fontSize: 12, background: st.bg, color: st.color }}>{st.label}</span>
      </div>
      <div style={{ marginTop: 4, fontSize: 13, color: C.muted }}>
        {fmtDate(c.startDate)} – {fmtDate(c.endDate)}
        {' · '}
        <span style={ended ? undefined : { color: st.color, fontWeight: 600 }}>{timingOf(c, status)}</span>
        {' · '}
        {plural(c.leadCount, 'lead')}
      </div>
      {status === 'active' && (
        <div style={s.progressTrack} aria-hidden>
          <div style={{ ...s.progressFill, width: `${Math.round(progressOf(c) * 100)}%` }} />
        </div>
      )}
    </div>
  );
}

function CampaignEditorModal({
  campaign, onCancel, onSave,
}: {
  campaign: MarketingCampaignRecord | null;
  onCancel: () => void;
  onSave: (payload: { name: string; code: string; startDate: string; endDate: string }, isEdit: boolean) => Promise<void>;
}) {
  const { isMobile } = useIsMobile();
  const [name, setName] = useState(campaign?.name ?? '');
  const [code, setCode] = useState(campaign?.code ?? '');
  const [startDate, setStartDate] = useState(campaign?.startDate.slice(0, 10) ?? todayStr());
  const [endDate, setEndDate] = useState(campaign?.endDate.slice(0, 10) ?? '');
  const [saving, setSaving] = useState(false);

  const isEdit = !!campaign;
  const problem = campaignProblem({ name, code, startDate, endDate, isEdit });
  const canSave = !problem;
  const input: React.CSSProperties = { ...modal.input, ...(isMobile ? { height: 44, fontSize: 16 } : {}) };

  const submit = async () => {
    if (!canSave) return;
    setSaving(true);
    try {
      await onSave({ name: name.trim(), code: isEdit ? campaign!.code : code.trim().toUpperCase(), startDate, endDate }, isEdit);
    } catch { /* error already toasted */ }
    finally { setSaving(false); }
  };

  return (
    <FormModal
      title={isEdit ? 'Edit campaign' : 'New campaign'}
      onClose={onCancel}
      primary={{ label: primaryLabel(isEdit, isMobile), onClick: submit, busy: saving, disabled: !canSave, hint: problem?.text }}
      problemText={problem?.text}
      problemTone={problem?.missing ? 'info' : 'error'}
    >
      <div style={modal.field}>
        <label style={modal.label}>Campaign name</label>
        <input
          type="text"
          value={name}
          onChange={e => setName(e.target.value)}
          placeholder="Chinese New Year 2026 — Facebook"
          style={input}
        />
      </div>

      <div style={modal.field}>
        <label style={modal.label}>Promo code</label>
        <input
          type="text"
          value={code}
          onChange={e => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ''))}
          disabled={isEdit}
          placeholder="CNY2026"
          style={{
            ...input,
            fontFamily: 'ui-monospace, SFMono-Regular, monospace',
            background: isEdit ? '#f8fafc' : '#fff',
            color: isEdit ? C.muted : C.text,
          }}
        />
      </div>

      <div className="m-stack" style={modal.row2}>
        <div style={modal.field}>
          <label style={modal.label}>Start date</label>
          <input type="date" value={startDate} onChange={e => setStartDate(e.target.value)} style={input} />
        </div>
        <div style={modal.field}>
          <label style={modal.label}>End date</label>
          <input type="date" value={endDate} onChange={e => setEndDate(e.target.value)} style={input} />
        </div>
      </div>
    </FormModal>
  );
}

/** The phone pop-up's header has room for one short word beside the title. */
function primaryLabel(isEdit: boolean, isMobile: boolean) {
  if (isMobile) return isEdit ? 'Save' : 'Add';
  return isEdit ? 'Save changes' : 'Add campaign';
}

/**
 * Why the campaign can't be saved yet, first that applies — or null. `missing`: a field still to fill in (the next
 * step, not a mistake), as against dates in the wrong order.
 */
function campaignProblem({ name, code, startDate, endDate, isEdit }: {
  name: string; code: string; startDate: string; endDate: string; isEdit: boolean;
}): { text: string; missing: boolean } | null {
  if (!name.trim()) return { text: 'Add a name.', missing: true };
  if (!isEdit && !/^[A-Z0-9_-]+$/.test(code)) return { text: 'Add a promo code.', missing: true };
  if (!startDate) return { text: 'Choose a start date.', missing: true };
  if (!endDate) return { text: 'Choose an end date.', missing: true };
  if (startDate > endDate) return { text: 'End date must be on or after the start date.', missing: false };
  return null;
}

const s: Record<string, React.CSSProperties> = {
  page: { padding: '28px 32px', fontFamily: 'system-ui, -apple-system, "Segoe UI", sans-serif', background: C.bg, minHeight: '100vh', color: C.text },
  inner: { maxWidth: 1100, margin: '0 auto' },
  titleRow: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 24 },
  heading: { margin: 0, fontSize: 24, fontWeight: 700, color: C.text, letterSpacing: '-0.02em' },
  card: {
    background: C.card, border: `1px solid ${C.cardBorder}`, borderRadius: RADIUS,
    padding: '22px 26px', boxShadow: SHADOW, marginBottom: 20,
  },
  primaryBtn: {
    padding: '8px 16px', borderRadius: 10, border: 'none',
    background: C.primary, color: '#fff', fontWeight: 600, fontSize: 13, cursor: 'pointer',
  },
  row: {
    display: 'flex', alignItems: 'center', gap: 14, padding: '14px 16px',
    border: `1px solid ${C.cardBorder}`, borderRadius: 12, background: '#fff',
  },
  iconBtn: {
    width: 30, height: 30, borderRadius: 8, border: `1px solid ${C.cardBorder}`,
    background: '#fff', cursor: 'pointer', color: C.muted, display: 'inline-flex',
    alignItems: 'center', justifyContent: 'center', fontSize: 12,
  },
  filterBar: {
    display: 'inline-flex', gap: 4, padding: 4, marginBottom: 16, flexWrap: 'wrap',
    background: '#f8fafc', border: `1px solid ${C.cardBorder}`, borderRadius: 10,
  },
  dot: { width: 7, height: 7, borderRadius: '50%', flexShrink: 0 },
  sectionLabel: {
    display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8,
    fontSize: 11, fontWeight: 700, color: C.muted, textTransform: 'uppercase', letterSpacing: '0.06em',
  },
  codeChip: {
    fontSize: 12, fontWeight: 700, color: C.textSub, letterSpacing: '0.02em',
    fontFamily: 'ui-monospace, SFMono-Regular, monospace',
    padding: '2px 8px', borderRadius: 6, background: '#f1f5f9',
  },
  statusPill: {
    fontSize: 10, fontWeight: 700, padding: '2px 8px', borderRadius: 6,
    textTransform: 'uppercase', letterSpacing: '0.04em',
  },
  progressTrack: { height: 4, borderRadius: 999, background: '#eef2f6', marginTop: 8, maxWidth: 320, overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: 999, background: '#22c55e' },
  leadStat: {
    display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 1,
    minWidth: 64, paddingRight: 8, fontVariantNumeric: 'tabular-nums',
  },
};

// Segmented status filter — selected tab is a white "raised" chip on the
// grey track (colour/background only; no lift effect).
const filterBtnStyle = (on: boolean): React.CSSProperties => ({
  display: 'inline-flex', alignItems: 'center', gap: 7,
  padding: '6px 12px', borderRadius: 7, cursor: 'pointer', fontFamily: 'inherit',
  fontSize: 13, fontWeight: 600,
  border: on ? `1px solid ${C.cardBorder}` : '1px solid transparent',
  background: on ? '#fff' : 'transparent',
  color: on ? C.text : C.muted,
  boxShadow: on ? '0 1px 2px rgba(15,23,42,0.06)' : 'none',
});
const filterCountStyle = (on: boolean): React.CSSProperties => ({
  fontSize: 11, fontWeight: 700, padding: '0 6px', borderRadius: 999, minWidth: 18, textAlign: 'center',
  background: on ? C.primarySoft : '#eef0f4', color: on ? C.primary : C.mutedSoft,
});

const modal: Record<string, React.CSSProperties> = {
  field: { marginBottom: 16 },
  label: { display: 'block', fontSize: 12, fontWeight: 600, color: C.textSub, marginBottom: 6, letterSpacing: '0.01em' },
  input: {
    width: '100%', padding: '10px 12px', fontSize: 13,
    border: `1px solid ${C.cardBorder}`, borderRadius: RADIUS_SM,
    outline: 'none', color: C.text, boxSizing: 'border-box',
  },
  row2: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0 12px' }, // no row gap: stacked on a phone, the fields' own margin spaces them
};
