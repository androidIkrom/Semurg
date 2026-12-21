/** Five sequential classes, dark blue to gold, shared by the map and the dashboard. */
export const MAP_SCALE = ['#22405c', '#3a5670', '#6f6d55', '#ad8941', '#e8b04b']

/** Quantile breaks: 4 thresholds that split the values into 5 near-equal classes. */
export function quantileBreaks(values: number[]): number[] {
  const v = values.filter((x) => Number.isFinite(x)).sort((a, b) => a - b)
  if (v.length === 0) return []
  return [0.2, 0.4, 0.6, 0.8].map((q) => v[Math.min(v.length - 1, Math.floor(q * v.length))]!)
}
export function classOf(value: number, breaks: number[]): number {
  let i = 0
  while (i < breaks.length && value >= breaks[i]!) i++
  return i
}

export function monthsBetween(first: string, last: string): string[] {
  const out: string[] = []
  let [y, m] = first.split('-').map(Number) as [number, number]
  const [ly, lm] = last.split('-').map(Number) as [number, number]
  while (y < ly || (y === ly && m <= lm)) {
    out.push(`${y}-${String(m).padStart(2, '0')}`)
    m++
    if (m > 12) {
      m = 1
      y++
    }
  }
  return out
}
