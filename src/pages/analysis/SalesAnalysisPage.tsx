import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  ComposedChart, Bar, Line, XAxis, YAxis, Tooltip, ResponsiveContainer,
  CartesianGrid, PieChart, Pie, Cell,
} from 'recharts';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faXmark, faCalendar, faCircleInfo } from '@fortawesome/free-solid-svg-icons';
import { fetchSalesAnalytics, fetchLeadById } from '../../api/leads.js';
import { Lead } from '../../types/index.js';
import { getChannelColor, getAddressColor } from '../../utils/chartColors.js';
import LeadQuickViewModal from '../../components/leads/LeadQuickViewModal.js';
import LeadPhoneList from '../../components/analysis/LeadPhoneList.js';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import { FilterPillStyles, PillSelect } from '../../components/common/FilterPill.js';
import LoadingSpinner from '../../components/common/LoadingSpinner.js';

// ── Palette ───────────────────────────────────────────────────────
const C = {
  bg: '#f8fafc', card: '#ffffff', border: '#e2e8f0',
  text: '#0f172a', muted: '#64748b', faint: '#f8fafc',
  indigo: '#4f46e5', green: '#059669', red: '#dc2626',
  blue: '#5a79c8', slate: '#94a3b8',
};

const DONUT_PALETTE = ['#1e40af','#1d4ed8','#5a79c8','#3b82f6','#60a5fa','#93c5fd','#bfdbfe'];

const STATUS_META: Record<string, { label: string; bg: string; color: string }> = {
  ENROLLED: { label: 'Enrolled', bg: '#dcfce7', color: '#166534' },
  LOST:     { label: 'Lost',     bg: '#fee2e2', color: '#991b1b' },
};

const PAGE_SIZE_OPTIONS = [5, 15, 25, 50, 100];
const DEFAULT_PAGE_SIZE = 5;
const MONTH_LABELS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];

type FilterState = { type: 'address' | 'channel'; value: string } | null;

// ── Page ──────────────────────────────────────────────────────────
type SalesQuickViewTarget = { lead: Lead; status: 'ENROLLED' | 'LOST' };

export default function SalesAnalysisPage() {
  const { isMobile } = useIsMobile();
  const [editingLead, setEditingLead] = useState<SalesQuickViewTarget | null>(null);
  const [selectedYear, setSelectedYear] = useState<number | undefined>(undefined);
  const [selectedMonth, setSelectedMonth] = useState<number | null>(null);
  const [activeFilter, setActiveFilter] = useState<FilterState>(null);
  const [statusTab, setStatusTab] = useState<'ALL' | 'ENROLLED' | 'LOST'>('ALL');
  const [chartMode, setChartMode] = useState<'talks' | 'closed'>('closed');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);

  const { data, isLoading, isError } = useQuery({
    queryKey: ['sales-analytics', selectedYear],
    queryFn: () => fetchSalesAnalytics(selectedYear),
    // Reset filter/page on year change
    select: d => d,
  });

  if (isLoading) return <div style={s.centered}><LoadingSpinner /></div>;
  if (isError || !data) return <div style={s.centered}>Failed to load sales analytics.</div>;


  // ── Month-scoped leads (drives donuts + table) ──
  // Bucket by close date — backend ships `closedAt` per row (statusChangedAt,
  // falling back to submittedAt for legacy rows), and the chart is built
  // on the same axis, so the table stays in sync with the bar the admin
  // clicked on.
  const monthLeads = selectedMonth !== null
    ? data.leadsTable.filter(r => new Date(r.closedAt).getMonth() === selectedMonth)
    : data.leadsTable;

  // ── Address / channel breakdowns re-derived from month scope ──
  const deriveBreakdown = (leads: typeof data.leadsTable, key: 'addressLocation' | 'howDidYouKnow') => {
    const map = new Map<string, number>();
    for (const l of leads) { const v = l[key]; if (v) map.set(v, (map.get(v) ?? 0) + 1); }
    return Array.from(map.entries()).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value);
  };

  // ── Filtered + paginated leads ──
  // Closed-sales mode forces the table to only Enrolled rows so the table
  // axis matches the chart axis. The Enrolled/All/Lost tabs are only
  // meaningful in Sales Talks mode.
  const effectiveStatus: 'ALL' | 'ENROLLED' | 'LOST' = chartMode === 'closed' ? 'ENROLLED' : statusTab;
  const statusLeads = effectiveStatus === 'ALL' ? monthLeads : monthLeads.filter(r => r.status === effectiveStatus);
  const filteredLeads = activeFilter
    ? statusLeads.filter(r =>
        activeFilter.type === 'address'
          ? r.addressLocation === activeFilter.value
          : r.howDidYouKnow === activeFilter.value
      )
    : statusLeads;

  const sortedLeads = [...filteredLeads].sort((a, b) => {
    if (a.enrolmentYear !== b.enrolmentYear) return a.enrolmentYear - b.enrolmentYear;
    // Within same year: enrolled first, then lost
    const statusOrder = (s: string) => s === 'ENROLLED' ? 0 : 1;
    return statusOrder(a.status) - statusOrder(b.status);
  });
  const pageCount = Math.max(1, Math.ceil(sortedLeads.length / pageSize));
  const safePage  = Math.min(page, pageCount);
  const pagedLeads = sortedLeads.slice((safePage - 1) * pageSize, safePage * pageSize);

  const openLead = async (row: (typeof pagedLeads)[number]) => {
    try { const lead = await fetchLeadById(row.id); setEditingLead({ lead, status: row.status as 'ENROLLED' | 'LOST' }); } catch { /* ignore */ }
  };
  const statusBadge = (status: string) => {
    const sm = STATUS_META[status] ?? { label: status, bg: '#f1f5f9', color: C.muted };
    return <span style={{ ...s.badge, background: sm.bg, color: sm.color }}>{sm.label}</span>;
  };
  const tabBtnSize: React.CSSProperties = isMobile ? { minHeight: 36, padding: '0 14px' } : { padding: '5px 14px' };

  const handleSegmentClick = (type: 'address' | 'channel', value: string) => {
    setActiveFilter(prev => (prev?.type === type && prev?.value === value) ? null : { type, value });
    setPage(1);
  };

  const handleYearChange = (year: number | undefined) => {
    setSelectedYear(year);
    setSelectedMonth(null);
    setActiveFilter(null);
    setStatusTab('ALL');
    setPage(1);
  };

  const handleTabChange = (tab: 'ALL' | 'ENROLLED' | 'LOST') => {
    setStatusTab(tab);
    setPage(1);
  };

  const handleMonthClick = (payload: any) => {
    if (!payload?.activeLabel) return;
    const idx = MONTH_LABELS.indexOf(payload.activeLabel);
    if (idx === -1) return;
    const monthData = data.monthlyComparison[idx];
    if (chartMode === 'closed') {
      if (!monthData || monthData.enrolled === 0) return;
    } else {
      if (!monthData || (monthData.enrolled === 0 && monthData.lost === 0)) return;
    }
    setSelectedMonth(prev => prev === idx ? null : idx);
    setActiveFilter(null);
    if (chartMode === 'closed') setStatusTab('ENROLLED');
    else setStatusTab('ALL');
    setPage(1);
  };

  const chartFilteredLeads = chartMode === 'closed'
    ? monthLeads.filter((r: any) => r.status === 'ENROLLED')
    : monthLeads;
  const addressData = selectedMonth !== null || chartMode === 'closed'
    ? deriveBreakdown(chartFilteredLeads, 'addressLocation')
    : data.addressBreakdown.map(d => ({ name: d.location, value: d.count }));
  const channelData = selectedMonth !== null || chartMode === 'closed'
    ? deriveBreakdown(chartFilteredLeads, 'howDidYouKnow')
    : data.marketingChannelBreakdown.map(d => ({ name: d.channel, value: d.count }));

  return (
    <div style={{ ...s.page, ...(isMobile ? { padding: '20px 12px' } : {}) }}>
      <style>{`.recharts-wrapper, .recharts-wrapper svg, .recharts-wrapper *:focus { outline: none !important; } .sa-row:hover { background: #eef2fa !important; }`}</style>
      <FilterPillStyles />

      {/* ── Header ── */}
      <div style={{ ...s.header, ...(isMobile ? { flexDirection: 'column' } : {}) }}>
        <div>
          <h1 style={s.title}>Sales Analysis</h1>
        </div>
        <div style={s.filterWrap}>
          <PillSelect
            icon={faCalendar}
            value={String(selectedYear ?? new Date().getFullYear())}
            onChange={v => {
              const n = Number(v);
              handleYearChange(n === new Date().getFullYear() ? undefined : n);
            }}
            options={(() => {
              const now = new Date().getFullYear();
              return [now - 2, now - 1, now].map(y => ({
                value: String(y),
                label: y === now ? `${y} (current)` : String(y),
              }));
            })()}
          />
        </div>
      </div>

      {/* ── KPI strip ── */}
      {(() => {
        // KPIs follow the active filters (chartMode / selectedMonth /
        // activeFilter) — same set the donuts use, so "Top channel" /
        // "Top location" reflect whichever slice the user is viewing.
        // chartFilteredLeads already encodes chartMode + month; activeFilter
        // adds the donut-segment narrow.
        const kpiLeads = activeFilter
          ? chartFilteredLeads.filter(r =>
              activeFilter.type === 'address'
                ? r.addressLocation === activeFilter.value
                : r.howDidYouKnow === activeFilter.value)
          : chartFilteredLeads;

        const denom = kpiLeads.length;

        // Closing Rate deliberately does NOT use kpiLeads/chartFilteredLeads:
        // in "Closed Sales" mode, chartFilteredLeads is already pre-filtered
        // to ENROLLED-only, which would make enrolled/denom tautologically
        // 100% every time. The rate should stay stable across both tabs —
        // always (enrolled ÷ all attended sales talks) for the current
        // month + donut-segment scope — so it derives from monthLeads instead.
        const closingRateLeads = activeFilter
          ? monthLeads.filter(r =>
              activeFilter.type === 'address'
                ? r.addressLocation === activeFilter.value
                : r.howDidYouKnow === activeFilter.value)
          : monthLeads;
        const closingDenom = closingRateLeads.length;
        const kpiEnrolled = closingRateLeads.filter(r => r.status === 'ENROLLED').length;
        const kpiClosingPct = closingDenom > 0 ? Math.round((kpiEnrolled / closingDenom) * 100) : 0;

        // Returns every name tied for the top count, not just one — picking
        // an arbitrary winner on a tie silently hides the other equally-true
        // answers (e.g. two channels each driving 3 enrolments look like a
        // 3-way draw with Location, but a plain "top 1" pick would only
        // ever surface one of them).
        const tally = (key: 'addressLocation' | 'howDidYouKnow'): { names: string[]; count: number } | null => {
          const map = new Map<string, number>();
          for (const l of kpiLeads) { const v = l[key]; if (v) map.set(v, (map.get(v) ?? 0) + 1); }
          if (map.size === 0) return null;
          const maxCount = Math.max(...map.values());
          const names = [...map.entries()].filter(([, c]) => c === maxCount).map(([n]) => n);
          return { names, count: maxCount };
        };

        const topChannel = tally('howDidYouKnow');
        const topLocation = tally('addressLocation');
        const channelShare = topChannel && denom > 0 ? Math.round((topChannel.count / denom) * 100) : 0;
        const locationShare = topLocation && denom > 0 ? Math.round((topLocation.count / denom) * 100) : 0;
        const channelColor = topChannel ? getChannelColor(topChannel.names[0], 0) : C.blue;
        const locationColor = topLocation ? getAddressColor(topLocation.names[0], 0) : C.blue;

        const unit = chartMode === 'closed' ? 'enrolments' : 'sales talks';
        return (
          <div style={{ ...s.kpiStrip, gridTemplateColumns: isMobile ? '1fr' : 'repeat(4, 1fr)', gap: isMobile ? 10 : 16 }}>
            <KpiCard
              label="Closing Rate"
              value={`${kpiClosingPct}%`}
              accent={C.indigo}
              bar={{ fill: kpiClosingPct, color: C.indigo, title: `${kpiEnrolled} closed out of ${closingDenom} sales talks` }}
              breakdown={`${kpiEnrolled} closed out of ${closingDenom} sales talks`}
            />
            <KpiCard
              label="Total Sales Closed"
              value={data.enrolledLeads}
              accent={C.green}
              breakdown={`Enrolments to date in ${data.selectedYear}`}
            />
            <KpiCard
              label="Top Marketing Channel"
              value={<TieBreakerValue group={topChannel} color={channelColor} />}
              accent={channelColor}
              valueColor={topChannel ? channelColor : C.muted}
              bar={topChannel ? { fill: channelShare, color: channelColor, title: `${channelShare}% of ${unit}` } : undefined}
              breakdown={topChannel ? `${topChannel.count} ${unit} · ${channelShare}% share` : `No ${unit} yet`}
            />
            <KpiCard
              label="Top Location"
              value={<TieBreakerValue group={topLocation} color={locationColor} />}
              accent={locationColor}
              valueColor={topLocation ? locationColor : C.muted}
              bar={topLocation ? { fill: locationShare, color: locationColor, title: `${locationShare}% of ${unit}` } : undefined}
              breakdown={topLocation ? `${topLocation.count} ${unit} · ${locationShare}% share` : `No ${unit} yet`}
            />
          </div>
        );
      })()}

      {/* ── YoY monthly comparison ── */}
      <div style={s.card}>
        {/* Toggle centered */}
        <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 8 }}>
          <div style={{ display: 'flex', background: '#f1f5f9', borderRadius: 8, padding: 2 }}>
            <button onClick={() => { setChartMode('talks'); setStatusTab('ALL'); setSelectedMonth(null); setActiveFilter(null); setPage(1); }}
              style={{ padding: '6px 16px', fontSize: 12, fontWeight: chartMode === 'talks' ? 700 : 500, border: 'none', borderRadius: 6, cursor: 'pointer', background: chartMode === 'talks' ? '#fff' : 'transparent', color: chartMode === 'talks' ? C.text : C.muted, boxShadow: chartMode === 'talks' ? '0 1px 3px rgba(0,0,0,0.1)' : 'none', fontFamily: 'inherit' }}>
              Sales Talks
            </button>
            <button onClick={() => { setChartMode('closed'); setStatusTab('ENROLLED'); setSelectedMonth(null); setActiveFilter(null); setPage(1); }}
              style={{ padding: '6px 16px', fontSize: 12, fontWeight: chartMode === 'closed' ? 700 : 500, border: 'none', borderRadius: 6, cursor: 'pointer', background: chartMode === 'closed' ? '#fff' : 'transparent', color: chartMode === 'closed' ? C.green : C.muted, boxShadow: chartMode === 'closed' ? '0 1px 3px rgba(0,0,0,0.1)' : 'none', fontFamily: 'inherit' }}>
              Closed Sales
            </button>
          </div>
        </div>
        <div style={s.cardHeaderRow}>
          <div>
            <h2 style={s.cardTitle}>{chartMode === 'talks' ? 'Sales Talks' : 'Closed Sales'} by Month — Year over Year</h2>
            <p style={s.cardSub}>
              {selectedMonth !== null
                ? <><strong>{MONTH_LABELS[selectedMonth]}</strong> selected · click again to clear</>
                : <>{chartMode === 'talks' ? 'Enrolled + lost' : 'Enrolled students'} — {data.selectedYear} vs {data.prevYear} · click a bar to filter</>
              }
            </p>
          </div>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' as const }}>
            {selectedMonth !== null && (
              <button onClick={() => { setSelectedMonth(null); setActiveFilter(null); setPage(1); }} style={s.clearBtn}>
                <FontAwesomeIcon icon={faXmark} /> {MONTH_LABELS[selectedMonth]}
              </button>
            )}
            <div style={s.legendRow}>
              {chartMode === 'talks' && <span style={s.legendItem}><span style={{ ...s.dot, background: C.red }} /><span style={{ fontSize: 11, color: C.muted }}>Lost</span></span>}
              <span style={s.legendItem}><span style={{ ...s.dot, background: C.green }} /><span style={{ fontSize: 11, color: C.muted }}>Enrolled</span></span>
              <span style={s.legendItem}>
                <svg width={20} height={10} style={{ flexShrink: 0 }}>
                  <line x1={0} y1={5} x2={20} y2={5} stroke={C.slate} strokeWidth={2} strokeDasharray="4 3" />
                  <circle cx={10} cy={5} r={2.5} fill={C.slate} />
                </svg>
                <span style={{ fontSize: 11, color: C.muted }}>{data.prevYear}</span>
              </span>
            </div>
          </div>
        </div>
        <ResponsiveContainer width="100%" height={240}>
          <ComposedChart data={data.monthlyComparison.map((d: any) => ({ ...d, previous: chartMode === 'closed' ? d.previousClosed : d.previousTalks }))} margin={{ top: 8, right: 16, left: 0, bottom: 0 }} style={{ outline: 'none', cursor: 'pointer' }} onClick={handleMonthClick}>
            <CartesianGrid vertical={false} stroke={C.border} />
            <XAxis dataKey="month" tick={{ fontSize: 12, fill: C.muted }} axisLine={false} tickLine={false} />
            <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: C.muted }} axisLine={false} tickLine={false} width={26}
              domain={[0, Math.max(...data.monthlyComparison.map((d: any) => Math.max(d.enrolled + d.lost, d.previousTalks ?? 0))) + 1]} />
            <Tooltip
              cursor={{ fill: 'transparent' }}
              content={({ active, payload, label }: any) => {
                if (!active || !payload?.length) return null;
                const d = payload[0]?.payload;
                if (!d) return null;
                const enrolled = d.enrolled ?? 0;
                const lost = d.lost ?? 0;
                const prevE = d.prevEnrolled ?? 0;
                const prevL = d.prevLost ?? 0;
                return (
                  <div style={{ background: '#fff', border: `1px solid ${C.border}`, borderRadius: 8, padding: '8px 12px', fontSize: 12 }}>
                    <div style={{ fontWeight: 700, marginBottom: 6, color: C.text }}>{label}</div>
                    {chartMode === 'talks'
                      ? <div style={{ color: C.text }}>{data.selectedYear}: <strong>{enrolled + lost}</strong> ({enrolled} enrolled, {lost} lost)</div>
                      : <div style={{ color: C.green }}>{data.selectedYear}: <strong>{enrolled}</strong> enrolled</div>
                    }
                    {chartMode === 'talks'
                      ? <div style={{ color: C.muted }}>{data.prevYear}: {prevE + prevL} ({prevE} enrolled, {prevL} lost)</div>
                      : <div style={{ color: C.muted }}>{data.prevYear}: {prevE} enrolled</div>
                    }
                  </div>
                );
              }}
            />
            <Bar dataKey="enrolled" stackId="a" maxBarSize={36} name="enrolled" activeBar={false}
              shape={(props: any) => {
                const { x, y, width, height, index } = props;
                if (!height) return null;
                const hasLost = chartMode === 'talks' && data.monthlyComparison[index]?.lost > 0;
                const r = 4;
                const topR = hasLost ? 0 : r;
                // bottom bar: flat bottom, rounded top only if no lost above
                return <path d={`M${x + topR},${y} Q${x},${y} ${x},${y + topR} L${x},${y + height} L${x + width},${y + height} L${x + width},${y + topR} Q${x + width},${y} ${x + width - topR},${y} Z`} fill={props.fill} opacity={props.opacity} />;
              }}
              onClick={() => handleTabChange('ENROLLED')}
              label={({ x, y, width, height, index }: any) => {
                const v = data.monthlyComparison[index]?.enrolled ?? 0;
                if (!v) return null;
                if (height < 18) return <text key={`e-${x}`} x={x + width / 2} y={y - 4} textAnchor="middle" fill={C.green} fontSize={11} fontWeight={700}>{v}</text>;
                return <text key={`e-${x}`} x={x + width / 2} y={y + height / 2} textAnchor="middle" dominantBaseline="central" fill="#fff" fontSize={11} fontWeight={700}>{v}</text>;
              }}>
              {data.monthlyComparison.map((_, i) => (
                <Cell key={i} fill={C.green} opacity={selectedMonth === null || selectedMonth === i ? 1 : 0.35} />
              ))}
            </Bar>
            {chartMode === 'talks' && (
            <Bar dataKey="lost" stackId="a" maxBarSize={36} name="lost" activeBar={false}
              shape={(props: any) => {
                const { x, y, width, height } = props;
                if (!height) return null;
                const r = 4;
                return <path d={`M${x + r},${y} Q${x},${y} ${x},${y + r} L${x},${y + height} L${x + width},${y + height} L${x + width},${y + r} Q${x + width},${y} ${x + width - r},${y} Z`} fill={props.fill} opacity={props.opacity} />;
              }}
              onClick={() => handleTabChange('LOST')}
              label={({ x, y, width, height, index }: any) => {
                const v = data.monthlyComparison[index]?.lost ?? 0;
                if (!v) return null;
                if (height < 18) return <text key={`l-${x}`} x={x + width / 2} y={y - 4} textAnchor="middle" fill={C.red} fontSize={11} fontWeight={700}>{v}</text>;
                return <text key={`l-${x}`} x={x + width / 2} y={y + height / 2} textAnchor="middle" dominantBaseline="central" fill="#fff" fontSize={11} fontWeight={700}>{v}</text>;
              }}>
              {data.monthlyComparison.map((_: any, i: number) => (
                <Cell key={i} fill={C.red} opacity={selectedMonth === null || selectedMonth === i ? 1 : 0.35} />
              ))}
            </Bar>
            )}
            <Line dataKey="previous" stroke={C.slate} strokeWidth={2} strokeDasharray="5 4"
              dot={{ r: 3, fill: C.slate }} activeDot={{ r: 5 }} name="previous" />
          </ComposedChart>
        </ResponsiveContainer>
      </div>

      {/* ── Donuts row ── */}
      <div style={{ ...s.donutRow, ...(isMobile ? { gridTemplateColumns: '1fr', gap: 12 } : {}) }}>
        <DonutCard
          title="Leads by Address" sub="Click a segment to filter the table"
          data={addressData} filterType="address"
          activeValue={activeFilter?.type === 'address' ? activeFilter.value : undefined}
          onSegmentClick={handleSegmentClick}
          colorFn={getAddressColor}
        />
        <DonutCard
          title="Marketing Channel" sub="Click a segment to filter the table"
          data={channelData} filterType="channel"
          activeValue={activeFilter?.type === 'channel' ? activeFilter.value : undefined}
          onSegmentClick={handleSegmentClick}
          colorFn={getChannelColor}
        />
      </div>

      {/* ── Leads table ── */}
      <div style={s.card}>
        <div style={{ ...s.cardHeaderRow, marginBottom: 14 }}>
          <div>
            <h2 style={s.cardTitle}>Leads Detail</h2>
            <p style={{ margin: '2px 0 0', fontSize: 12, color: C.muted }}>
              {activeFilter
                ? <>Filtered by <strong>{activeFilter.value}</strong> · {filteredLeads.length} lead{filteredLeads.length !== 1 ? 's' : ''}</>
                : <>{effectiveStatus === 'ALL' ? 'All leads' : effectiveStatus === 'ENROLLED' ? 'Closed sales' : 'Lost sales'} · {selectedMonth !== null ? MONTH_LABELS[selectedMonth] + ' ' : ''}{data.selectedYear} — {filteredLeads.length} lead{filteredLeads.length !== 1 ? 's' : ''}</>
              }
            </p>
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            {/* Status tabs are only meaningful in Sales Talks mode; in
                Closed Sales mode the table is locked to Enrolled. */}
            {chartMode === 'talks' && (
              <div style={{ display: 'flex', borderRadius: 8, overflow: 'hidden', border: `1px solid ${C.border}` }}>
                <button
                  onClick={() => handleTabChange('ALL')}
                  style={{ ...tabBtnSize, fontSize: 12, fontWeight: 600, border: 'none', cursor: 'pointer', background: statusTab === 'ALL' ? C.indigo : C.card, color: statusTab === 'ALL' ? '#fff' : C.muted }}
                >
                  All
                </button>
                <button
                  onClick={() => handleTabChange('ENROLLED')}
                  style={{ ...tabBtnSize, fontSize: 12, fontWeight: 600, border: 'none', cursor: 'pointer', borderLeft: `1px solid ${C.border}`, background: statusTab === 'ENROLLED' ? C.green : C.card, color: statusTab === 'ENROLLED' ? '#fff' : C.muted }}
                >
                  Enrolled
                </button>
                <button
                  onClick={() => handleTabChange('LOST')}
                  style={{ ...tabBtnSize, fontSize: 12, fontWeight: 600, border: 'none', cursor: 'pointer', borderLeft: `1px solid ${C.border}`, background: statusTab === 'LOST' ? C.red : C.card, color: statusTab === 'LOST' ? '#fff' : C.muted }}
                >
                  Lost
                </button>
              </div>
            )}
            {activeFilter && (
              <button onClick={() => { setActiveFilter(null); setPage(1); }} style={s.clearBtn}>
                <FontAwesomeIcon icon={faXmark} /> Clear filter
              </button>
            )}
          </div>
        </div>
        {/* Reserve height for a full page so navigating doesn't shift the
            pagination bar. Per-row ~40px, header 40px, dividers ~40 each. */}
        {isMobile ? (
          <LeadPhoneList
            bleed={24}
            rows={pagedLeads.map(row => ({
              id: row.id,
              enrolmentYear: row.enrolmentYear,
              name: row.childName,
              badge: statusBadge(row.status),
              meta: [row.age != null ? `Age ${row.age}` : null, row.addressLocation, row.howDidYouKnow],
              note: row.notes,
              onOpen: () => openLead(row),
            }))}
          />
        ) : (
        <div style={{ overflowX: 'auto', minHeight: 40 + pageSize * 40 + 120 }}>
          <table style={{ ...s.table, tableLayout: 'fixed' as const }}>
            <colgroup>
              <col style={{ width: '22%' }} />
              <col style={{ width: '12%' }} />
              <col style={{ width: '6%' }} />
              <col style={{ width: '18%' }} />
              <col style={{ width: '18%' }} />
              <col style={{ width: '24%' }} />
            </colgroup>
            <thead>
              <tr>
                {['Name', 'Status', 'Age', 'Address', 'Marketing Channel', 'Remarks'].map(h => (
                  <th key={h} style={s.th}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {pagedLeads.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ ...s.td, textAlign: 'center', color: '#64748b', padding: '32px 0' }}>
                    No leads match this filter.
                  </td>
                </tr>
              ) : (() => {
                const rows: React.ReactNode[] = [];
                let lastYear: number | null = null;
                pagedLeads.forEach((row, i) => {
                  if (row.enrolmentYear !== lastYear) {
                    lastYear = row.enrolmentYear;
                    rows.push(
                      <tr key={`grp-${row.enrolmentYear}`}>
                        <td colSpan={6} style={{ padding: '12px 14px 10px', background: '#e0e7ff', borderTop: `2px solid #c7d2fe`, borderBottom: `1px solid #c7d2fe`, fontSize: 12, fontWeight: 800, color: '#3730a3', letterSpacing: '0.04em' }}>
                          Enrolment Year {row.enrolmentYear}
                        </td>
                      </tr>
                    );
                  }
                  rows.push(
                    <tr key={row.id} className="sa-row" style={{ cursor: 'pointer', transition: 'background 0.1s' }} onClick={() => openLead(row)}>
                      <td style={s.td}><span style={s.name}>{row.childName}</span></td>
                      <td style={s.td}>{statusBadge(row.status)}</td>
                      <td style={{ ...s.td, textAlign: 'center' }}>{row.age}</td>
                      <td style={s.td}>{row.addressLocation ?? <span style={{ color: '#cbd5e1' }}>—</span>}</td>
                      <td style={s.td}>{row.howDidYouKnow ? <span style={{ color: getChannelColor(row.howDidYouKnow, 0), fontWeight: 600 }}>{row.howDidYouKnow}</span> : <span style={{ color: '#cbd5e1' }}>—</span>}</td>
                      <td style={{ ...s.td, color: C.muted, maxWidth: 220 }}>
                        {row.notes ?? <span style={{ color: '#cbd5e1' }}>—</span>}
                      </td>
                    </tr>
                  );
                });
                // Pad so the table height matches pageSize regardless of
                // how many real rows / dividers sit on the current page.
                const padRows = pageSize - pagedLeads.length;
                for (let i = 0; i < padRows; i++) {
                  rows.push(
                    <tr key={`pad-${i}`} aria-hidden="true">
                      <td colSpan={6} style={{ ...s.td, height: 37, padding: '10px 12px', color: 'transparent', pointerEvents: 'none' }}>&nbsp;</td>
                    </tr>
                  );
                }
                return rows;
              })()}
            </tbody>
          </table>
        </div>
        )}

        {/* Pagination */}
        {filteredLeads.length > 0 && (
          <div style={s.pagination}>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 12, color: C.muted }}>
              <span>Rows</span>
              <select
                value={pageSize}
                onChange={e => { setPageSize(Number(e.target.value)); setPage(1); }}
                style={{
                  padding: '4px 8px',
                  border: `1px solid ${C.border}`,
                  borderRadius: 6,
                  fontSize: 12,
                  fontWeight: 500,
                  color: C.text,
                  background: '#fff',
                  cursor: 'pointer',
                  fontFamily: 'inherit',
                }}
              >
                {PAGE_SIZE_OPTIONS.map(n => <option key={n} value={n}>{n}</option>)}
              </select>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
              <PagBtn label="‹" onClick={() => setPage(p => Math.max(1, p - 1))} disabled={safePage === 1} />
              {Array.from({ length: pageCount }, (_, i) => i + 1)
                .filter(p => p === 1 || p === pageCount || Math.abs(p - safePage) <= 1)
                .reduce<(number | '…')[]>((acc, p, idx, arr) => {
                  if (idx > 0 && p - (arr[idx - 1] as number) > 1) acc.push('…');
                  acc.push(p);
                  return acc;
                }, [])
                .map((p, i) =>
                  p === '…'
                    ? <span key={`e${i}`} style={{ width: 32, textAlign: 'center' as const, fontSize: 12, color: C.muted }}>…</span>
                    : <PagBtn key={p} label={String(p)} onClick={() => setPage(p as number)} active={safePage === p} />
                )
              }
              <PagBtn label="›" onClick={() => setPage(p => Math.min(pageCount, p + 1))} disabled={safePage === pageCount} />
            </div>
            <div style={{ fontSize: 12, color: C.muted }}>
              {Math.min((safePage - 1) * pageSize + 1, filteredLeads.length)}–{Math.min(safePage * pageSize, filteredLeads.length)} of {filteredLeads.length}
            </div>
          </div>
        )}
      </div>

      {editingLead && (
        <LeadQuickViewModal
          lead={editingLead.lead}
          pill={STATUS_META[editingLead.status] ?? { label: editingLead.status, bg: '#f1f5f9', color: C.muted }}
          onClose={() => setEditingLead(null)}
        />
      )}
    </div>
  );
}

// ── Sub-components ────────────────────────────────────────────────
// Shared with Marketing/Staff/Revenue analysis pages: 22/700 colored value,
// 12×20 padding, optional single-segment fill bar + muted breakdown line.
interface KpiCardProps {
  label: string;
  value: React.ReactNode;
  accent: string;
  valueColor?: string;
  trend?: { delta: string; dir: 'up' | 'down' | 'flat'; semantic?: 'positive' | 'negative' | 'neutral' };
  bar?: { fill: number; color: string; title?: string };
  breakdown?: string;
}

function KpiCard({ label, value, accent, valueColor, trend, bar, breakdown }: KpiCardProps) {
  const trendColor = !trend ? undefined
    : trend.semantic === 'negative' ? C.red
    : trend.semantic === 'neutral'  ? C.muted
    : C.green;
  const trendGlyph = !trend ? '' : trend.dir === 'up' ? '↑' : trend.dir === 'down' ? '↓' : '—';
  const resolvedValueColor = valueColor ?? accent;
  return (
    <div style={{
      background: '#fff',
      border: '1px solid #e5e7eb',
      borderRadius: 14,
      padding: '12px 20px',
      boxShadow: '0 1px 2px rgba(15, 23, 42, 0.04), 0 1px 3px rgba(15, 23, 42, 0.06)',
      minHeight: 84,
      display: 'flex',
      flexDirection: 'column',
      justifyContent: 'center',
    }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 8 }}>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
          <span style={{ width: 8, height: 8, borderRadius: 2, background: accent, display: 'inline-block', flexShrink: 0 }} />
          <span style={{ fontSize: 11, fontWeight: 600, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.06em', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{label}</span>
        </span>
        {trend && (
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3, fontSize: 11, fontWeight: 700, color: trendColor, whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' as any }}>
            {trendGlyph} {trend.delta}
          </span>
        )}
      </div>
      <div style={{ fontSize: 22, fontWeight: 700, color: resolvedValueColor, letterSpacing: '-0.01em', lineHeight: 1.15, fontVariantNumeric: 'tabular-nums' as any, wordBreak: 'break-word' as const }}>
        {value}
      </div>
      {bar && (
        <div
          title={bar.title}
          style={{ position: 'relative', width: '100%', height: 6, background: '#e2e8f0', borderRadius: 3, overflow: 'hidden', marginTop: 8 }}
        >
          <div style={{ width: `${Math.max(0, Math.min(100, bar.fill))}%`, height: '100%', background: bar.color, borderRadius: 3, transition: 'width 240ms ease, background 240ms ease' }} />
        </div>
      )}
      {breakdown && (
        <div style={{ fontSize: 11, fontWeight: 500, color: '#64748b', marginTop: 4 }}>{breakdown}</div>
      )}
    </div>
  );
}

// Renders a "top X" KPI value that may be tied between several names: one
// name shows plain, two show as "A / B", and three or more show the first
// name plus a "+N" info icon whose hover title lists the rest — a fixed
// two-line KPI card has no room to print an arbitrarily long tied list.
function TieBreakerValue({ group, color }: { group: { names: string[]; count: number } | null; color: string }) {
  if (!group) return <>—</>;
  const [first, ...rest] = group.names;
  if (rest.length === 0) return <>{first}</>;
  if (rest.length === 1) return <>{first} / {rest[0]}</>;
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{first}</span>
      <span title={`Tied with: ${rest.join(', ')}`} style={{ display: 'inline-flex', alignItems: 'center', gap: 3, flexShrink: 0 }}>
        <FontAwesomeIcon icon={faCircleInfo} style={{ fontSize: 13, color }} />
        <span style={{ fontSize: 13, fontWeight: 700 }}>+{rest.length}</span>
      </span>
    </span>
  );
}

const TOP_N = 5;

function DonutCard({
  title, sub, data, filterType, activeValue, onSegmentClick, colorFn,
}: {
  title: string; sub: string; data: { name: string; value: number }[];
  filterType: 'address' | 'channel';
  activeValue?: string;
  onSegmentClick: (type: 'address' | 'channel', value: string) => void;
  colorFn?: (name: string, index: number) => string;
}) {
  const getColor = colorFn ?? ((_name: string, i: number) => DONUT_PALETTE[i % DONUT_PALETTE.length]);
  const [showOthers, setShowOthers] = useState(false);
  const total = data.reduce((a, b) => a + b.value, 0);
  const hasOthers = data.length > TOP_N;
  const othersItems = hasOthers ? data.slice(TOP_N) : [];
  const othersValue = othersItems.reduce((s, d) => s + d.value, 0);

  const pieData = hasOthers
    ? [...data.slice(0, TOP_N), { name: 'Others', value: othersValue }]
    : data;
  const othersIndex = hasOthers ? pieData.length - 1 : -1;

  const legendData = showOthers ? othersItems : pieData;

  const handlePieClick = (entry: any, index: number) => {
    if (hasOthers && index === othersIndex) { setShowOthers(prev => !prev); return; }
    onSegmentClick(filterType, entry.name);
  };

  return (
    <div style={s.card}>
      <h2 style={s.cardTitle}>{title}</h2>
      <p style={{ ...s.cardSub, marginBottom: 16 }}>{sub}</p>
      {pieData.length === 0 ? <p style={s.empty}>No data yet.</p> : (
        <div style={{ display: 'flex', gap: 24, alignItems: 'center', flexWrap: 'wrap', justifyContent: 'center' }}>
          <div style={{ flexShrink: 0 }}>
            <PieChart width={180} height={180} style={{ outline: 'none' }}>
              {/* Main pie */}
              <Pie data={pieData} dataKey="value" nameKey="name"
                cx="50%" cy="50%" innerRadius={50} outerRadius={80}
                paddingAngle={2} isAnimationActive={false} style={{ outline: 'none' }}
                onClick={handlePieClick}>
                {pieData.map((d, i) => (
                  <Cell key={i}
                    fill={getColor(d.name, i)}
                    opacity={activeValue === undefined || activeValue === d.name ? 1 : 0.3}
                    style={{ cursor: 'pointer', outline: 'none' }} />
                ))}
              </Pie>
              {/* Pop-out overlay for Others */}
              {showOthers && (
                <Pie data={pieData} dataKey="value" nameKey="name"
                  cx="50%" cy="50%" innerRadius={50} outerRadius={90}
                  paddingAngle={2} isAnimationActive={false}
                  style={{ outline: 'none' }} labelLine={false} label={false}
                  onClick={handlePieClick}>
                  {pieData.map((_, i) => (
                    <Cell key={i}
                      fill={i === othersIndex ? getColor(pieData[i]?.name ?? '', i) : 'transparent'}
                      stroke={i === othersIndex ? '#fff' : 'none'}
                      strokeWidth={i === othersIndex ? 2 : 0}
                      style={{ cursor: 'pointer', outline: 'none' }} />
                  ))}
                </Pie>
              )}
              <Tooltip formatter={(v: number) => [v, 'Leads']}
                contentStyle={{ borderRadius: 8, border: `1px solid ${C.border}`, fontSize: 12 }} />
            </PieChart>
          </div>
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 6, minWidth: 160 }}>
            {/* Persistent Others badge */}
            {showOthers && (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: '#eff6ff', border: `1px solid ${C.border}`, borderRadius: 8, padding: '4px 10px', fontSize: 11 }}>
                  <span style={{ width: 8, height: 8, borderRadius: '50%', background: getColor('Others', othersIndex), display: 'inline-block' }} />
                  <span style={{ color: C.text }}>Others</span>
                  <span style={{ fontWeight: 700, color: C.text }}>{othersValue}</span>
                  <span style={{ color: C.muted }}>{Math.round(othersValue / total * 100)}%</span>
                </div>
                <span style={{ fontSize: 11, color: C.blue, cursor: 'pointer' }} onClick={() => setShowOthers(false)}>◂ Back</span>
              </div>
            )}
            {legendData.map((d, i) => {
              const isOthersRow = d.name === 'Others' && hasOthers && !showOthers;
              const isActive = activeValue === d.name;
              return (
                <div key={d.name}
                  onClick={() => isOthersRow ? setShowOthers(true) : onSegmentClick(filterType, d.name)}
                  style={{
                    display: 'flex', alignItems: 'center', gap: 8,
                    cursor: 'pointer', borderRadius: 6, padding: '4px 6px',
                    background: isActive ? '#eff6ff' : 'transparent',
                    transition: 'background 0.15s',
                  }}
                >
                  <span style={{ width: 10, height: 10, borderRadius: '50%', background: getColor(d.name, i), flexShrink: 0, display: 'inline-block', opacity: activeValue === undefined || isActive ? 1 : 0.4 }} />
                  <span style={{ flex: 1, fontSize: 13, color: isOthersRow ? C.blue : isActive ? C.blue : C.text, fontWeight: isActive ? 700 : 400 }}>
                    {d.name}{isOthersRow && <span style={{ fontSize: 11, marginLeft: 4, color: C.muted }}>▸</span>}
                  </span>
                  <span style={{ fontSize: 13, fontWeight: 700, color: C.text }}>{d.value}</span>
                  <span style={{ fontSize: 12, color: C.muted, width: 38, textAlign: 'right' }}>
                    {Math.round(d.value / total * 100)}%
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

function PagBtn({ label, onClick, disabled, active }: { label: string; onClick: () => void; disabled?: boolean; active?: boolean }) {
  const isArrow = label === '‹' || label === '›';
  return (
    <button onClick={onClick} disabled={disabled} style={{
      width: 32, height: 32, display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
      fontSize: isArrow ? 16 : 12, borderRadius: 8, border: 'none',
      background: active ? C.indigo : 'transparent',
      color: active ? '#fff' : disabled ? '#d1d5db' : C.muted,
      cursor: disabled ? 'default' : 'pointer', fontWeight: active ? 700 : 500,
      fontFamily: 'inherit', transition: 'all 0.12s',
    }}>{label}</button>
  );
}

// ── Styles ────────────────────────────────────────────────────────
const s: Record<string, any> = {
  page:       { padding: '28px 32px', maxWidth: 1200, margin: '0 auto', background: C.bg, minHeight: '100vh', fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif', color: '#0f172a' },
  header:     { display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 28, gap: 16 },
  title:      { fontSize: 24, fontWeight: 700, color: '#0f172a', margin: '0 0 4px', letterSpacing: '-0.02em' },
  subtitle:   { fontSize: 13, color: C.muted, margin: 0, lineHeight: 1.5 },
  filterWrap: { display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 },
  filterLabel:{ fontSize: 12, fontWeight: 600, color: C.muted },
  select:     { padding: '7px 14px', border: `1.5px solid ${C.border}`, borderRadius: 8, fontSize: 13, color: C.text, background: C.card, cursor: 'pointer', fontWeight: 500 },

  kpiStrip:   { display: 'grid', gridTemplateColumns: '1fr 1fr 1fr 1fr', gap: 16, marginBottom: 24, alignItems: 'stretch' },

  card:       {
    background: C.card,
    border: '1px solid #e5e7eb',
    borderRadius: 14,
    padding: '20px 24px',
    boxShadow: '0 1px 2px rgba(15, 23, 42, 0.04), 0 1px 3px rgba(15, 23, 42, 0.06)',
    marginBottom: 24,
  },
  cardHeaderRow: { display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 14, flexWrap: 'wrap', gap: 10 },
  cardTitle:  { fontSize: 15, fontWeight: 700, color: '#0f172a', margin: 0, letterSpacing: '-0.01em' },
  cardSub:    { fontSize: 12, color: C.muted, margin: '2px 0 0' },
  legendRow:  { display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' },
  legendItem: { display: 'flex', alignItems: 'center', gap: 4 },
  dot:        { display: 'inline-block', width: 8, height: 8, borderRadius: '50%' },

  donutRow:   { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20, marginBottom: 20 },

  clearBtn: { padding: '6px 14px', fontSize: 12, fontWeight: 600, background: '#fee2e2', color: C.red, border: 'none', borderRadius: 6, cursor: 'pointer', whiteSpace: 'nowrap', flexShrink: 0 },

  pagination: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' as const, marginTop: 16, paddingTop: 14, borderTop: `1px solid ${C.border}` },

  table:  { width: '100%', borderCollapse: 'collapse', fontSize: 13 },
  th:     { padding: '12px 12px', textAlign: 'left', fontSize: 11, fontWeight: 600, color: C.muted, textTransform: 'uppercase', letterSpacing: '0.06em', borderBottom: '1px solid #e5e7eb', whiteSpace: 'nowrap', background: '#fafbfc', verticalAlign: 'middle' },
  td:     { padding: '10px 12px', borderBottom: '1px solid #f1f5f9', fontSize: 13, color: '#0f172a', verticalAlign: 'middle' },
  badge:  { display: 'inline-block', padding: '2px 10px', borderRadius: 999, fontSize: 11, fontWeight: 600, whiteSpace: 'nowrap' },
  name:   { fontWeight: 600, color: C.text },
  centered: { display: 'flex', justifyContent: 'center', alignItems: 'center', height: 300, color: C.muted, fontSize: 15 },
  empty:  { color: '#64748b', fontSize: 13, textAlign: 'center' as const, padding: '40px 0', margin: 0 },
};
