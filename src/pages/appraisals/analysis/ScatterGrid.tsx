import { useState } from 'react';
import type { AnalysisPoint } from '../../../api/appraisalAnalysis.js';
import { SCORE_MAX, quadrantOf, quadrantText, toPixel } from './appraisalGrid.js';

// HRMS → Appraisal analysis: the X–Y grid. One series (staff), so one colour and
// no legend — the axis titles name it. Thin recessive grid, 8px+ dots with a 2px
// surface ring (overlaps stay readable), a dashed line at the High Performer mark
// on each axis, a tooltip on hover / focus, and a hit area bigger than the dot.
// A click (or Enter) opens that person's appraisal.

const C = { text: '#0f172a', muted: '#64748b', grid: '#eef1f5', axis: '#cbd5e1', mark: '#94a3b8', dot: '#5a67d8', dotHover: '#3c46a8', surface: '#ffffff' };
const PAD = { left: 48, right: 16, top: 16, bottom: 44 };
const TICKS = [0, 25, 50, 75, 100];
const DOT_R = 6;
const HIT_R = 14;

interface Props {
  points: AnalysisPoint[];
  xName: string; yName: string;
  /** The High Performer mark (Settings → Score bands) — where the quadrants split. */
  mark: number;
  size: number;
  onOpen: (p: AnalysisPoint) => void;
}

export default function ScatterGrid({ points, xName, yName, mark, size, onOpen }: Props) {
  const [hover, setHover] = useState<string | null>(null);
  const w = size - PAD.left - PAD.right;
  const h = size - PAD.top - PAD.bottom;
  const px = (v: number) => PAD.left + toPixel(v, w);
  const py = (v: number) => PAD.top + toPixel(v, h, true);
  const shown = points.find(p => p.teacherId === hover) ?? null;

  return (
    <div style={{ position: 'relative', width: size, maxWidth: '100%' }}>
      <svg viewBox={`0 0 ${size} ${size}`} width="100%" role="img" aria-label={`${yName} against ${xName} — ${points.length} staff. The table below lists every point.`}
        style={{ display: 'block', fontFamily: 'inherit', overflow: 'visible' }}>
        {/* Grid + ticks */}
        {TICKS.map(t => (
          <g key={t}>
            <line x1={px(t)} x2={px(t)} y1={PAD.top} y2={PAD.top + h} stroke={C.grid} strokeWidth={1} />
            <line x1={PAD.left} x2={PAD.left + w} y1={py(t)} y2={py(t)} stroke={C.grid} strokeWidth={1} />
            <text x={px(t)} y={PAD.top + h + 16} textAnchor="middle" fontSize={11} fill={C.muted}>{t}</text>
            <text x={PAD.left - 8} y={py(t) + 4} textAnchor="end" fontSize={11} fill={C.muted}>{t}</text>
          </g>
        ))}
        <rect x={PAD.left} y={PAD.top} width={w} height={h} fill="none" stroke={C.axis} strokeWidth={1} />
        {/* The High Performer mark on each axis */}
        <line x1={px(mark)} x2={px(mark)} y1={PAD.top} y2={PAD.top + h} stroke={C.mark} strokeWidth={1} strokeDasharray="4 4" />
        <line x1={PAD.left} x2={PAD.left + w} y1={py(mark)} y2={py(mark)} stroke={C.mark} strokeWidth={1} strokeDasharray="4 4" />
        <text x={PAD.left + w - 4} y={PAD.top + 14} textAnchor="end" fontSize={11} fontWeight={600} fill={C.muted}>Strong on both</text>
        <text x={PAD.left + 4} y={PAD.top + h - 6} fontSize={11} fontWeight={600} fill={C.muted}>Room to grow</text>
        {/* Axis titles */}
        <text x={PAD.left + w / 2} y={size - 6} textAnchor="middle" fontSize={12} fontWeight={700} fill={C.text}>{xName} →</text>
        <text transform={`translate(12 ${PAD.top + h / 2}) rotate(-90)`} textAnchor="middle" fontSize={12} fontWeight={700} fill={C.text}>{yName} →</text>
        {/* Dots: hit area first, then the dot with a surface ring */}
        {points.map(p => {
          const on = hover === p.teacherId;
          return (
            <g key={p.teacherId} role="button" tabIndex={0} aria-label={`${p.name}: ${xName} ${p.x}, ${yName} ${p.y}. Open appraisal`}
              onMouseEnter={() => setHover(p.teacherId)} onMouseLeave={() => setHover(null)} onFocus={() => setHover(p.teacherId)} onBlur={() => setHover(null)}
              onClick={() => onOpen(p)} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onOpen(p); } }}
              style={{ cursor: 'pointer', outline: 'none' }}>
              <circle cx={px(p.x)} cy={py(p.y)} r={HIT_R} fill="transparent" />
              <circle cx={px(p.x)} cy={py(p.y)} r={on ? DOT_R + 2 : DOT_R} fill={on ? C.dotHover : C.dot} stroke={C.surface} strokeWidth={2} />
            </g>
          );
        })}
      </svg>
      {shown && (
        <div role="tooltip" style={{
          position: 'absolute', pointerEvents: 'none', zIndex: 2,
          left: `${(px(shown.x) / size) * 100}%`, top: `${(py(shown.y) / size) * 100}%`,
          transform: `translate(${shown.x > SCORE_MAX / 2 ? 'calc(-100% - 12px)' : '12px'}, -50%)`,
          background: '#fff', border: '1px solid #e2e8f0', borderRadius: 8, boxShadow: '0 4px 14px rgba(15,23,42,0.12)', padding: '8px 10px', fontSize: 12, color: C.text, whiteSpace: 'nowrap',
        }}>
          <div style={{ fontWeight: 700, fontSize: 13 }}>{shown.name}</div>
          {shown.position && <div style={{ color: C.muted }}>{shown.position}</div>}
          <div style={{ marginTop: 4, fontVariantNumeric: 'tabular-nums' }}>{xName}: <b>{shown.x}</b></div>
          <div style={{ fontVariantNumeric: 'tabular-nums' }}>{yName}: <b>{shown.y}</b></div>
          <div style={{ color: C.muted, marginTop: 2 }}>{quadrantText(quadrantOf(shown.x, shown.y, mark), xName, yName)}{shown.count > 1 ? ` · ${shown.count} appraisals` : ''}</div>
        </div>
      )}
    </div>
  );
}
