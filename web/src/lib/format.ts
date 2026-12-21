const months = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr']

/** "2026-12-20T22:41:00+05:00" -> "20 dekabr 2026, 22:41" in the time the source wrote. */
export function formatDateTime(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/.exec(iso)
  if (!m) return iso
  const [, y, mo, d, hh, mm] = m
  const date = `${Number(d)} ${months[Number(mo) - 1] ?? mo} ${y}`
  return hh ? `${date}, ${hh}:${mm}` : date
}

export function formatDate(iso: string): string {
  return formatDateTime(iso.slice(0, 10))
}

export function formatNumber(n: number): string {
  // Thin grouping with a regular space, as in Uzbek official texts: 155 002
  return Math.round(n)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0')
}

/** One decimal at most, decimal comma, grouped thousands: 1 234,5 */
export function formatDecimal(n: number): string {
  const r = Math.round(n * 10) / 10
  const [int, frac] = Math.abs(r).toFixed(1).split('.')
  const body = `${formatNumber(Number(int))}${frac && frac !== '0' ? `,${frac}` : ''}`
  return r < 0 ? `−${body}` : body
}

export function formatSoum(n: number): string {
  return `${formatNumber(n)} söm`
}
