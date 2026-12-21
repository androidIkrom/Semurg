// Port of the contract normalization (contracts/contract.ts header, contracts/normalize_cases.json).
// Must stay identical in behaviour to platform/semurg/normalize.py.

const CYRILLIC: Record<string, string> = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'yo', ж: 'j', з: 'z', и: 'i', й: 'y',
  к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f',
  х: 'x', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sh', ъ: '', ы: 'i', ь: '', э: 'e', ю: 'yu', я: 'ya',
  ў: "o'", қ: 'q', ғ: "g'", ҳ: 'h',
}

// Every apostrophe-like mark used for o' / g' and the tutuq.
const APOSTROPHES = /['`ʻʼ‘’ʹ]/g

export function normalize(input: string): string {
  let s = input.toLowerCase()
  s = Array.from(s, (ch) => CYRILLIC[ch] ?? ch).join('')
  s = s.replace(/ö/g, 'o').replace(/ğ/g, 'g').replace(/ş/g, 's').replace(/ç/g, 'c')
  s = s.replace(/([og])['`ʻʼ‘’ʹ]/g, '$1')
  s = s.replace(/sh/g, 's').replace(/ch/g, 'c')
  s = s.replace(APOSTROPHES, '')
  return s.replace(/[^\p{L}\p{N}]/gu, '')
}

/**
 * Index-side key of a value (see `_searchKey` in contracts/normalize_cases.json).
 * Text: first 2 chars padded with "_". Digits: 12-digit phones lose the leading 998,
 * 16-digit cards key on the first 8 digits, other numbers on the first 4 (padded).
 */
export function searchKey(input: string): string {
  return termKey(normalize(input))
}

export function termKey(term: string): string {
  if (/^\d+$/.test(term)) {
    const t = term.length === 12 && term.startsWith('998') ? term.slice(3) : term
    if (t.length === 16) return t.slice(0, 8)
    return t.slice(0, 4).padEnd(4, '_')
  }
  return term.slice(0, 2).padEnd(2, '_')
}

export type SearchPlan =
  | { kind: 'text'; q: string; tokens: string[]; keys: string[] }
  | { kind: 'digits'; q: string; keys: string[]; cardHint: boolean }
  | { kind: 'short'; q: string; reason: 'text' | 'digits' }

/** Query-side plan: which search/<key>.json files to read and what to match. */
export function searchPlan(query: string): SearchPlan {
  let q = normalize(query)
  if (/^\d+$/.test(q)) {
    if (q.length > 3 && q.startsWith('998')) q = q.slice(3)
    if (q.length < 4) return { kind: 'short', q, reason: 'digits' }
    const keys = [q.slice(0, 4)]
    if (q.length >= 8) keys.push(q.slice(0, 8))
    return { kind: 'digits', q, keys, cardHint: q.length < 8 }
  }
  if (q.length < 2) return { kind: 'short', q, reason: 'text' }
  const tokens = queryTokens(query).filter((t) => t.length >= 2)
  const keys = [...new Set([termKey(q), ...tokens.map(termKey)])]
  return { kind: 'text', q, tokens, keys }
}

/** Split a query into normalized tokens (words), for multi-word matching. */
export function queryTokens(input: string): string[] {
  return input
    .split(/[\s,;]+/)
    .map(normalize)
    .filter((t) => t.length > 0)
}
