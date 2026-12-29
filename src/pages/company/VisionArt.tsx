// The Vision banner's picture (UI-CONVENTIONS §5 "Settings → Company"): two hills, a sun, three trees and a few birds,
// 280 × 160 at the banner's right, clipped by its corner. Nothing in its top 50 or under "Edit vision" (top right), so the
// button always sits on plain gradient. Decoration only: hidden from screen readers, no motion.

export default function VisionArt({ className, style }: { className?: string; style?: React.CSSProperties }) {
  return (
    <svg className={className} aria-hidden focusable="false" width={280} height={160} viewBox="0 0 280 160" style={style}>
      <circle cx={150} cy={72} r={20} fill="#fde68a" />
      <g fill="none" stroke="#64748b" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
        <path d="M28 66 q5 -5 10 0 q5 -5 10 0" />
        <path d="M58 54 q4 -4 8 0 q4 -4 8 0" />
        <path d="M88 70 q3.5 -3.5 7 0 q3.5 -3.5 7 0" />
      </g>
      <path d="M0 160 L0 118 Q70 70 150 112 Q190 132 210 160 Z" fill="#a5b4fc" fillOpacity={0.6} />
      <path d="M70 160 Q150 84 230 100 Q262 106 280 96 L280 160 Z" fill="#c7d2fe" />
      <g>
        <rect x={113} y={120} width={4} height={14} rx={1} fill="#34d399" />
        <circle cx={115} cy={112} r={13} fill="#6ee7b7" />
        <rect x={177} y={104} width={4} height={14} rx={1} fill="#34d399" />
        <path d="M179 74 L193 106 L165 106 Z" fill="#34d399" />
        <rect x={233} y={100} width={4} height={12} rx={1} fill="#34d399" />
        <circle cx={235} cy={92} r={11} fill="#6ee7b7" />
      </g>
    </svg>
  );
}
