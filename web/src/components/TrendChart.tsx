import { formatNumber } from '../lib/format'

/** Monthly totals as a small SVG area chart: no chart library on the first screen. */
export function TrendChart({ points, label }: { points: { month: string; value: number }[]; label: string }) {
  if (points.length < 2) return null
  const W = 600
  const H = 170
  const pad = { l: 8, r: 8, t: 14, b: 24 }
  const vals = points.map((p) => p.value)
  const max = Math.max(...vals)
  const min = Math.min(...vals)
  const lo = Math.max(0, min - (max - min) * 0.3)
  const x = (i: number) => pad.l + (i / (points.length - 1)) * (W - pad.l - pad.r)
  const y = (v: number) => pad.t + (1 - (v - lo) / Math.max(1, max - lo)) * (H - pad.t - pad.b)
  const line = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`).join('')
  const area = `${line}L${x(points.length - 1).toFixed(1)},${H - pad.b}L${x(0).toFixed(1)},${H - pad.b}Z`
  const last = points[points.length - 1]!
  const peak = points.reduce((a, p, i) => (p.value > a.v ? { v: p.value, i } : a), { v: -Infinity, i: 0 })
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full" role="img" aria-label={label}>
      <path d={area} fill="#e8b04b" opacity="0.14" />
      <path d={line} fill="none" stroke="#e8b04b" strokeWidth="2.5" strokeLinejoin="round" />
      <circle cx={x(points.length - 1)} cy={y(last.value)} r="4.5" fill="#e8b04b" stroke="#0f1c2b" strokeWidth="2" />
      <text x={x(peak.i)} y={y(peak.v) - 5} textAnchor="middle" fontSize="13" fill="#9fb2c6">
        {formatNumber(peak.v)}
      </text>
      <text x={pad.l} y={H - 6} fontSize="13" fill="#9fb2c6">
        {points[0]!.month}
      </text>
      <text x={W - pad.r} y={H - 6} fontSize="13" fill="#9fb2c6" textAnchor="end">
        {last.month}
      </text>
    </svg>
  )
}
