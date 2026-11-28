import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ANALYSIS_FORMS_KEY, analysisKey, fetchAnalysisForms, fetchAppraisalXY, type AnalysisPeriod, type AnalysisPoint } from '../../../api/appraisalAnalysis.js';
import { fetchSettings } from '../../../api/settings.js';
import LoadingSpinner from '../../../components/common/LoadingSpinner.js';
import SegmentedControl from '../../../components/common/SegmentedControl.js';
import { useIsMobile } from '../../../hooks/useIsMobile.js';
import { branchesFrom } from '../../branches/useBranch.js';
import { tierMarksFrom } from '../scoreBands.js';
import { ADMIN as p } from '../runTheme.js';
import { filterPoints, positionsIn, quadrantOf, quadrantText } from './appraisalGrid.js';
import ScatterGrid from './ScatterGrid.js';

// HRMS → Performance Management → Appraisal analysis: pick a form and two of
// its sections; each staff member you may see is a dot (X = one section's
// score, Y = the other's), split at the High Performer mark — to spot who's
// strong on one and not the other. Latest appraisal or the 12-month average.
// Only completed appraisals; your team only unless you see every staff member.

const MAX_CHART = 560;
const PERIODS: { key: AnalysisPeriod; label: string }[] = [{ key: 'latest', label: 'Latest appraisal' }, { key: 'year', label: '12-month average' }];

export default function AppraisalAnalysisPage() {
  const { isMobile } = useIsMobile();
  const navigate = useNavigate();
  const forms = useQuery({ queryKey: ANALYSIS_FORMS_KEY, queryFn: fetchAnalysisForms });
  const settings = useQuery({ queryKey: ['settings'], queryFn: fetchSettings });
  const mark = tierMarksFrom(settings.data as Record<string, unknown> | undefined).highPerformer;
  const branches = branchesFrom(settings.data as Record<string, unknown> | undefined);

  const [familyId, setFamilyId] = useState('');
  const [x, setX] = useState('');
  const [y, setY] = useState('');
  const [period, setPeriod] = useState<AnalysisPeriod>('latest');
  const [branchId, setBranchId] = useState<string | null>(null);
  const [position, setPosition] = useState<string | null>(null);
  // Start on the first form and its first two sections.
  useEffect(() => {
    const f = forms.data?.find(v => v.familyId === familyId) ?? forms.data?.[0];
    if (!f) return;
    if (f.familyId !== familyId) { setFamilyId(f.familyId); setX(f.sections[0]); setY(f.sections[1]); }
  }, [forms.data, familyId]);
  const form = forms.data?.find(f => f.familyId === familyId);

  const ready = !!familyId && !!x && !!y && x !== y;
  const q = { familyId, x, y, period };
  const grid = useQuery({ queryKey: analysisKey(q), queryFn: () => fetchAppraisalXY(q), enabled: ready });
  const points = useMemo(() => filterPoints(grid.data?.points ?? [], { branchId, position }), [grid.data, branchId, position]);
  const positions = positionsIn(grid.data?.points ?? []);

  // The chart is square and as wide as there's room for.
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState(MAX_CHART);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setSize(Math.min(MAX_CHART, Math.floor(el.clientWidth))));
    ro.observe(el);
    return () => ro.disconnect();
  }, [grid.isSuccess]);

  const open = (pt: AnalysisPoint) => navigate(`/appraisals/${encodeURIComponent(pt.appraisalId)}`);

  return (
    <div style={{ padding: isMobile ? 16 : '24px 32px 48px', fontFamily: p.font, background: p.bg, minHeight: '100%' }}>
      <div style={{ maxWidth: 900, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 16 }}>
        <h1 style={{ margin: 0, fontSize: isMobile ? 20 : 24, fontWeight: 700, color: p.text }}>Appraisal analysis</h1>

        {forms.isPending ? <LoadingSpinner /> : forms.isError ? (
          <Problem text="Couldn’t load the appraisal forms." onRetry={() => void forms.refetch()} />
        ) : !forms.data.length ? (
          <Card><p style={{ margin: 0, fontSize: 15, fontWeight: 600, color: p.text }}>No completed appraisals yet.</p>
            <p style={{ margin: '4px 0 0', fontSize: 13, color: p.muted }}>Staff appear here once an appraisal form with two or more sections is completed.</p></Card>
        ) : (
          <>
            {/* Filters — one row above the chart */}
            <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'flex-end' }}>
              <Select label="Form" value={familyId} onChange={v => { const f = forms.data.find(o => o.familyId === v)!; setFamilyId(v); setX(f.sections[0]); setY(f.sections[1]); }}
                options={forms.data.map(f => ({ value: f.familyId, label: f.name }))} />
              <Select label="Across (X)" value={x} onChange={setX} options={(form?.sections ?? []).map(s => ({ value: s, label: s, disabled: s === y }))} />
              <Select label="Up (Y)" value={y} onChange={setY} options={(form?.sections ?? []).map(s => ({ value: s, label: s, disabled: s === x }))} />
              {branches.length > 1 && <Select label="Branch" value={branchId ?? ''} onChange={v => setBranchId(v || null)} options={[{ value: '', label: 'All branches' }, ...branches.map(b => ({ value: b.id, label: b.name }))]} />}
              {positions.length > 1 && <Select label="Position" value={position ?? ''} onChange={v => setPosition(v || null)} options={[{ value: '', label: 'All positions' }, ...positions.map(o => ({ value: o, label: o }))]} />}
              <div style={{ minWidth: 260 }}>
                <SegmentedControl<AnalysisPeriod> ariaLabel="Which appraisals" segments={PERIODS} value={period} onChange={setPeriod} accent={p.accent} />
              </div>
            </div>

            {grid.isPending ? <LoadingSpinner /> : grid.isError ? (
              <Problem text="Couldn’t load the scores." onRetry={() => void grid.refetch()} />
            ) : !points.length ? (
              <Card><p style={{ margin: 0, fontSize: 15, fontWeight: 600, color: p.text }}>{grid.data.points.length ? 'No staff match these filters.' : 'No one has both sections scored yet.'}</p>
                {grid.data.points.length > 0 && <button type="button" onClick={() => { setBranchId(null); setPosition(null); }} style={linkBtn}>Clear filters</button>}</Card>
            ) : (
              <>
                <Card>
                  <div ref={box} style={{ width: '100%', display: 'flex', justifyContent: 'center' }}>
                    <ScatterGrid points={points} xName={x} yName={y} mark={mark} size={size} onOpen={open} />
                  </div>
                  <p style={{ margin: '8px 0 0', fontSize: 12, color: p.muted }}>
                    Dashed lines: the High Performer mark ({mark}) from Settings → Score bands. Click a dot to open that appraisal.
                    {grid.data.notPlaced > 0 && ` ${grid.data.notPlaced} more ${grid.data.notPlaced === 1 ? 'person has' : 'people have'} appraisals without both sections scored in this period.`}
                  </p>
                </Card>
                <PointTable points={points} xName={x} yName={y} mark={mark} isMobile={isMobile} onOpen={open} />
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}

/** The same dots as a list — every value readable without the chart (and on a phone). */
function PointTable({ points, xName, yName, mark, isMobile, onOpen }: { points: AnalysisPoint[]; xName: string; yName: string; mark: number; isMobile: boolean; onOpen: (p: AnalysisPoint) => void }) {
  const th: React.CSSProperties = { textAlign: 'left', padding: '8px 12px', fontSize: 12, fontWeight: 600, color: p.muted, borderBottom: `1px solid ${p.border}` };
  const td: React.CSSProperties = { padding: '10px 12px', fontSize: 13, color: p.text, borderBottom: `1px solid ${p.border}`, fontVariantNumeric: 'tabular-nums' };
  if (isMobile) {
    return (
      <Card pad={0}>
        <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
          {points.map((pt, i) => (
            <li key={pt.teacherId}>
              <button type="button" onClick={() => onOpen(pt)} style={{ display: 'block', width: '100%', textAlign: 'left', minHeight: 44, padding: 12, border: 'none', borderTop: i ? `1px solid ${p.border}` : 'none', background: 'none', fontFamily: 'inherit', cursor: 'pointer' }}>
                <div style={{ fontSize: 15, fontWeight: 600, color: p.text }}>{pt.name}</div>
                <div style={{ fontSize: 13, color: p.muted }}>{xName} {pt.x} · {yName} {pt.y} · {quadrantText(quadrantOf(pt.x, pt.y, mark), xName, yName)}</div>
              </button>
            </li>
          ))}
        </ul>
      </Card>
    );
  }
  return (
    <Card pad={0}>
      <table style={{ width: '100%', borderCollapse: 'collapse' }}>
        <thead><tr><th style={th}>Staff</th><th style={th}>Position</th><th style={{ ...th, textAlign: 'right' }}>{xName}</th><th style={{ ...th, textAlign: 'right' }}>{yName}</th><th style={th}>Where</th><th style={th} aria-label="Open" /></tr></thead>
        <tbody>
          {points.map(pt => (
            <tr key={pt.teacherId}>
              <td style={{ ...td, fontWeight: 600 }}>{pt.name}</td>
              <td style={{ ...td, color: p.muted }}>{pt.position ?? '—'}</td>
              <td style={{ ...td, textAlign: 'right' }}>{pt.x}</td>
              <td style={{ ...td, textAlign: 'right' }}>{pt.y}</td>
              <td style={td}>{quadrantText(quadrantOf(pt.x, pt.y, mark), xName, yName)}</td>
              <td style={{ ...td, textAlign: 'right' }}><button type="button" onClick={() => onOpen(pt)} style={linkBtn}>Open appraisal</button></td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}

const linkBtn: React.CSSProperties = { minHeight: 28, padding: '0 4px', border: 'none', background: 'none', color: p.accent, fontSize: 13, fontWeight: 600, fontFamily: 'inherit', cursor: 'pointer' };

function Card({ children, pad = 16 }: { children: React.ReactNode; pad?: number }) {
  return <div style={{ background: p.card, border: `1px solid ${p.border}`, borderRadius: 12, padding: pad, overflow: 'hidden' }}>{children}</div>;
}

function Select({ label, value, options, onChange }: { label: string; value: string; options: { value: string; label: string; disabled?: boolean }[]; onChange: (v: string) => void }) {
  return (
    <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, fontWeight: 600, color: p.sub, minWidth: 160 }}>
      {label}
      <select value={value} onChange={e => onChange(e.target.value)}
        style={{ minHeight: 36, padding: '0 8px', fontSize: 13, border: `1px solid ${p.borderStrong}`, borderRadius: 8, background: '#fff', color: p.text, fontFamily: 'inherit' }}>
        {options.map(o => <option key={o.value} value={o.value} disabled={o.disabled}>{o.label}</option>)}
      </select>
    </label>
  );
}

function Problem({ text, onRetry }: { text: string; onRetry: () => void }) {
  return <Card><span role="alert" style={{ fontSize: 13, color: p.red }}>{text} </span><button type="button" onClick={onRetry} style={linkBtn}>Retry</button></Card>;
}
